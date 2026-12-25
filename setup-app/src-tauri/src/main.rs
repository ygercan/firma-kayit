#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashSet,
    fs::{self, File},
    io::Write,
    net::{TcpListener, UdpSocket},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::{Duration, Instant},
};
use tauri::Emitter;

const REPO: &str = "ygercan/firma-kayit";
const DISCOVERY_PORT: u16 = 8788;
const AUTOSTART_VALUE_NAME: &str = "FirmaKayitServer";
const SERVER_BIN_NAME: &str = "firma-server-windows-x64.exe";
const LAUNCHER_BIN_NAME: &str = "Firma-Kayit-Server-windows-x64.exe";

#[derive(Debug, Clone, Serialize)]
struct ProgressEvent {
    percent: u8,
    step: String,
    detail: String,
}

#[derive(Debug, Clone, Serialize)]
struct PortCheckDto {
    port: u16,
    available: bool,
    suggested_port: u16,
    message: String,
}

#[derive(Debug, Clone, Serialize)]
struct DiscoveredServerDto {
    ip: String,
    port: u16,
    url: String,
    version: String,
    total_firms: i64,
}

#[derive(Debug, Clone, Serialize)]
struct HealthCheckDto {
    ok: bool,
    url: String,
    version: String,
    total_firms: i64,
    error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
struct LocalAssetsDto {
    has_server: bool,
    has_launcher: bool,
    has_client: bool,
    client_filename: Option<String>,
    setup_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ServerConfig {
    bind: String,
    data_dir: String,
    db_file: String,
    backup_dir: String,
    log_file: String,
}

#[derive(Debug, Clone, Deserialize)]
struct ServerInstallOptions {
    install_dir: String,
    data_dir: String,
    port: u16,
    autostart: bool,
    desktop_shortcut: bool,
    launch_after: bool,
}

#[derive(Debug, Clone, Deserialize)]
struct ClientInstallOptions {
    server_url: String,
    launch_after: bool,
}

#[derive(Debug, Clone, Deserialize)]
struct StandaloneInstallOptions {
    install_dir: String,
    data_dir: String,
    port: u16,
    autostart: bool,
    desktop_shortcut: bool,
    launch_after: bool,
}

#[derive(Debug, Clone, Serialize)]
struct InstallResultDto {
    ok: bool,
    mode: String,
    message: String,
    summary: Vec<String>,
    launch_path: Option<String>,
}

fn emit_progress(app: &tauri::AppHandle, percent: u8, step: &str, detail: &str) {
    let _ = app.emit(
        "setup-progress",
        ProgressEvent {
            percent,
            step: step.to_string(),
            detail: detail.to_string(),
        },
    );
}

fn exe_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

fn find_local_client_installer(dir: &Path) -> Option<PathBuf> {
    let entries = fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let p = entry.path();
        if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
            if name.ends_with("-setup.exe") && p.is_file() {
                return Some(p);
            }
        }
    }
    None
}

fn client_config_path() -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        PathBuf::from(appdata).join("FirmaKayit").join("server-config.json")
    } else if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home)
            .join(".config")
            .join("FirmaKayit")
            .join("server-config.json")
    } else {
        PathBuf::from("server-config.json")
    }
}

fn write_client_server_config(server_url: &str) -> Result<PathBuf, String> {
    let path = client_config_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Ayar klasörü oluşturulamadı: {}", e))?;
    }
    let cleaned = server_url.trim().trim_end_matches('/');
    let json = serde_json::json!({
        "server_url": cleaned
    });
    let text = serde_json::to_string_pretty(&json).map_err(|e| e.to_string())?;
    fs::write(&path, text).map_err(|e| format!("server-config.json yazılamadı: {}", e))?;
    Ok(path)
}

fn write_server_config(install_dir: &Path, data_dir: &Path, bind: String) -> Result<PathBuf, String> {
    fs::create_dir_all(install_dir).map_err(|e| format!("Kurulum klasörü oluşturulamadı: {}", e))?;
    fs::create_dir_all(data_dir).map_err(|e| format!("Veri klasörü oluşturulamadı: {}", e))?;
    fs::create_dir_all(data_dir.join("yedekler")).ok();

    let cfg_path = install_dir.join("config.json");
    let cfg = ServerConfig {
        bind,
        data_dir: data_dir.to_string_lossy().to_string(),
        db_file: "firma-kayit.db".to_string(),
        backup_dir: data_dir.join("yedekler").to_string_lossy().to_string(),
        log_file: data_dir.join("server.log").to_string_lossy().to_string(),
    };
    let text = serde_json::to_string_pretty(&cfg).map_err(|e| e.to_string())?;
    fs::write(&cfg_path, text).map_err(|e| format!("config.json yazılamadı: {}", e))?;
    Ok(cfg_path)
}

