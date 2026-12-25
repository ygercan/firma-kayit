#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    net::UdpSocket,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

const REPO: &str = "ygercan/firma-kayit";
const AUTOSTART_VALUE_NAME: &str = "FirmaKayitServer";
const UPDATE_EXIT_CODE: i32 = 42;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ServerConfig {
    bind: String,
    data_dir: String,
    db_file: String,
    backup_dir: String,
    log_file: String,
}

impl ServerConfig {
    fn from_data_dir(data_dir: &Path, bind: String) -> Self {
        Self {
            bind,
            data_dir: data_dir.to_string_lossy().to_string(),
            db_file: "firma-kayit.db".to_string(),
            backup_dir: data_dir.join("yedekler").to_string_lossy().to_string(),
            log_file: data_dir.join("server.log").to_string_lossy().to_string(),
        }
    }

    fn port(&self) -> u16 {
        self.bind
            .rsplit(':')
            .next()
            .and_then(|p| p.parse::<u16>().ok())
            .unwrap_or(8787)
    }
}

#[derive(Debug, Clone, Serialize)]
struct StatusDto {
    running: bool,
    port: u16,
    lan_ip: String,
    url: String,
    admin_url: String,
    server_version: Option<String>,
    launcher_version: String,
    data_dir: String,
    backup_dir: String,
    db_path: Option<String>,
    total_firms: Option<i64>,
    autostart: bool,
    server_exe_found: bool,
    server_exe_path: String,
    last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
struct UpdateInfoDto {
    current_version: String,
    latest_version: String,
    has_update: bool,
    asset_name: String,
    download_url: Option<String>,
    release_url: String,
}

#[derive(Default)]
struct InnerState {
    child: Option<Child>,
    manual_stop: bool,
    last_error: Option<String>,
}

type SharedState = Arc<Mutex<InnerState>>;

fn exe_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

fn config_path() -> PathBuf {
    exe_dir().join("config.json")
}

fn load_or_create_config() -> ServerConfig {
    let path = config_path();
    if path.exists() {
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(cfg) = serde_json::from_str::<ServerConfig>(&raw) {
                return cfg;
            }
        }
    }
    let data_dir = exe_dir().join("data");
    let cfg = ServerConfig::from_data_dir(&data_dir, "0.0.0.0:8787".to_string());
    let _ = save_config(&cfg);
    cfg
}

fn save_config(cfg: &ServerConfig) -> Result<(), String> {
    let path = config_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Klasör oluşturulamadı: {}", e))?;
    }
    let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| format!("config.json yazılamadı: {}", e))
}

fn target_asset_name() -> &'static str {
    if cfg!(windows) {
        "firma-server-windows-x64.exe"
    } else {
        "firma-server-linux-x64"
    }
}

fn find_server_exe() -> (PathBuf, bool) {
    let dir = exe_dir();
    let candidates: &[&str] = if cfg!(windows) {
        &["firma-server-windows-x64.exe", "firma-server.exe"]
    } else {
        &["firma-server-linux-x64", "firma-server"]
    };
    for name in candidates {
        let p = dir.join(name);
        if p.exists() {
            return (p, true);
        }
    }
    (dir.join(target_asset_name()), false)
}

fn staged_path_for(server_exe: &Path) -> PathBuf {
    let name = server_exe
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(target_asset_name());
    server_exe
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(format!("{}.new", name))
}

fn backup_path_for(server_exe: &Path) -> PathBuf {
    let name = server_exe
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(target_asset_name());
    server_exe
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(format!("{}.bak", name))
}

