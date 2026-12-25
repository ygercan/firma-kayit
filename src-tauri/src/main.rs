#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::net::{TcpStream, ToSocketAddrs, UdpSocket};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DiscoveredServer {
    ip: String,
    port: u16,
    url: String,
    version: String,
    total_firms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DiagnosticsResult {
    reachable: bool,
    host: String,
    port: u16,
    latency_ms: u64,
    detail: String,
}

#[tauri::command]
fn discover_servers() -> Vec<DiscoveredServer> {
    let mut found = Vec::new();
    let mut seen = HashSet::new();

    let Ok(sock) = UdpSocket::bind("0.0.0.0:0") else {
        return found;
    };
    let _ = sock.set_broadcast(true);
    let _ = sock.set_read_timeout(Some(Duration::from_millis(350)));

    let payload = b"FIRMA_DISCOVER";
    let _ = sock.send_to(payload, "255.255.255.255:8788");

    let start = Instant::now();
    let mut buf = [0u8; 512];
    while start.elapsed() < Duration::from_millis(1400) {
        match sock.recv_from(&mut buf) {
            Ok((len, peer)) => {
                if let Ok(json) = serde_json::from_slice::<serde_json::Value>(&buf[..len]) {
                    if json.get("service").and_then(|v| v.as_str()) == Some("firma-server") {
                        let ip = peer.ip().to_string();
                        let port = json.get("port").and_then(|v| v.as_u64()).unwrap_or(8787) as u16;
                        let url = format!("http://{}:{}", ip, port);
                        if seen.insert(url.clone()) {
                            found.push(DiscoveredServer {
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
            Err(_) => continue,
        }
    }

    found
}

#[tauri::command]
fn diagnose_server(url: String) -> DiagnosticsResult {
    let cleaned = url
        .trim()
        .trim_start_matches("http://")
        .trim_start_matches("https://");
    let host_port = cleaned.split('/').next().unwrap_or("");
    let (host, port) = if let Some((h, p)) = host_port.rsplit_once(':') {
        (h.to_string(), p.parse::<u16>().unwrap_or(8787))
    } else {
        (host_port.to_string(), 80)
    };

    if host.is_empty() {
        return DiagnosticsResult {
            reachable: false,
            host,
            port,
            latency_ms: 0,
            detail: "Geçersiz sunucu adresi.".to_string(),
        };
    }

    let addr_str = format!("{}:{}", host, port);
    let addrs: Vec<_> = match addr_str.to_socket_addrs() {
        Ok(it) => it.collect(),
        Err(e) => {
            return DiagnosticsResult {
                reachable: false,
                host,
                port,
                latency_ms: 0,
                detail: format!("Adres çözümlenemedi ({}).", e),
            }
        }
    };

    let start = Instant::now();
    for addr in addrs {
        match TcpStream::connect_timeout(&addr, Duration::from_millis(2500)) {
            Ok(_) => {
                let latency_ms = start.elapsed().as_millis() as u64;
                return DiagnosticsResult {
                    reachable: true,
                    host,
                    port,
                    latency_ms,
                    detail: format!("TCP portu açık ({}:{} • {} ms).", addr.ip(), port, latency_ms),
                };
            }
            Err(e) => {
                let kind = e.kind();
                let msg = match kind {
                    std::io::ErrorKind::ConnectionRefused => format!(
                        "Sunucuya ulaşıldı fakat {} portu kapalı veya servis çalışmıyor.",
                        port
                    ),
                    std::io::ErrorKind::TimedOut => format!(
                        "Zaman aşımı: {} adresine veya {} portuna ulaşılamıyor (VPN / güvenlik duvarı engeli olabilir).",
                        host, port
                    ),
                    _ => format!("TCP bağlantı hatası ({}:{}): {}", host, port, e),
                };
                return DiagnosticsResult {
                    reachable: false,
                    host,
                    port,
                    latency_ms: start.elapsed().as_millis() as u64,
                    detail: msg,
                };
            }
        }
    }

    DiagnosticsResult {
        reachable: false,
        host,
        port,
        latency_ms: 0,
        detail: "Sunucu adresi bulunamadı.".to_string(),
    }
}

#[tauri::command]
async fn open_portal_window(
    app: tauri::AppHandle,
    label: String,
    title: String,
    url: String,
    init_script: String,
) -> Result<(), String> {
    use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

    let safe_label: String = label
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();

    if let Some(existing) = app.get_webview_window(&safe_label) {
        let _ = existing.close();
        std::thread::sleep(std::time::Duration::from_millis(180));
    }

    let parsed_url = url.parse().map_err(|e| format!("Geçersiz URL: {}", e))?;
    let app_for_popup = app.clone();
    let parent_label = safe_label.clone();
    let popup_title = title.clone();
    let ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";

    let mut builder = WebviewWindowBuilder::new(&app, safe_label, WebviewUrl::External(parsed_url))
        .title(title)
        .inner_size(1180.0, 780.0)
        .center()
        .background_color(tauri::window::Color(255, 255, 255, 255))
        .on_new_window(move |popup_url, features| {
            use std::sync::atomic::{AtomicU64, Ordering};
            static POPUP_SEQ: AtomicU64 = AtomicU64::new(1);

            let seq = POPUP_SEQ.fetch_add(1, Ordering::Relaxed);
            let popup_label = format!("{}_p{}", parent_label, seq);

            let popup_res = WebviewWindowBuilder::new(
                &app_for_popup,
                popup_label,
                WebviewUrl::External(popup_url),
            )
            .window_features(features)
            .title(&popup_title)
            .inner_size(1240.0, 820.0)
            .center()
            .focused(true)
            .background_color(tauri::window::Color(255, 255, 255, 255))
            .user_agent(ua)
            .build();

            match popup_res {
                Ok(popup_win) => {
                    if let Some(parent_win) = app_for_popup.get_webview_window(&parent_label) {
                        let _ = parent_win.minimize();
                    }
                    let _ = popup_win.set_focus();
                    tauri::webview::NewWindowResponse::Create { window: popup_win }
                }
                Err(_) => tauri::webview::NewWindowResponse::Allow,
            }
        })
        .user_agent(ua);

    if !init_script.trim().is_empty() {
        builder = builder.initialization_script(&init_script);
    }

    builder
        .build()
        .map_err(|e| format!("Portal penceresi açılamadı: {}", e))?;

    Ok(())
}

#[tauri::command]
fn send_desktop_notification(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| format!("Bildirim gönderilemedi: {}", e))
}

#[tauri::command]
fn read_setup_server_url() -> Option<String> {
    let path = if let Ok(appdata) = std::env::var("APPDATA") {
        std::path::PathBuf::from(appdata)
            .join("FirmaKayit")
            .join("server-config.json")
    } else if let Ok(home) = std::env::var("HOME") {
        std::path::PathBuf::from(home)
            .join(".config")
            .join("FirmaKayit")
            .join("server-config.json")
    } else {
        return None;
    };
    let text = std::fs::read_to_string(path).ok()?;
    let json: serde_json::Value = serde_json::from_str(&text).ok()?;
    json.get("server_url")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().trim_end_matches('/').to_string())
        .filter(|s| !s.is_empty())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            discover_servers,
            diagnose_server,
            open_portal_window,
            send_desktop_notification,
            read_setup_server_url
        ])
        .run(tauri::generate_context!())
        .expect("Tauri uygulaması başlatılamadı");
}