fn is_port_free(port: u16) -> bool {
    TcpListener::bind(("0.0.0.0", port)).is_ok()
}

fn find_free_port(preferred: u16) -> u16 {
    if preferred != DISCOVERY_PORT && is_port_free(preferred) {
        return preferred;
    }
    for candidate in (preferred + 1)..=(preferred.saturating_add(50)) {
        if candidate != DISCOVERY_PORT && is_port_free(candidate) {
            return candidate;
        }
    }
    for candidate in 8789..=8850 {
        if is_port_free(candidate) {
            return candidate;
        }
    }
    preferred
}

#[tauri::command]
fn get_default_paths() -> Value {
    #[cfg(windows)]
    {
        serde_json::json!({
            "server_install_dir": r"C:\FirmaKayitServer",
            "data_dir": r"C:\FirmaKayitData",
            "version": env!("CARGO_PKG_VERSION"),
        })
    }
    #[cfg(not(windows))]
    {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
        serde_json::json!({
            "server_install_dir": format!("{}/FirmaKayitServer", home),
            "data_dir": format!("{}/FirmaKayitData", home),
            "version": env!("CARGO_PKG_VERSION"),
        })
    }
}

#[tauri::command]
fn check_local_assets() -> LocalAssetsDto {
    let dir = exe_dir();
    let has_server = dir.join(SERVER_BIN_NAME).is_file();
    let has_launcher = dir.join(LAUNCHER_BIN_NAME).is_file();
    let client_path = find_local_client_installer(&dir);
    LocalAssetsDto {
        has_server,
        has_launcher,
        has_client: client_path.is_some(),
        client_filename: client_path
            .and_then(|p| p.file_name().map(|n| n.to_string_lossy().to_string())),
        setup_dir: dir.to_string_lossy().to_string(),
    }
}

#[tauri::command]
fn check_port(port: u16) -> PortCheckDto {
    if port == 0 {
        return PortCheckDto {
            port,
            available: false,
            suggested_port: 8787,
            message: "Geçersiz port numarası.".to_string(),
        };
    }
    if port == DISCOVERY_PORT {
        let suggested = find_free_port(8787);
        return PortCheckDto {
            port,
            available: false,
            suggested_port: suggested,
            message: format!("{} portu otomatik ağ keşfi (UDP) için ayrılmıştır.", DISCOVERY_PORT),
        };
    }
    if is_port_free(port) {
        PortCheckDto {
            port,
            available: true,
            suggested_port: port,
            message: format!("{} portu boş ve kullanıma hazır.", port),
        }
    } else {
        let suggested = find_free_port(port);
        PortCheckDto {
            port,
            available: false,
            suggested_port: suggested,
            message: format!(
                "{} portu başka bir uygulama tarafından kullanılıyor. Önerilen boş port: {}",
                port, suggested
            ),
        }
    }
}

#[tauri::command]
fn discover_servers() -> Vec<DiscoveredServerDto> {
    let mut found = Vec::new();
    let mut seen = HashSet::new();

    let Ok(sock) = UdpSocket::bind("0.0.0.0:0") else {
        return found;
    };
    let _ = sock.set_broadcast(true);
    let _ = sock.set_read_timeout(Some(Duration::from_millis(350)));
    let _ = sock.send_to(b"FIRMA_DISCOVER", ("255.255.255.255", DISCOVERY_PORT));

    let start = Instant::now();
    let mut buf = [0u8; 512];
    while start.elapsed() < Duration::from_millis(1500) {
        match sock.recv_from(&mut buf) {
            Ok((len, peer)) => {
                if let Ok(json) = serde_json::from_slice::<Value>(&buf[..len]) {
                    if json.get("service").and_then(|v| v.as_str()) == Some("firma-server") {
                        let ip = peer.ip().to_string();
                        let port = json.get("port").and_then(|v| v.as_u64()).unwrap_or(8787) as u16;
                        let url = format!("http://{}:{}", ip, port);
                        if seen.insert(url.clone()) {
                            found.push(DiscoveredServerDto {
                                ip,
                                port,
                                url,
                                version: json
                                    .get("version")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("?")
                                    .to_string(),
                                total_firms: json
                                    .get("total_firms")
                                    .and_then(|v| v.as_i64())
                                    .unwrap_or(0),
                            });
                        }
                    }
                }
            }
            Err(_) => break,
        }
    }
    found
}

