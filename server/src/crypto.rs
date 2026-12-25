use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use rand::RngCore;
use std::{fs, path::Path};

pub const ENC_PREFIX: &str = "enc:v1:";
const KEY_LEN: usize = 32;
const NONCE_LEN: usize = 12;
const KEY_FILE_NAME: &str = "secret.key";
const ENV_KEY_NAME: &str = "FIRMA_KAYIT_KEY";

pub struct Crypto {
    cipher: Aes256Gcm,
}

impl Crypto {
    pub fn load_or_create(data_dir: &Path) -> Result<(Self, bool), String> {
        // 1. Optional environment variable override
        if let Ok(env_val) = std::env::var(ENV_KEY_NAME) {
            let trimmed = env_val.trim();
            if !trimmed.is_empty() {
                let key = decode_key(trimmed)
                    .map_err(|e| format!("{} geçersiz: {}", ENV_KEY_NAME, e))?;
                let cipher = Aes256Gcm::new_from_slice(&key)
                    .map_err(|e| format!("AES-256-GCM başlatılamadı: {}", e))?;
                return Ok((Self { cipher }, false));
            }
        }

        // 2. Existing key file in data_dir
        let key_path = data_dir.join(KEY_FILE_NAME);
        if key_path.exists() {
            let raw = fs::read_to_string(&key_path)
                .map_err(|e| format!("{} okunamadı: {}", key_path.display(), e))?;
            let key = decode_key(raw.trim())
                .map_err(|e| format!("{} geçersiz: {}", key_path.display(), e))?;
            let cipher = Aes256Gcm::new_from_slice(&key)
                .map_err(|e| format!("AES-256-GCM başlatılamadı: {}", e))?;
            return Ok((Self { cipher }, false));
        }

        // 3. First start: generate a fresh 32-byte key and persist it
        let mut key = [0u8; KEY_LEN];
        rand::thread_rng().fill_bytes(&mut key);
        let encoded = BASE64.encode(key);
        fs::write(&key_path, format!("{}\n", encoded))
            .map_err(|e| format!("{} yazılamadı: {}", key_path.display(), e))?;
        restrict_key_permissions(&key_path);

        let cipher = Aes256Gcm::new_from_slice(&key)
            .map_err(|e| format!("AES-256-GCM başlatılamadı: {}", e))?;
        Ok((Self { cipher }, true))
    }

    pub fn is_encrypted(val: &str) -> bool {
        val.starts_with(ENC_PREFIX)
    }

    pub fn encrypt(&self, plaintext: &str) -> Result<String, String> {
        if plaintext.is_empty() || Self::is_encrypted(plaintext) {
            return Ok(plaintext.to_string());
        }

        let mut nonce_bytes = [0u8; NONCE_LEN];
        rand::thread_rng().fill_bytes(&mut nonce_bytes);
        let nonce = Nonce::from_slice(&nonce_bytes);

        let ciphertext = self
            .cipher
            .encrypt(nonce, plaintext.as_bytes())
            .map_err(|e| format!("Şifreleme hatası: {}", e))?;

        let mut combined = Vec::with_capacity(NONCE_LEN + ciphertext.len());
        combined.extend_from_slice(&nonce_bytes);
        combined.extend_from_slice(&ciphertext);

        Ok(format!("{}{}", ENC_PREFIX, BASE64.encode(combined)))
    }

    pub fn decrypt(&self, stored: &str) -> Result<String, String> {
        if stored.is_empty() || !Self::is_encrypted(stored) {
            return Ok(stored.to_string());
        }

        let b64 = &stored[ENC_PREFIX.len()..];
        let combined = BASE64
            .decode(b64)
            .map_err(|e| format!("Şifreli veri çözülemedi (base64): {}", e))?;
        if combined.len() <= NONCE_LEN {
            return Err("Şifreli veri bozuk (kısa).".to_string());
        }

        let (nonce_bytes, ciphertext) = combined.split_at(NONCE_LEN);
        let nonce = Nonce::from_slice(nonce_bytes);

        let plaintext = self
            .cipher
            .decrypt(nonce, ciphertext)
            .map_err(|_| "Şifre çözülemedi (secret.key eşleşmiyor veya veri bozuk).".to_string())?;

        String::from_utf8(plaintext)
            .map_err(|e| format!("Şifreli veri UTF-8 değil: {}", e))
    }
}

fn decode_key(b64: &str) -> Result<[u8; KEY_LEN], String> {
    let bytes = BASE64
        .decode(b64)
        .map_err(|e| format!("base64 hatası: {}", e))?;
    if bytes.len() != KEY_LEN {
        return Err(format!(
            "32 byte bekleniyor, {} byte bulundu.",
            bytes.len()
        ));
    }
    let mut key = [0u8; KEY_LEN];
    key.copy_from_slice(&bytes);
    Ok(key)
}

#[cfg(unix)]
fn restrict_key_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    if let Ok(meta) = fs::metadata(path) {
        let mut perms = meta.permissions();
        perms.set_mode(0o600);
        let _ = fs::set_permissions(path, perms);
    }
}

#[cfg(not(unix))]
fn restrict_key_permissions(_path: &Path) {}