fn apply_staged_if_exists(server_exe: &Path) -> Result<bool, String> {
    let staged = staged_path_for(server_exe);
    if !staged.exists() {
        return Ok(false);
    }
    let bak = backup_path_for(server_exe);
    if server_exe.exists() {
        let _ = fs::copy(server_exe, &bak);
    }

    let mut last_err = String::new();
    for _ in 0..15 {
        #[cfg(windows)]
        {
            if server_exe.exists() {
                if let Err(e) = fs::remove_file(server_exe) {
                    last_err = e.to_string();
                    std::thread::sleep(Duration::from_millis(250));
                    continue;
                }
            }
        }
        match fs::rename(&staged, server_exe) {
            Ok(_) => {
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    if let Ok(meta) = fs::metadata(server_exe) {
                        let mut perms = meta.permissions();
                        perms.set_mode(0o755);
                        let _ = fs::set_permissions(server_exe, perms);
                    }
                }
                return Ok(true);
            }
            Err(e) => {
                last_err = e.to_string();
                std::thread::sleep(Duration::from_millis(250));
            }
        }
    }
    Err(format!("Yeni sunucu dosyası değiştirilemedi: {}", last_err))
}

fn spawn_server_process(state: &SharedState) -> Result<(), String> {
    let (exe_path, found) = find_server_exe();
    if !found {
        let msg = format!("Sunucu dosyası bulunamadı: {}", exe_path.display());
        if let Ok(mut st) = state.lock() {
            st.last_error = Some(msg.clone());
        }
        return Err(msg);
    }

    if let Err(e) = apply_staged_if_exists(&exe_path) {
        if let Ok(mut st) = state.lock() {
            st.last_error = Some(e.clone());
        }
    }

    let mut cmd = Command::new(&exe_path);
    if let Some(parent) = exe_path.parent() {
        cmd.current_dir(parent);
    }
    cmd.env("FIRMA_MANAGED_BY_LAUNCHER", "1")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Sunucu başlatılamadı: {}", e))?;

    if let Ok(mut st) = state.lock() {
        st.child = Some(child);
        st.manual_stop = false;
        st.last_error = None;
    }
    Ok(())
}

fn stop_server_process(state: &SharedState, manual: bool) {
    let child_opt = {
        let Ok(mut st) = state.lock() else {
            return;
        };
        st.manual_stop = manual;
        st.child.take()
    };

    if let Some(mut child) = child_opt {
        let _ = child.kill();
        let _ = child.wait();
    }

    // Also terminate any orphaned/unmanaged firma-server instance still holding the port.
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        for name in ["firma-server-windows-x64.exe", "firma-server.exe"] {
            let _ = Command::new("taskkill")
                .args(["/F", "/IM", name])
                .creation_flags(CREATE_NO_WINDOW)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }
    }
}

fn is_child_running(state: &SharedState) -> bool {
    let Ok(mut st) = state.lock() else {
        return false;
    };
    if let Some(child) = st.child.as_mut() {
        match child.try_wait() {
            Ok(None) => true,
            Ok(Some(_)) => {
                st.child = None;
                false
            }
            Err(_) => {
                st.child = None;
                false
            }
        }
    } else {
        false
    }
}

fn detect_lan_ip() -> String {
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                let ip = addr.ip();
                if !ip.is_loopback() && !ip.is_unspecified() {
                    return ip.to_string();
                }
            }
        }
    }
    "127.0.0.1".to_string()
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