#[tauri::command]
async fn test_server_url(url: String) -> HealthCheckDto {
    let mut cleaned = url.trim().trim_end_matches('/').to_string();
    if !cleaned.starts_with("http://") && !cleaned.starts_with("https://") {
        cleaned = format!("http://{}", cleaned);
    }
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return HealthCheckDto {
                ok: false,
                url: cleaned,
                version: String::new(),
                total_firms: 0,
                error: Some(e.to_string()),
            };
        }
    };

    let endpoint = format!("{}/api/health", cleaned);
    match client.get(&endpoint).send().await {
        Ok(resp) if resp.status().is_success() => match resp.json::<Value>().await {
            Ok(v) => HealthCheckDto {
                ok: true,
                url: cleaned,
                version: v
                    .get("version")
                    .and_then(|x| x.as_str())
                    .unwrap_or("?")
                    .to_string(),
                total_firms: v.get("total_firms").and_then(|x| x.as_i64()).unwrap_or(0),
                error: None,
            },
            Err(e) => HealthCheckDto {
                ok: false,
                url: cleaned,
                version: String::new(),
                total_firms: 0,
                error: Some(format!("Geçersiz sunucu yanıtı: {}", e)),
            },
        },
        Ok(resp) => HealthCheckDto {
            ok: false,
            url: cleaned,
            version: String::new(),
            total_firms: 0,
            error: Some(format!("Sunucu HTTP {} döndü.", resp.status())),
        },
        Err(e) => HealthCheckDto {
            ok: false,
            url: cleaned,
            version: String::new(),
            total_firms: 0,
            error: Some(format!("Sunucuya ulaşılamadı: {}", e)),
        },
    }
}

#[tauri::command]
fn pick_folder(default_path: String) -> Option<String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let escaped = default_path.replace('\'', "''");
        let ps = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             $f = New-Object System.Windows.Forms.FolderBrowserDialog; \
             $f.Description = 'Klasör seçin'; \
             $f.ShowNewFolderButton = $true; \
             if (Test-Path '{0}') {{ $f.SelectedPath = '{0}' }}; \
             if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $f.SelectedPath }}",
            escaped
        );
        let out = Command::new("powershell")
            .args(["-NoProfile", "-STA", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()?;
        let selected = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if selected.is_empty() {
            None
        } else {
            Some(selected)
        }
    }
    #[cfg(not(windows))]
    {
        let _ = default_path;
        None
    }
}

async fn fetch_latest_release() -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .user_agent("firma-kayit-kurulum")
        .build()
        .map_err(|e| e.to_string())?;
    let url = format!("https://api.github.com/repos/{}/releases/latest", REPO);
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("GitHub Release bilgisi alınamadı: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("GitHub HTTP {} döndü.", resp.status()));
    }
    resp.json::<Value>()
        .await
        .map_err(|e| format!("Release JSON çözülemedi: {}", e))
}

fn find_asset_url(release: &Value, predicate: impl Fn(&str) -> bool) -> Option<(String, String)> {
    let assets = release.get("assets")?.as_array()?;
    for a in assets {
        let name = a.get("name")?.as_str()?;
        let url = a.get("browser_download_url")?.as_str()?;
        if predicate(name) {
            return Some((name.to_string(), url.to_string()));
        }
    }
    None
}

async fn download_file_with_progress(
    app: &tauri::AppHandle,
    url: &str,
    dest: &Path,
    label: &str,
    base_pct: u8,
    span_pct: u8,
) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .user_agent("firma-kayit-kurulum")
        .build()
        .map_err(|e| e.to_string())?;

    let mut resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("{} indirilemedi: {}", label, e))?;
    if !resp.status().is_success() {
        return Err(format!("{} indirme hatası: HTTP {}", label, resp.status()));
    }

    let total = resp.content_length().unwrap_or(0);
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp = dest.with_extension("download");
    let mut file = File::create(&tmp).map_err(|e| format!("Dosya oluşturulamadı: {}", e))?;
    let mut downloaded: u64 = 0;
    let mut last_pct: u8 = base_pct;

    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        downloaded += chunk.len() as u64;
        if total > 0 {
            let frac = (downloaded as f64 / total as f64).min(1.0);
            let p = base_pct.saturating_add((frac * span_pct as f64) as u8);
            if p != last_pct {
                last_pct = p;
                let mb_done = downloaded as f64 / 1_048_576.0;
                let mb_total = total as f64 / 1_048_576.0;
                emit_progress(
                    app,
                    p,
                    label,
                    &format!("{:.1} MB / {:.1} MB indiriliyor...", mb_done, mb_total),
                );
            }
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);
    if dest.exists() {
        let _ = fs::remove_file(dest);
    }
    fs::rename(&tmp, dest).map_err(|e| format!("Dosya yerleştirilemedi: {}", e))?;
    Ok(())
}

