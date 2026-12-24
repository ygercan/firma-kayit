use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::Path;

const REPO: &str = "ygercan/firma-kayit";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub asset_name: String,
    pub download_url: Option<String>,
    pub release_url: String,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v');
    let mut parts = clean.split('.').map(|s| s.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn target_asset_name() -> &'static str {
    if cfg!(windows) {
        "firma-server-windows-x64.exe"
    } else {
        "firma-server-linux-x64"
    }
}

pub async fn check_latest_release() -> Result<UpdateCheckResult, String> {
    let url = format!("https://api.github.com/repos/{}/releases/latest", REPO);
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("HTTP istemcisi oluşturulamadı: {}", e))?;

    let resp = client
        .get(&url)
        .header("User-Agent", format!("firma-server/{}", env!("CARGO_PKG_VERSION")))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("GitHub sürüm kontrolü başarısız: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub API hata kodu: {}", resp.status()));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("GitHub yanıtı çözümlenemedi: {}", e))?;

    let tag = json
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let release_url = json
        .get("html_url")
        .and_then(|v| v.as_str())
        .unwrap_or("https://github.com/ygercan/firma-kayit/releases")
        .to_string();

    let current = env!("CARGO_PKG_VERSION").to_string();
    let latest_clean = tag.trim_start_matches('v').to_string();
    let has_update = !latest_clean.is_empty() && parse_semver(&latest_clean) > parse_semver(&current);

    let asset_name = target_asset_name().to_string();
    let download_url = json
        .get("assets")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter().find(|a| {
                a.get("name").and_then(|n| n.as_str()) == Some(asset_name.as_str())
            })
        })
        .and_then(|a| a.get("browser_download_url"))
        .and_then(|u| u.as_str())
        .map(|s| s.to_string());

    Ok(UpdateCheckResult {
        current_version: current,
        latest_version: latest_clean,
        has_update,
        asset_name,
        download_url,
        release_url,
    })
}

pub async fn download_staged_update(download_url: &str) -> Result<(std::path::PathBuf, std::path::PathBuf, usize), String> {
    let exe_path = std::env::current_exe().map_err(|e| format!("Mevcut exe bulunamadı: {}", e))?;
    let exe_dir = exe_path
        .parent()
        .ok_or_else(|| "Uygulama klasörü alınamadı".to_string())?;
    let staged_path = exe_dir.join(format!(
        "{}.new",
        exe_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("firma-server")
    ));

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| format!("HTTP istemcisi oluşturulamadı: {}", e))?;

    let resp = client
        .get(download_url)
        .header("User-Agent", format!("firma-server/{}", env!("CARGO_PKG_VERSION")))
        .send()
        .await
        .map_err(|e| format!("İndirme başarısız: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Dosya indirilemedi (HTTP {})", resp.status()));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Dosya verisi okunamadı: {}", e))?;

    if bytes.len() < 100_000 {
        return Err("İndirilen dosya beklenenden küçük, güncelleme iptal edildi.".to_string());
    }

    std::fs::write(&staged_path, &bytes)
        .map_err(|e| format!("Yeni sürüm yazılamadı: {}", e))?;

    Ok((exe_path, staged_path, bytes.len()))
}

pub async fn download_and_schedule_update(download_url: &str, service_name: &str) -> Result<String, String> {
    let (exe_path, staged_path, size) = download_staged_update(download_url).await?;
    schedule_replace(&exe_path, &staged_path, service_name)?;

    Ok(format!(
        "Yeni sürüm indirildi ({} KB). Servis birkaç saniye içinde yeniden başlatılacak.",
        size / 1024
    ))
}

#[cfg(windows)]
fn schedule_replace(exe_path: &Path, staged_path: &Path, service_name: &str) -> Result<(), String> {
    use std::process::Command;

    let exe_dir = exe_path.parent().unwrap_or_else(|| Path::new("."));
    let bak_path = exe_dir.join(format!(
        "{}.bak",
        exe_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("firma-server.exe")
    ));
    let script_path = exe_dir.join("update-apply.bat");

    let log_path = exe_dir.join("update.log");

    // Uses `ping` instead of `timeout` because `timeout` fails in Session 0 (Windows Service) without stdin.
    let script = format!(
        "@echo off\r\n\
         set \"LOG={log}\"\r\n\
         echo [%DATE% %TIME%] Guncelleme basladi >> \"%LOG%\"\r\n\
         ping -n 3 127.0.0.1 >nul\r\n\
         sc stop {svc} >> \"%LOG%\" 2>&1\r\n\
         set /a TRIES=0\r\n\
         :waitstop\r\n\
         sc query {svc} | find \"STOPPED\" >nul\r\n\
         if %errorlevel%==0 goto doreplace\r\n\
         set /a TRIES+=1\r\n\
         if %TRIES% GEQ 10 goto forcekill\r\n\
         ping -n 2 127.0.0.1 >nul\r\n\
         goto waitstop\r\n\
         :forcekill\r\n\
         echo [%DATE% %TIME%] Zorla durduruluyor (taskkill) >> \"%LOG%\"\r\n\
         taskkill /F /IM \"{exename}\" >> \"%LOG%\" 2>&1\r\n\
         ping -n 2 127.0.0.1 >nul\r\n\
         :doreplace\r\n\
         ping -n 2 127.0.0.1 >nul\r\n\
         copy /Y \"{exe}\" \"{bak}\" >> \"%LOG%\" 2>&1\r\n\
         set /a MTRIES=0\r\n\
         :trymove\r\n\
         move /Y \"{staged}\" \"{exe}\" >> \"%LOG%\" 2>&1\r\n\
         if %errorlevel%==0 goto dostart\r\n\
         set /a MTRIES+=1\r\n\
         if %MTRIES% GEQ 10 goto dostart\r\n\
         ping -n 2 127.0.0.1 >nul\r\n\
         goto trymove\r\n\
         :dostart\r\n\
         sc start {svc} >> \"%LOG%\" 2>&1\r\n\
         echo [%DATE% %TIME%] Guncelleme tamamlandi >> \"%LOG%\"\r\n\
         del \"%~f0\" >nul 2>&1\r\n",
        log = log_path.to_string_lossy(),
        svc = service_name,
        exe = exe_path.to_string_lossy(),
        exename = exe_path.file_name().and_then(|n| n.to_str()).unwrap_or("firma-server-windows-x64.exe"),
        bak = bak_path.to_string_lossy(),
        staged = staged_path.to_string_lossy(),
    );

    std::fs::write(&script_path, script)
        .map_err(|e| format!("Güncelleme betiği yazılamadı: {}", e))?;

    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    const DETACHED_PROCESS: u32 = 0x00000008;
    Command::new("cmd.exe")
        .args(["/C", &script_path.to_string_lossy()])
        .creation_flags(CREATE_NO_WINDOW | DETACHED_PROCESS)
        .spawn()
        .map_err(|e| format!("Güncelleme betiği başlatılamadı: {}", e))?;

    Ok(())
}

#[cfg(not(windows))]
fn schedule_replace(exe_path: &Path, staged_path: &Path, _service_name: &str) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let mut perms = std::fs::metadata(staged_path)
        .map_err(|e| e.to_string())?
        .permissions();
    perms.set_mode(0o755);
    std::fs::set_permissions(staged_path, perms).map_err(|e| e.to_string())?;
    let bak_path = exe_path.with_extension("bak");
    let _ = std::fs::copy(exe_path, &bak_path);
    std::fs::rename(staged_path, exe_path).map_err(|e| e.to_string())?;
    Ok(())
}
