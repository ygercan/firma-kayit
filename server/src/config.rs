use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerConfig {
    pub bind: String,
    pub data_dir: String,
    pub db_file: String,
    pub backup_dir: String,
    pub log_file: String,
}

impl ServerConfig {
    pub fn from_data_dir(data_dir: &Path, bind: String) -> Self {
        let dir = data_dir.to_string_lossy().to_string();
        Self {
            bind,
            data_dir: dir,
            db_file: "firma-kayit.db".to_string(),
            backup_dir: data_dir.join("yedekler").to_string_lossy().to_string(),
            log_file: data_dir.join("server.log").to_string_lossy().to_string(),
        }
    }

    pub fn db_path(&self) -> PathBuf {
        PathBuf::from(&self.data_dir).join(&self.db_file)
    }

    pub fn backup_dir_path(&self) -> PathBuf {
        PathBuf::from(&self.backup_dir)
    }

    pub fn log_path(&self) -> PathBuf {
        PathBuf::from(&self.log_file)
    }

    pub fn ensure_dirs(&self) -> std::io::Result<()> {
        fs::create_dir_all(&self.data_dir)?;
        fs::create_dir_all(&self.backup_dir)?;
        if let Some(parent) = self.log_path().parent() {
            fs::create_dir_all(parent)?;
        }
        Ok(())
    }
}

pub fn default_config_path() -> PathBuf {
    if let Ok(env_path) = std::env::var("FIRMA_CONFIG_PATH") {
        return PathBuf::from(env_path);
    }
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."));
    exe_dir.join("config.json")
}

pub fn default_data_dir() -> PathBuf {
    if let Ok(env_dir) = std::env::var("FIRMA_DATA_DIR") {
        return PathBuf::from(env_dir);
    }
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."));
    exe_dir.join("data")
}

pub fn load_or_create_config(config_path: &Path) -> ServerConfig {
    if config_path.exists() {
        if let Ok(raw) = fs::read_to_string(config_path) {
            if let Ok(mut cfg) = serde_json::from_str::<ServerConfig>(&raw) {
                if let Ok(bind) = std::env::var("FIRMA_BIND") {
                    cfg.bind = bind;
                }
                if let Ok(data_dir) = std::env::var("FIRMA_DATA_DIR") {
                    cfg.data_dir = data_dir;
                }
                return cfg;
            }
        }
    }

    let bind = std::env::var("FIRMA_BIND").unwrap_or_else(|_| "0.0.0.0:8787".to_string());
    let data_dir = default_data_dir();
    let cfg = ServerConfig::from_data_dir(&data_dir, bind);
    let _ = save_config(config_path, &cfg);
    cfg
}

pub fn save_config(config_path: &Path, cfg: &ServerConfig) -> std::io::Result<()> {
    if let Some(parent) = config_path.parent() {
        fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
    fs::write(config_path, json)
}

pub fn append_log(log_path: &Path, msg: &str) {
    let ts = Utc::now().format("%Y-%m-%d %H:%M:%S UTC");
    let line = format!("[{}] {}\n", ts, msg);
    if let Some(parent) = log_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(log_path) {
        let _ = f.write_all(line.as_bytes());
    }
    let _ = std::io::stdout().write_all(line.as_bytes());
}

pub fn read_last_logs(log_path: &Path, max_lines: usize) -> Vec<String> {
    let Ok(raw) = fs::read_to_string(log_path) else {
        return vec!["Henüz log kaydı yok.".to_string()];
    };
    let lines: Vec<String> = raw.lines().map(|s| s.to_string()).collect();
    let start = lines.len().saturating_sub(max_lines);
    lines[start..].to_vec()
}