async fn obtain_asset(
    app: &tauri::AppHandle,
    release_cache: &mut Option<Value>,
    local_candidate: Option<PathBuf>,
    dest: &Path,
    label: &str,
    predicate: impl Fn(&str) -> bool,
    base_pct: u8,
    span_pct: u8,
) -> Result<String, String> {
    if let Some(local) = local_candidate {
        if local.is_file() {
            emit_progress(app, base_pct, label, "Yerel klasörden kopyalanıyor...");
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            if local != dest {
                fs::copy(&local, dest).map_err(|e| format!("{} kopyalanamadı: {}", label, e))?;
            }
            emit_progress(app, base_pct.saturating_add(span_pct), label, "Yerel dosya hazır.");
            return Ok("yerel".to_string());
        }
    }

    if release_cache.is_none() {
        emit_progress(app, base_pct, label, "En güncel sürüm kontrol ediliyor...");
        *release_cache = Some(fetch_latest_release().await?);
    }
    let rel = release_cache.as_ref().unwrap();
    let (asset_name, url) = find_asset_url(rel, predicate)
        .ok_or_else(|| format!("Release içinde {} bulunamadı.", label))?;
    download_file_with_progress(app, &url, dest, &format!("{} ({})", label, asset_name), base_pct, span_pct).await?;
    Ok(format!("indirildi: {}", asset_name))
}

#[cfg(windows)]
fn set_autostart(launcher_exe: &Path, enabled: bool) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    if enabled {
        let val = format!("\"{}\"", launcher_exe.to_string_lossy());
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
    }
    Ok(())
}

#[cfg(not(windows))]
fn set_autostart(_launcher_exe: &Path, _enabled: bool) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn create_desktop_shortcut(target: &Path, shortcut_name: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let t = target.to_string_lossy().replace('\'', "''");
    let wd = target
        .parent()
        .map(|p| p.to_string_lossy().replace('\'', "''"))
        .unwrap_or_default();
    let name = shortcut_name.replace('\'', "''");
    let ps = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $lnk = $ws.CreateShortcut(\"$env:USERPROFILE\\Desktop\\{}.lnk\"); \
         $lnk.TargetPath = '{}'; \
         $lnk.WorkingDirectory = '{}'; \
         $lnk.Save()",
        name, t, wd
    );
    let _ = Command::new("powershell")
        .args(["-NoProfile", "-Command", &ps])
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(not(windows))]
fn create_desktop_shortcut(_target: &Path, _shortcut_name: &str) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn run_client_installer(installer_exe: &Path) -> Result<(), String> {
    let st = Command::new(installer_exe)
        .arg("/S")
        .status()
        .map_err(|e| format!("İstemci kurulumu çalıştırılamadı: {}", e))?;
    if !st.success() {
        return Err(format!("İstemci kurulumu hata ile çıktı (kod: {:?}).", st.code()));
    }
    Ok(())
}