#[cfg(windows)]
fn is_autostart_enabled() -> bool {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    Command::new("reg")
        .args([
            "query",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
            "/v",
            AUTOSTART_VALUE_NAME,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

#[cfg(not(windows))]
fn is_autostart_enabled() -> bool {
    false
}

#[cfg(windows)]
fn set_autostart_enabled(enabled: bool) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let val = format!("\"{}\"", exe.to_string_lossy());
        let st = Command::new("reg")
            .args([
                "add",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                AUTOSTART_VALUE_NAME,
                "/t",
                "REG_SZ",
                "/d",
                &val,
                "/f",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| e.to_string())?;
        if !st.success() {
            return Err("Otomatik başlatma kaydı eklenemedi.".to_string());
        }
    } else {
        let _ = Command::new("reg")
            .args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                AUTOSTART_VALUE_NAME,
                "/f",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    }
    Ok(())
}

#[cfg(not(windows))]
fn set_autostart_enabled(_enabled: bool) -> Result<(), String> {
    Ok(())
}

async fn fetch_health(port: u16) -> Option<Value> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(2))
        .build()
        .ok()?;
    let url = format!("http://127.0.0.1:{}/api/health", port);
    let resp = client.get(url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    resp.json::<Value>().await.ok()
}

#[tauri::command]
async fn get_status(state: tauri::State<'_, SharedState>) -> Result<StatusDto, String> {
    let cfg = load_or_create_config();
    let port = cfg.port();
    let lan_ip = detect_lan_ip();
    let (exe_path, server_exe_found) = find_server_exe();
    let managed_running = is_child_running(state.inner());
    let health = fetch_health(port).await;
    let running = managed_running || health.is_some();

    let server_version = health
        .as_ref()
        .and_then(|v| v.get("version"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let db_path = health
        .as_ref()
        .and_then(|v| v.get("db_path"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let total_firms = health
        .as_ref()
        .and_then(|v| v.get("total_firms"))
        .and_then(|v| v.as_i64());

    let last_error = state
        .lock()
        .ok()
        .and_then(|st| st.last_error.clone());

    Ok(StatusDto {
        running,
        port,
        lan_ip: lan_ip.clone(),
        url: format!("http://{}:{}", lan_ip, port),
        admin_url: format!("http://127.0.0.1:{}", port),
        server_version,
        launcher_version: env!("CARGO_PKG_VERSION").to_string(),
        data_dir: cfg.data_dir,
        backup_dir: cfg.backup_dir,
        db_path,
        total_firms,
        autostart: is_autostart_enabled(),
        server_exe_found,
        server_exe_path: exe_path.to_string_lossy().to_string(),
        last_error,
    })
}

#[tauri::command]
fn start_server(state: tauri::State<'_, SharedState>) -> Result<String, String> {
    if is_child_running(state.inner()) {
        return Ok("Sunucu zaten çalışıyor.".to_string());
    }
    spawn_server_process(state.inner())?;
    Ok("Sunucu başlatıldı.".to_string())
}

#[tauri::command]
fn stop_server(state: tauri::State<'_, SharedState>) -> Result<String, String> {
    stop_server_process(state.inner(), true);
    Ok("Sunucu durduruldu.".to_string())
}

#[tauri::command]
fn restart_server(state: tauri::State<'_, SharedState>) -> Result<String, String> {
    stop_server_process(state.inner(), true);
    std::thread::sleep(Duration::from_millis(350));
    spawn_server_process(state.inner())?;
    Ok("Sunucu yeniden başlatıldı.".to_string())
}

#[tauri::command]
fn save_data_dir(
    state: tauri::State<'_, SharedState>,
    data_dir: String,
    port: Option<u16>,
) -> Result<String, String> {
    let trimmed = data_dir.trim();
    if trimmed.is_empty() {
        return Err("Veri klasörü boş olamaz.".to_string());
    }
    let dir = PathBuf::from(trimmed);
    let mut cfg = load_or_create_config();
    let bind_port = port.unwrap_or_else(|| cfg.port());
    cfg.data_dir = trimmed.to_string();
    cfg.backup_dir = dir.join("yedekler").to_string_lossy().to_string();
    cfg.log_file = dir.join("server.log").to_string_lossy().to_string();
    cfg.bind = format!("0.0.0.0:{}", bind_port);
    fs::create_dir_all(&cfg.data_dir).map_err(|e| format!("Klasör oluşturulamadı: {}", e))?;
    fs::create_dir_all(&cfg.backup_dir).map_err(|e| format!("Yedek klasörü oluşturulamadı: {}", e))?;
    save_config(&cfg)?;

    if is_child_running(state.inner()) {
        stop_server_process(state.inner(), true);
        std::thread::sleep(Duration::from_millis(350));
        spawn_server_process(state.inner())?;
        return Ok("Ayarlar kaydedildi ve sunucu yeniden başlatıldı.".to_string());
    }
    Ok("Ayarlar kaydedildi.".to_string())
}

#[tauri::command]
async fn trigger_backup() -> Result<Value, String> {
    let port = load_or_create_config().port();
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .post(format!("http://127.0.0.1:{}/api/backup/save", port))
        .send()
        .await
        .map_err(|e| format!("Sunucuya ulaşılamadı: {}", e))?;
    let body: Value = resp.json().await.map_err(|e| e.to_string())?;
    Ok(body)
}

#[tauri::command]
async fn get_clients() -> Result<Value, String> {
    let port = load_or_create_config().port();
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(format!("http://127.0.0.1:{}/api/clients", port))
        .send()
        .await
        .map_err(|e| format!("Bağlı makineler alınamadı: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    resp.json::<Value>().await.map_err(|e| e.to_string())
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<bool, String> {
    set_autostart_enabled(enabled)?;
    Ok(is_autostart_enabled())
}

#[tauri::command]
fn open_admin_panel() -> Result<(), String> {
    let port = load_or_create_config().port();
    let url = format!("http://127.0.0.1:{}", port);
    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("xdg-open").arg(&url).spawn();
    }
    Ok(())
}

#[tauri::command]
async fn check_update() -> Result<UpdateInfoDto, String> {
    let port = load_or_create_config().port();
    let current = fetch_health(port)
        .await
        .and_then(|v| v.get("version").and_then(|x| x.as_str()).map(|s| s.to_string()))
        .unwrap_or_else(|| env!("CARGO_PKG_VERSION").to_string());

    let url = format!("https://api.github.com/repos/{}/releases/latest", REPO);
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(&url)
        .header("User-Agent", format!("firma-kayit-server/{}", env!("CARGO_PKG_VERSION")))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Sürüm kontrolü başarısız: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub API hata: HTTP {}", resp.status()));
    }

    let json: Value = resp.json().await.map_err(|e| e.to_string())?;
    let tag = json.get("tag_name").and_then(|v| v.as_str()).unwrap_or("");
    let latest_clean = tag.trim_start_matches('v').to_string();
    let release_url = json
        .get("html_url")
        .and_then(|v| v.as_str())
        .unwrap_or("https://github.com/ygercan/firma-kayit/releases")
        .to_string();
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

    let has_update =
        !latest_clean.is_empty() && parse_semver(&latest_clean) > parse_semver(&current);

    Ok(UpdateInfoDto {
        current_version: current,
        latest_version: latest_clean,
        has_update,
        asset_name,
        download_url,
        release_url,
    })
}

#[tauri::command]
async fn apply_server_update(state: tauri::State<'_, SharedState>) -> Result<String, String> {
    let info = check_update().await?;
    if !info.has_update {
        return Ok(format!("Sunucu zaten güncel (v{}).", info.current_version));
    }
    let Some(dl_url) = info.download_url else {
        return Err(format!("Release içinde '{}' bulunamadı.", info.asset_name));
    };

    let (server_exe, _) = find_server_exe();
    let staged = staged_path_for(&server_exe);

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(&dl_url)
        .header("User-Agent", format!("firma-kayit-server/{}", env!("CARGO_PKG_VERSION")))
        .send()
        .await
        .map_err(|e| format!("İndirme başarısız: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("İndirme hatası: HTTP {}", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    if bytes.len() < 100_000 {
        return Err("İndirilen dosya beklenenden küçük, işlem iptal edildi.".to_string());
    }
    fs::write(&staged, &bytes).map_err(|e| format!("Dosya yazılamadı: {}", e))?;

    stop_server_process(state.inner(), true);
    std::thread::sleep(Duration::from_millis(600));
    apply_staged_if_exists(&server_exe)?;
    spawn_server_process(state.inner())?;

    let port = load_or_create_config().port();
    let mut verified_ver: Option<String> = None;
    for _ in 0..12 {
        tokio::time::sleep(Duration::from_millis(500)).await;
        if let Some(h) = fetch_health(port).await {
            verified_ver = h.get("version").and_then(|v| v.as_str()).map(|s| s.to_string());
            if verified_ver.as_deref() == Some(info.latest_version.as_str()) {
                break;
            }
        }
    }

    match verified_ver {
        Some(ref v) if v == &info.latest_version => Ok(format!(
            "Sunucu v{} sürümüne güncellendi ve doğrulandı.",
            v
        )),
        Some(v) => Err(format!(
            "Yeni dosya indirildi ancak port {} üzerinde hâlâ v{} çalışıyor. Görev Yöneticisi'nden eski firma-server sürecini kapatıp Başlat'a basın.",
            port, v
        )),
        None => Err(format!(
            "Sunucu güncellendi ancak port {} üzerinden henüz yanıt alınamadı. Başlat'a basıp kontrol edin.",
            port
        )),
    }
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn main() {
    let shared_state: SharedState = Arc::new(Mutex::new(InnerState::default()));
    let watcher_state = shared_state.clone();

    tauri::Builder::default()
        .manage(shared_state.clone())
        .setup(move |app| {
            let _ = load_or_create_config();
            let _ = spawn_server_process(&shared_state);

            // Background watcher: handles exit code 42 (update triggered from client/API)
            let ws = watcher_state.clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_secs(1));
                let mut should_restart_for_update = false;
                let mut unexpected_exit_msg: Option<String> = None;

                if let Ok(mut st) = ws.lock() {
                    if let Some(child) = st.child.as_mut() {
                        if let Ok(Some(status)) = child.try_wait() {
                            st.child = None;
                            if status.code() == Some(UPDATE_EXIT_CODE) {
                                should_restart_for_update = true;
                            } else if !st.manual_stop {
                                let base = format!(
                                    "Sunucu beklenmedik şekilde durdu (kod: {:?}).",
                                    status.code()
                                );
                                let log_file = load_or_create_config().log_file;
                                let detail = fs::read_to_string(&log_file)
                                    .ok()
                                    .and_then(|s| {
                                        s.lines()
                                            .rev()
                                            .map(str::trim)
                                            .find(|l| !l.is_empty())
                                            .map(|l| l.to_string())
                                    });
                                unexpected_exit_msg = Some(match detail {
                                    Some(line) => format!("{} Son kayıt: {}", base, line),
                                    None => base,
                                });
                            }
                        }
                    }
                    if let Some(msg) = unexpected_exit_msg {
                        st.last_error = Some(msg);
                    }
                }

                if should_restart_for_update {
                    std::thread::sleep(Duration::from_millis(300));
                    let _ = spawn_server_process(&ws);
                }
            });

            // System tray
            let open_item = MenuItem::with_id(app, "open", "Aç", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let start_item = MenuItem::with_id(app, "start", "Başlat", true, None::<&str>)?;
            let restart_item =
                MenuItem::with_id(app, "restart", "Yeniden Başlat", true, None::<&str>)?;
            let stop_item = MenuItem::with_id(app, "stop", "Durdur", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "Çıkış", true, None::<&str>)?;

            let menu = Menu::with_items(
                app,
                &[
                    &open_item,
                    &sep1,
                    &start_item,
                    &restart_item,
                    &stop_item,
                    &sep2,
                    &quit_item,
                ],
            )?;

            let tray_state = shared_state.clone();
            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Firma Kayıt Server")
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "open" => show_main_window(app),
                    "start" => {
                        let _ = spawn_server_process(&tray_state);
                    }
                    "restart" => {
                        stop_server_process(&tray_state, true);
                        std::thread::sleep(Duration::from_millis(350));
                        let _ = spawn_server_process(&tray_state);
                    }
                    "stop" => {
                        stop_server_process(&tray_state, true);
                    }
                    "quit" => {
                        stop_server_process(&tray_state, true);
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_status,
            start_server,
            stop_server,
            restart_server,
            save_data_dir,
            trigger_backup,
            get_clients,
            set_autostart,
            open_admin_panel,
            check_update,
            apply_server_update,
        ])
        .run(tauri::generate_context!())
        .expect("Firma Kayıt Server başlatılırken hata oluştu");
}