#[cfg(not(windows))]
fn run_client_installer(_installer_exe: &Path) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
async fn install_server(
    app: tauri::AppHandle,
    opts: ServerInstallOptions,
) -> Result<InstallResultDto, String> {
    let install_dir = PathBuf::from(opts.install_dir.trim());
    let data_dir = PathBuf::from(opts.data_dir.trim());
    let bind = format!("0.0.0.0:{}", opts.port);
    let local_dir = exe_dir();
    let mut release_cache = None;

    emit_progress(&app, 5, "Hazırlanıyor", "Klasörler oluşturuluyor...");
    let server_dest = install_dir.join(SERVER_BIN_NAME);
    let launcher_dest = install_dir.join(LAUNCHER_BIN_NAME);

    let s1 = obtain_asset(
        &app,
        &mut release_cache,
        Some(local_dir.join(SERVER_BIN_NAME)),
        &server_dest,
        "Sunucu Motoru",
        |n| n == SERVER_BIN_NAME,
        10,
        35,
    )
    .await?;

    let s2 = obtain_asset(
        &app,
        &mut release_cache,
        Some(local_dir.join(LAUNCHER_BIN_NAME)),
        &launcher_dest,
        "Sunucu Başlatıcı",
        |n| n == LAUNCHER_BIN_NAME,
        45,
        35,
    )
    .await?;

    emit_progress(&app, 84, "Yapılandırılıyor", "config.json yazılıyor (mevcut DB korunur)...");
    write_server_config(&install_dir, &data_dir, bind.clone())?;

    let mut summary = vec![
        format!("Kurulum klasörü: {}", install_dir.display()),
        format!("Veri klasörü: {}", data_dir.display()),
        format!("Bağlantı adresi: http://0.0.0.0:{}", opts.port),
        format!("Sunucu motoru: {}", s1),
        format!("Sunucu başlatıcı: {}", s2),
    ];

    if opts.autostart {
        emit_progress(&app, 90, "Otomatik Başlatma", "Windows açılış kaydı ekleniyor...");
        let _ = set_autostart(&launcher_dest, true);
        summary.push("Windows açılışında otomatik başlatma: Açık".to_string());
    }
    if opts.desktop_shortcut {
        emit_progress(&app, 95, "Kısayol", "Masaüstü kısayolu oluşturuluyor...");
        let _ = create_desktop_shortcut(&launcher_dest, "Firma Kayıt Server");
        summary.push("Masaüstü kısayolu oluşturuldu.".to_string());
    }

    if opts.launch_after {
        let _ = Command::new(&launcher_dest)
            .current_dir(&install_dir)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn();
    }

    emit_progress(&app, 100, "Tamamlandı", "Sunucu kurulumu başarıyla tamamlandı.");
    Ok(InstallResultDto {
        ok: true,
        mode: "server".to_string(),
        message: "Sunucu kurulumu başarıyla tamamlandı.".to_string(),
        summary,
        launch_path: Some(launcher_dest.to_string_lossy().to_string()),
    })
}

#[tauri::command]
async fn install_client(
    app: tauri::AppHandle,
    opts: ClientInstallOptions,
) -> Result<InstallResultDto, String> {
    let mut server_url = opts.server_url.trim().trim_end_matches('/').to_string();
    if !server_url.starts_with("http://") && !server_url.starts_with("https://") {
        server_url = format!("http://{}", server_url);
    }

    emit_progress(&app, 10, "Ayarlar Yazılıyor", "Sunucu bağlantısı kaydediliyor...");
    let cfg_path = write_client_server_config(&server_url)?;

    let local_dir = exe_dir();
    let temp_installer = std::env::temp_dir().join("Firma-Kayit-Sistemi-setup.exe");
    let mut release_cache = None;

    let src = obtain_asset(
        &app,
        &mut release_cache,
        find_local_client_installer(&local_dir),
        &temp_installer,
        "İstemci Kurulum Paketi",
        |n| n.ends_with("-setup.exe"),
        20,
        55,
    )
    .await?;

    emit_progress(&app, 80, "Kuruluyor", "İstemci sessizce kuruluyor...");
    run_client_installer(&temp_installer)?;

    let client_exe = find_installed_client_exe();
    if opts.launch_after {
        if let Some(ref exe) = client_exe {
            let _ = Command::new(exe)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn();
        }
    }

    emit_progress(&app, 100, "Tamamlandı", "İstemci kurulumu tamamlandı.");
    Ok(InstallResultDto {
        ok: true,
        mode: "client".to_string(),
        message: "İstemci kurulumu başarıyla tamamlandı.".to_string(),
        summary: vec![
            format!("Sunucu adresi: {}", server_url),
            format!("Bağlantı ayarı: {}", cfg_path.display()),
            format!("Kurulum kaynağı: {}", src),
        ],
        launch_path: client_exe.map(|p| p.to_string_lossy().to_string()),
    })
}

#[tauri::command]
async fn install_standalone(
    app: tauri::AppHandle,
    opts: StandaloneInstallOptions,
) -> Result<InstallResultDto, String> {
    let install_dir = PathBuf::from(opts.install_dir.trim());
    let data_dir = PathBuf::from(opts.data_dir.trim());
    let bind = format!("127.0.0.1:{}", opts.port);
    let local_url = format!("http://127.0.0.1:{}", opts.port);
    let local_dir = exe_dir();
    let mut release_cache = None;

    emit_progress(&app, 5, "Hazırlanıyor", "Tek bilgisayar modu kuruluyor...");
    let server_dest = install_dir.join(SERVER_BIN_NAME);
    let launcher_dest = install_dir.join(LAUNCHER_BIN_NAME);
    let temp_installer = std::env::temp_dir().join("Firma-Kayit-Sistemi-setup.exe");

    obtain_asset(
        &app,
        &mut release_cache,
        Some(local_dir.join(SERVER_BIN_NAME)),
        &server_dest,
        "Yerel Sunucu Motoru",
        |n| n == SERVER_BIN_NAME,
        8,
        24,
    )
    .await?;

    obtain_asset(
        &app,
        &mut release_cache,
        Some(local_dir.join(LAUNCHER_BIN_NAME)),
        &launcher_dest,
        "Sunucu Başlatıcı",
        |n| n == LAUNCHER_BIN_NAME,
        32,
        22,
    )
    .await?;

    obtain_asset(
        &app,
        &mut release_cache,
        find_local_client_installer(&local_dir),
        &temp_installer,
        "Masaüstü İstemci",
        |n| n.ends_with("-setup.exe"),
        54,
        26,
    )
    .await?;

    emit_progress(&app, 82, "Yapılandırılıyor", "Yerel mod (127.0.0.1) ayarlanıyor...");
    write_server_config(&install_dir, &data_dir, bind)?;
    write_client_server_config(&local_url)?;

    emit_progress(&app, 88, "İstemci Kuruluyor", "Masaüstü uygulaması kuruluyor...");
    run_client_installer(&temp_installer)?;

    if opts.autostart {
        let _ = set_autostart(&launcher_dest, true);
    }
    if opts.desktop_shortcut {
        let _ = create_desktop_shortcut(&launcher_dest, "Firma Kayıt Server");
    }

    let client_exe = find_installed_client_exe();
    if opts.launch_after {
        let _ = Command::new(&launcher_dest)
            .current_dir(&install_dir)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn();
        if let Some(ref exe) = client_exe {
            std::thread::sleep(Duration::from_millis(800));
            let _ = Command::new(exe)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn();
        }
    }

    emit_progress(&app, 100, "Tamamlandı", "Tek bilgisayar kurulumu tamamlandı.");
    Ok(InstallResultDto {
        ok: true,
        mode: "standalone".to_string(),
        message: "Tek bilgisayar (Hepsi Bir Arada) kurulumu tamamlandı.".to_string(),
        summary: vec![
            format!("Veri klasörü: {}", data_dir.display()),
            format!("Yerel adres: {} (yalnızca bu PC)", local_url),
            "İleride 2. bilgisayar eklemek isterseniz config.json içinde 127.0.0.1 yerine 0.0.0.0 yazabilirsiniz.".to_string(),
        ],
        launch_path: client_exe.map(|p| p.to_string_lossy().to_string()),
    })
}

fn find_installed_client_exe() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        let mut candidates = Vec::new();
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            let base = PathBuf::from(&local);
            candidates.push(base.join("Firma Kayit Sistemi").join("firma-kayit-client.exe"));
            candidates.push(base.join("Programs").join("Firma Kayit Sistemi").join("firma-kayit-client.exe"));
        }
        if let Ok(pf) = std::env::var("ProgramFiles") {
            candidates.push(PathBuf::from(pf).join("Firma Kayit Sistemi").join("firma-kayit-client.exe"));
        }
        candidates.into_iter().find(|p| p.is_file())
    }
    #[cfg(not(windows))]
    {
        None
    }
}

#[tauri::command]
fn launch_app(path: String) -> Result<(), String> {
    let p = PathBuf::from(path);
    let mut cmd = Command::new(&p);
    if let Some(parent) = p.parent() {
        cmd.current_dir(parent);
    }
    cmd.stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Uygulama başlatılamadı: {}", e))?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_default_paths,
            check_local_assets,
            check_port,
            discover_servers,
            test_server_url,
            pick_folder,
            install_server,
            install_client,
            install_standalone,
            launch_app
        ])
        .run(tauri::generate_context!())
        .expect("Kurulum sihirbazı başlatılamadı");
}
