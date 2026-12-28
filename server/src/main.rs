mod admin_ui;
mod config;
mod crypto;
mod db;
mod models;
mod updater;

use axum::{
    extract::{ConnectInfo, Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::{
        sse::{Event, KeepAlive, Sse},
        Html, IntoResponse,
    },
    routing::{delete, get, post, put},
    Json, Router,
};
use chrono::Utc;
use config::{append_log, default_config_path, load_or_create_config, read_last_logs, save_config, ServerConfig};
use models::*;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    convert::Infallible,
    net::SocketAddr,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::sync::{broadcast, oneshot};
use tokio_stream::{wrappers::BroadcastStream, StreamExt as _};
use tower_http::cors::{Any, CorsLayer};
use uuid::Uuid;

const SERVICE_NAME: &str = "FirmaKayitServer";
const DISCOVERY_PORT: u16 = 8788;
const LAUNCHER_UPDATE_EXIT_CODE: i32 = 42;

#[derive(Debug, Clone, Serialize)]
struct ClientInfo {
    id: String,
    ip: String,
    version: String,
    last_seen: String,
    last_seen_ts: i64,
}

struct AppState {
    conn: Mutex<Connection>,
    db_path: PathBuf,
    config_path: PathBuf,
    config: Mutex<ServerConfig>,
    crypto: crypto::Crypto,
    events_tx: broadcast::Sender<String>,
    active_clients: Mutex<HashMap<String, ClientInfo>>,
}

fn record_client(state: &AppState, addr: SocketAddr, headers: &HeaderMap) {
    let ip = addr.ip().to_string();
    let client_id = headers
        .get("x-client-id")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let version = headers
        .get("x-client-version")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_default();

    // Ignore loopback probes without a client id so the launcher itself doesn't clutter the list.
    if addr.ip().is_loopback() && client_id.is_none() {
        return;
    }

    let key = client_id.clone().unwrap_or_else(|| ip.clone());
    let now = Utc::now();
    let info = ClientInfo {
        id: key.clone(),
        ip,
        version,
        last_seen: now.to_rfc3339(),
        last_seen_ts: now.timestamp(),
    };

    if let Ok(mut map) = state.active_clients.lock() {
        let cutoff = now.timestamp() - 600;
        map.retain(|_, v| v.last_seen_ts >= cutoff);
        map.insert(key, info);
    }
}

fn emit_event(state: &AppState, action: &str, firm_id: &str) {
    let payload = json!({
        "type": "firms_changed",
        "action": action,
        "firm_id": firm_id,
        "ts": Utc::now().to_rfc3339(),
    });
    let _ = state.events_tx.send(payload.to_string());
}

fn log_event(state: &AppState, msg: &str) {
    if let Ok(cfg) = state.config.lock() {
        append_log(&cfg.log_path(), msg);
    }
}

#[derive(Debug, Deserialize)]
struct ListQuery {
    q: Option<String>,
    active_only: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct UpdateConfigPayload {
    data_dir: String,
    backup_dir: String,
    log_file: String,
    bind: String,
}

fn parse_json(raw: String) -> Value {
    serde_json::from_str(&raw).unwrap_or_else(|_| json!({}))
}

fn internal_err<E: std::fmt::Display>(err: E) -> (StatusCode, Json<Value>) {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({ "error": err.to_string() })),
    )
}

async fn admin_page() -> Html<&'static str> {
    Html(admin_ui::ADMIN_HTML)
}

async fn events_sse(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Sse<impl tokio_stream::Stream<Item = Result<Event, Infallible>>> {
    record_client(&state, addr, &headers);
    let rx = state.events_tx.subscribe();
    let stream = BroadcastStream::new(rx).filter_map(|msg| match msg {
        Ok(data) => Some(Ok(Event::default().data(data))),
        Err(_) => None,
    });
    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(15))
            .text("ping"),
    )
}

async fn get_clients_api(State(state): State<Arc<AppState>>) -> Json<Value> {
    let now_ts = Utc::now().timestamp();
    let cutoff = now_ts - 600;
    let mut list: Vec<ClientInfo> = if let Ok(mut map) = state.active_clients.lock() {
        map.retain(|_, v| v.last_seen_ts >= cutoff);
        map.values().cloned().collect()
    } else {
        Vec::new()
    };
    list.sort_by(|a, b| b.last_seen_ts.cmp(&a.last_seen_ts));
    Json(json!({ "count": list.len(), "clients": list }))
}

async fn shutdown_api(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !addr.ip().is_loopback() {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({ "error": "Bu uç nokta yalnızca sunucu içinden çağrılabilir." })),
        ));
    }
    log_event(&state, "Kapatma isteği alındı (/api/shutdown).");
    tokio::spawn(async {
        tokio::time::sleep(Duration::from_millis(250)).await;
        std::process::exit(0);
    });
    Ok(Json(json!({ "ok": true, "message": "Sunucu kapatılıyor..." })))
}

async fn update_check_api() -> Result<Json<updater::UpdateCheckResult>, (StatusCode, Json<Value>)> {
    let res = updater::check_latest_release()
        .await
        .map_err(internal_err)?;
    Ok(Json(res))
}

async fn update_apply_api(
    State(state): State<Arc<AppState>>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let info = updater::check_latest_release()
        .await
        .map_err(internal_err)?;
    if !info.has_update {
        return Ok(Json(json!({
            "ok": true,
            "updated": false,
            "message": format!("Sunucu zaten güncel (v{}).", info.current_version),
        })));
    }
    let Some(dl_url) = info.download_url else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({
                "error": format!("Release içinde '{}' dosyası bulunamadı.", info.asset_name)
            })),
        ));
    };

    log_event(
        &state,
        &format!("Güncelleme indiriliyor: v{} -> v{}", info.current_version, info.latest_version),
    );

    let managed = std::env::var("FIRMA_MANAGED_BY_LAUNCHER")
        .ok()
        .as_deref()
        == Some("1");

    let msg = if managed {
        let (_exe, _staged, size) = updater::download_staged_update(&dl_url)
            .await
            .map_err(internal_err)?;
        let m = format!(
            "Yeni sürüm indirildi ({} KB). Başlatıcı birkaç saniye içinde güncelleyip yeniden başlatacak.",
            size / 1024
        );
        let state_clone = state.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(500)).await;
            log_event(&state_clone, "Başlatıcıya güncelleme sinyali gönderildi (exit 42).");
            std::process::exit(LAUNCHER_UPDATE_EXIT_CODE);
        });
        m
    } else {
        updater::download_and_schedule_update(&dl_url, SERVICE_NAME)
            .await
            .map_err(internal_err)?
    };
    log_event(&state, &msg);

    Ok(Json(json!({
        "ok": true,
        "updated": true,
        "managed_by_launcher": managed,
        "latest_version": info.latest_version,
        "message": msg,
    })))
}

async fn get_config_api(State(state): State<Arc<AppState>>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let cfg = state.config.lock().map_err(|_| internal_err("config lock error"))?.clone();
    Ok(Json(json!({
        "config_path": state.config_path.to_string_lossy(),
        "active_db_path": state.db_path.to_string_lossy(),
        "config": cfg,
    })))
}

async fn update_config_api(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<UpdateConfigPayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let data_dir = payload.data_dir.trim();
    let backup_dir = payload.backup_dir.trim();
    let log_file = payload.log_file.trim();
    let bind = payload.bind.trim();

    if data_dir.is_empty() || bind.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Veri klasörü ve bind adresi zorunludur." })),
        ));
    }
    if bind.parse::<SocketAddr>().is_err() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Geçersiz bind adresi. Örn: 0.0.0.0:8787" })),
        ));
    }

    let mut cfg = state.config.lock().map_err(|_| internal_err("config lock error"))?;
    let old_db = state.db_path.clone();
    let new_cfg = ServerConfig {
        bind: bind.to_string(),
        data_dir: data_dir.to_string(),
        db_file: cfg.db_file.clone(),
        backup_dir: if backup_dir.is_empty() {
            PathBuf::from(data_dir).join("yedekler").to_string_lossy().to_string()
        } else {
            backup_dir.to_string()
        },
        log_file: if log_file.is_empty() {
            PathBuf::from(data_dir).join("server.log").to_string_lossy().to_string()
        } else {
            log_file.to_string()
        },
    };

    new_cfg.ensure_dirs().map_err(internal_err)?;

    let new_db = new_cfg.db_path();
    let mut migrated = false;
    if new_db != old_db && !new_db.exists() {
        let escaped = new_db.to_string_lossy().replace('\'', "''");
        let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
        conn.execute_batch(&format!("VACUUM INTO '{}';", escaped))
            .map_err(internal_err)?;
        migrated = true;
    }

    save_config(&state.config_path, &new_cfg).map_err(internal_err)?;
    append_log(
        &new_cfg.log_path(),
        &format!("Ayarlar güncellendi (data_dir={}, bind={}, migrated={})", new_cfg.data_dir, new_cfg.bind, migrated),
    );
    *cfg = new_cfg.clone();

    let message = if migrated {
        "Ayarlar kaydedildi ve mevcut veritabanı yeni klasöre kopyalandı. Aktif olması için servisi yeniden başlatın."
    } else {
        "Ayarlar kaydedildi. Değişikliğin tam aktif olması için servisi yeniden başlatın."
    };

    Ok(Json(json!({
        "ok": true,
        "migrated": migrated,
        "message": message,
        "config": new_cfg,
    })))
}

async fn get_logs_api(State(state): State<Arc<AppState>>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let log_path = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .log_path();
    let lines = read_last_logs(&log_path, 200);
    Ok(Json(json!({ "log_file": log_path.to_string_lossy(), "lines": lines })))
}

async fn save_backup_to_disk(State(state): State<Arc<AppState>>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let cfg = state.config.lock().map_err(|_| internal_err("config lock error"))?.clone();
    let backup_dir = cfg.backup_dir_path();
    std::fs::create_dir_all(&backup_dir).map_err(internal_err)?;
    let filename = format!("firma-kayit-yedek-{}.db", Utc::now().format("%Y%m%d-%H%M%S"));
    let target = backup_dir.join(&filename);
    let escaped = target.to_string_lossy().replace('\'', "''");

    {
        let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
        conn.execute_batch(&format!("VACUUM INTO '{}';", escaped))
            .map_err(internal_err)?;
    }

    append_log(&cfg.log_path(), &format!("Yedek oluşturuldu: {}", target.display()));
    Ok(Json(json!({ "ok": true, "path": target.to_string_lossy(), "filename": filename })))
}

#[derive(Debug, Deserialize)]
struct RestoreBackupPayload {
    filename: String,
}

async fn list_backups(State(state): State<Arc<AppState>>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let cfg = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .clone();
    let backup_dir = cfg.backup_dir_path();
    let mut items: Vec<(std::time::SystemTime, Value)> = Vec::new();

    if let Ok(entries) = std::fs::read_dir(&backup_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            if !name.ends_with(".db") {
                continue;
            }
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            let modified = meta.modified().unwrap_or(std::time::SystemTime::UNIX_EPOCH);
            let modified_iso: chrono::DateTime<Utc> = modified.into();
            items.push((
                modified,
                json!({
                    "filename": name,
                    "size_bytes": meta.len(),
                    "modified_at": modified_iso.to_rfc3339(),
                }),
            ));
        }
    }

    items.sort_by(|a, b| b.0.cmp(&a.0));
    let backups: Vec<Value> = items.into_iter().map(|(_, v)| v).collect();
    Ok(Json(json!({
        "backup_dir": backup_dir.to_string_lossy(),
        "backups": backups,
    })))
}

async fn restore_backup(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<RestoreBackupPayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let filename = payload.filename.trim().to_string();
    if filename.is_empty()
        || !filename.ends_with(".db")
        || filename.contains('/')
        || filename.contains('\\')
        || filename.contains("..")
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Geçersiz yedek dosya adı." })),
        ));
    }

    let cfg = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .clone();
    let backup_dir = cfg.backup_dir_path();
    let backup_path = backup_dir.join(&filename);
    if !backup_path.is_file() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Yedek dosyası bulunamadı." })),
        ));
    }

    // 1. Pre-validate the selected backup read-only before touching the live database.
    let total_firms_in_backup: i64 = {
        let check_conn = Connection::open_with_flags(
            &backup_path,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )
        .map_err(|e| {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": format!("Yedek dosyası açılamadı: {}", e) })),
            )
        })?;
        let check = db::quick_check(&check_conn);
        if check != "ok" {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": format!("Yedek dosyası bütünlük kontrolünden geçemedi: {}", check) })),
            ));
        }
        check_conn
            .query_row("SELECT COUNT(*) FROM firms", [], |r| r.get(0))
            .map_err(|e| {
                (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": format!("Yedek dosyası geçerli firma şeması içermiyor: {}", e) })),
                )
            })?
    };

    // 2. Create a safety backup of the current live DB, then swap atomically.
    std::fs::create_dir_all(&backup_dir).map_err(internal_err)?;
    let safety_name = format!(
        "firma-kayit-geri-yukleme-oncesi-{}.db",
        Utc::now().format("%Y%m%d-%H%M%S")
    );
    let safety_path = backup_dir.join(&safety_name);
    let safety_escaped = safety_path.to_string_lossy().replace('\'', "''");

    let db_path = state.db_path.clone();
    let tmp_restore = db_path.with_extension("db.restore_tmp");
    std::fs::copy(&backup_path, &tmp_restore).map_err(internal_err)?;

    {
        let mut conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
        conn.execute_batch(&format!("VACUUM INTO '{}';", safety_escaped))
            .map_err(|e| {
                let _ = std::fs::remove_file(&tmp_restore);
                internal_err(format!("Güvenlik yedeği alınamadı: {}", e))
            })?;

        // Release Windows file locks on live DB / WAL / SHM before replacing the file.
        if let Ok(mem_conn) = Connection::open_in_memory() {
            *conn = mem_conn;
        }

        let wal_path = db_path.with_extension("db-wal");
        let shm_path = db_path.with_extension("db-shm");
        let _ = std::fs::remove_file(&wal_path);
        let _ = std::fs::remove_file(&shm_path);

        if db_path.exists() {
            if let Err(e) = std::fs::remove_file(&db_path) {
                // Roll back to safety snapshot on lock/permission failure.
                if let Ok(reopen) = Connection::open(&db_path) {
                    let _ = db::init_db(&reopen);
                    *conn = reopen;
                }
                let _ = std::fs::remove_file(&tmp_restore);
                return Err(internal_err(format!("Mevcut veritabanı değiştirilemedi: {}", e)));
            }
        }

        if let Err(e) = std::fs::rename(&tmp_restore, &db_path) {
            let _ = std::fs::copy(&safety_path, &db_path);
            let _ = std::fs::remove_file(&tmp_restore);
            if let Ok(reopen) = Connection::open(&db_path) {
                let _ = db::init_db(&reopen);
                *conn = reopen;
            }
            return Err(internal_err(format!("Yedek dosyası yerleştirilemedi: {}", e)));
        }

        let new_conn = Connection::open(&db_path).map_err(|e| {
            let _ = std::fs::copy(&safety_path, &db_path);
            internal_err(format!("Geri yüklenen veritabanı açılamadı: {}", e))
        })?;
        db::init_db(&new_conn).map_err(internal_err)?;
        if let Err(e) = migrate_encrypt_portal_credentials(&new_conn, &state.crypto) {
            append_log(
                &cfg.log_path(),
                &format!("UYARI - geri yükleme sonrası şifreleme göçü: {}", e),
            );
        }
        *conn = new_conn;
    }

    append_log(
        &cfg.log_path(),
        &format!(
            "Yedekten geri yüklendi: {} ({} firma). Güvenlik yedeği: {}",
            filename, total_firms_in_backup, safety_name
        ),
    );
    emit_event(&state, "restore", "");

    Ok(Json(json!({
        "ok": true,
        "restored_file": filename,
        "safety_backup": safety_name,
        "total_firms": total_firms_in_backup,
        "message": format!(
            "Yedek başarıyla geri yüklendi ({} firma). Önceki veritabanı '{}' olarak saklandı.",
            total_firms_in_backup, safety_name
        )
    })))
}

async fn health(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    record_client(&state, addr, &headers);
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let total: i64 = conn
        .query_row("SELECT COUNT(*) FROM firms", [], |r| r.get(0))
        .map_err(internal_err)?;

    Ok(Json(json!({
        "status": "ok",
        "service": "firma-server",
        "version": env!("CARGO_PKG_VERSION"),
        "db_path": state.db_path.to_string_lossy(),
        "total_firms": total,
    })))
}

async fn get_stats(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Result<Json<Stats>, (StatusCode, Json<Value>)> {
    record_client(&state, addr, &headers);
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let stats = conn
        .query_row(
            r#"SELECT
                COUNT(*),
                COALESCE(SUM(CASE WHEN defter_turu = 'Genel Muhasebe' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN e_defter = 1 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN defter_turu = 'İşletme Defteri' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN serbest_meslek = 1 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN aktif = 1 THEN 1 ELSE 0 END), 0)
            FROM firms"#,
            [],
            |r| {
                Ok(Stats {
                    toplam_defter: r.get(0)?,
                    genel_muhasebe: r.get(1)?,
                    e_defter: r.get(2)?,
                    isletme: r.get(3)?,
                    serbest_meslek: r.get(4)?,
                    aktif_firma: r.get(5)?,
                })
            },
        )
        .map_err(internal_err)?;

    Ok(Json(stats))
}

async fn list_firms(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Query(params_q): Query<ListQuery>,
) -> Result<Json<Vec<FirmListItem>>, (StatusCode, Json<Value>)> {
    record_client(&state, addr, &headers);
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let q = params_q.q.unwrap_or_default().trim().to_string();
    let active_only = params_q.active_only.unwrap_or(false);
    let like = format!("%{}%", q);

    let sql = if active_only {
        r#"SELECT id, tanitici_ad, unvan_ad, unvan_soyad, vkn, tckn,
                  mukellefiyet_turu, defter_turu, e_defter, serbest_meslek,
                  aktif, version, updated_at
           FROM firms
           WHERE aktif = 1 AND (?1 = '' OR tanitici_ad LIKE ?2 OR unvan_ad LIKE ?2 OR unvan_soyad LIKE ?2 OR vkn LIKE ?2 OR tckn LIKE ?2)
           ORDER BY tanitici_ad COLLATE NOCASE ASC"#
    } else {
        r#"SELECT id, tanitici_ad, unvan_ad, unvan_soyad, vkn, tckn,
                  mukellefiyet_turu, defter_turu, e_defter, serbest_meslek,
                  aktif, version, updated_at
           FROM firms
           WHERE (?1 = '' OR tanitici_ad LIKE ?2 OR unvan_ad LIKE ?2 OR unvan_soyad LIKE ?2 OR vkn LIKE ?2 OR tckn LIKE ?2)
           ORDER BY tanitici_ad COLLATE NOCASE ASC"#
    };

    let mut stmt = conn.prepare(sql).map_err(internal_err)?;
    let rows = stmt
        .query_map(params![q, like], |r| {
            Ok(FirmListItem {
                id: r.get(0)?,
                tanitici_ad: r.get(1)?,
                unvan_ad: r.get(2)?,
                unvan_soyad: r.get(3)?,
                vkn: r.get(4)?,
                tckn: r.get(5)?,
                mukellefiyet_turu: r.get(6)?,
                defter_turu: r.get(7)?,
                e_defter: r.get::<_, i64>(8)? != 0,
                serbest_meslek: r.get::<_, i64>(9)? != 0,
                aktif: r.get::<_, i64>(10)? != 0,
                version: r.get(11)?,
                updated_at: r.get(12)?,
            })
        })
        .map_err(internal_err)?;

    let mut items = Vec::new();
    for row in rows {
        items.push(row.map_err(internal_err)?);
    }

    Ok(Json(items))
}

fn fetch_firm_detail(conn: &Connection, id: &str) -> Result<Option<FirmDetail>, rusqlite::Error> {
    let firm_opt = conn
        .query_row(
            r#"SELECT id, tanitici_ad, unvan_ad, unvan_soyad, vkn, tckn,
                      sube_adi, mukellefiyet_turu, defter_turu,
                      e_defter, serbest_meslek, aktif, version, created_at, updated_at,
                      firma_bilgileri, faaliyet_bilgileri, sgk_iskur_bilgileri
               FROM firms WHERE id = ?1"#,
            params![id],
            |r| {
                Ok(FirmDetail {
                    id: r.get(0)?,
                    tanitici_ad: r.get(1)?,
                    unvan_ad: r.get(2)?,
                    unvan_soyad: r.get(3)?,
                    vkn: r.get(4)?,
                    tckn: r.get(5)?,
                    sube_adi: r.get(6)?,
                    mukellefiyet_turu: r.get(7)?,
                    defter_turu: r.get(8)?,
                    e_defter: r.get::<_, i64>(9)? != 0,
                    serbest_meslek: r.get::<_, i64>(10)? != 0,
                    aktif: r.get::<_, i64>(11)? != 0,
                    version: r.get(12)?,
                    created_at: r.get(13)?,
                    updated_at: r.get(14)?,
                    firma_bilgileri: parse_json(r.get(15)?),
                    faaliyet_bilgileri: parse_json(r.get(16)?),
                    sgk_iskur_bilgileri: parse_json(r.get(17)?),
                    branches: Vec::new(),
                    bank_accounts: Vec::new(),
                    notes: Vec::new(),
                    subcontractors: Vec::new(),
                    officials: Vec::new(),
                    partners: Vec::new(),
                })
            },
        )
        .optional()?;

    let Some(mut firm) = firm_opt else {
        return Ok(None);
    };

    let mut stmt = conn.prepare(
        "SELECT id, firm_id, kod, ad, unvan, adres FROM branches WHERE firm_id = ?1 ORDER BY kod ASC",
    )?;
    firm.branches = stmt
        .query_map(params![id], |r| {
            Ok(Branch {
                id: r.get(0)?,
                firm_id: r.get(1)?,
                kod: r.get(2)?,
                ad: r.get(3)?,
                unvan: r.get(4)?,
                adres: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT id, firm_id, banka_adi, sube_adi, iban, hesap_no, para_birimi, aciklama FROM bank_accounts WHERE firm_id = ?1 ORDER BY banka_adi ASC",
    )?;
    firm.bank_accounts = stmt
        .query_map(params![id], |r| {
            Ok(BankAccount {
                id: r.get(0)?,
                firm_id: r.get(1)?,
                banka_adi: r.get(2)?,
                sube_adi: r.get(3)?,
                iban: r.get(4)?,
                hesap_no: r.get(5)?,
                para_birimi: r.get(6)?,
                aciklama: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT id, firm_id, baslik, icerik, olusturan, created_at FROM notes WHERE firm_id = ?1 ORDER BY created_at DESC",
    )?;
    firm.notes = stmt
        .query_map(params![id], |r| {
            Ok(Note {
                id: r.get(0)?,
                firm_id: r.get(1)?,
                baslik: r.get(2)?,
                icerik: r.get(3)?,
                olusturan: r.get(4)?,
                created_at: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT id, firm_id, unvan, vkn_tckn, kurum_tipi, sozlesme_tarihi, aciklama FROM subcontractors WHERE firm_id = ?1 ORDER BY unvan ASC",
    )?;
    firm.subcontractors = stmt
        .query_map(params![id], |r| {
            Ok(Subcontractor {
                id: r.get(0)?,
                firm_id: r.get(1)?,
                unvan: r.get(2)?,
                vkn_tckn: r.get(3)?,
                kurum_tipi: r.get(4)?,
                sozlesme_tarihi: r.get(5)?,
                aciklama: r.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT id, firm_id, ad_soyad, tckn, gorev, yetki_sekli, baslangic_tarihi, bitis_tarihi, aciklama FROM officials WHERE firm_id = ?1 ORDER BY ad_soyad ASC",
    )?;
    firm.officials = stmt
        .query_map(params![id], |r| {
            Ok(Official {
                id: r.get(0)?,
                firm_id: r.get(1)?,
                ad_soyad: r.get(2)?,
                tckn: r.get(3)?,
                gorev: r.get(4)?,
                yetki_sekli: r.get(5)?,
                baslangic_tarihi: r.get(6)?,
                bitis_tarihi: r.get(7)?,
                aciklama: r.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT id, firm_id, ortak_tipi, ad_soyad, tckn_vkn, pay_orani, pay_tutari, aciklama FROM partners WHERE firm_id = ?1 ORDER BY ad_soyad ASC",
    )?;
    firm.partners = stmt
        .query_map(params![id], |r| {
            Ok(Partner {
                id: r.get(0)?,
                firm_id: r.get(1)?,
                ortak_tipi: r.get(2)?,
                ad_soyad: r.get(3)?,
                tckn_vkn: r.get(4)?,
                pay_orani: r.get(5)?,
                pay_tutari: r.get(6)?,
                aciklama: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Some(firm))
}

async fn get_firm(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<FirmDetail>, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    match fetch_firm_detail(&conn, &id).map_err(internal_err)? {
        Some(firm) => Ok(Json(firm)),
        None => Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Firma bulunamadı." })),
        )),
    }
}

async fn create_firm(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<UpsertFirmPayload>,
) -> Result<(StatusCode, Json<FirmDetail>), (StatusCode, Json<Value>)> {
    let tanitici = payload.tanitici_ad.trim();
    if tanitici.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Firma tanıtıcı adı zorunludur." })),
        ));
    }

    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let sube = if payload.sube_adi.trim().is_empty() {
        "MERKEZ"
    } else {
        payload.sube_adi.trim()
    };

    conn.execute(
        r#"INSERT INTO firms (
            id, tanitici_ad, unvan_ad, unvan_soyad, vkn, tckn,
            sube_adi, mukellefiyet_turu, defter_turu,
            e_defter, serbest_meslek, aktif, version, created_at, updated_at,
            firma_bilgileri, faaliyet_bilgileri, sgk_iskur_bilgileri
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6,
            ?7, ?8, ?9,
            ?10, ?11, ?12, 1, ?13, ?13,
            ?14, ?15, ?16
        )"#,
        params![
            id,
            tanitici,
            payload.unvan_ad.trim(),
            payload.unvan_soyad.trim(),
            payload.vkn.trim(),
            payload.tckn.trim(),
            sube,
            payload.mukellefiyet_turu.trim(),
            payload.defter_turu.trim(),
            payload.e_defter as i64,
            payload.serbest_meslek as i64,
            payload.aktif as i64,
            now,
            payload.firma_bilgileri.to_string(),
            payload.faaliyet_bilgileri.to_string(),
            payload.sgk_iskur_bilgileri.to_string(),
        ],
    )
    .map_err(internal_err)?;

    conn.execute(
        "INSERT INTO branches (id, firm_id, kod, ad, unvan, adres) VALUES (?1, ?2, '1', ?3, '', '')",
        params![Uuid::new_v4().to_string(), id, sube],
    )
    .map_err(internal_err)?;

    let created = fetch_firm_detail(&conn, &id)
        .map_err(internal_err)?
        .ok_or_else(|| internal_err("failed to fetch created firm"))?;

    let log_path = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .log_path();
    append_log(
        &log_path,
        &format!("Firma eklendi: {} (VKN: {})", created.tanitici_ad, created.vkn),
    );
    emit_event(&state, "create", &created.id);

    Ok((StatusCode::CREATED, Json(created)))
}

#[derive(Debug, Deserialize)]
struct ImportFirmsPayload {
    firms: Vec<UpsertFirmPayload>,
}

#[derive(Debug, Serialize)]
struct ImportFirmsResult {
    inserted: usize,
    skipped: usize,
    safety_backup: String,
    warnings: Vec<String>,
}

async fn import_firms(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<ImportFirmsPayload>,
) -> Result<Json<ImportFirmsResult>, (StatusCode, Json<Value>)> {
    if payload.firms.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "İçe aktarılacak firma satırı bulunamadı." })),
        ));
    }
    if payload.firms.len() > 2000 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Tek seferde en fazla 2000 firma içe aktarılabilir." })),
        ));
    }

    let backup_dir = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .backup_dir_path();
    std::fs::create_dir_all(&backup_dir).map_err(internal_err)?;
    let safety_name = format!(
        "firma-kayit-import-oncesi-{}.db",
        Utc::now().format("%Y%m%d-%H%M%S")
    );
    let safety_path = backup_dir.join(&safety_name);
    let safety_escaped = safety_path.to_string_lossy().replace('\'', "''");

    let mut conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute_batch(&format!("VACUUM INTO '{}';", safety_escaped))
        .map_err(|e| internal_err(format!("İçe aktarım öncesi güvenlik yedeği alınamadı: {}", e)))?;

    let mut existing_vkns = std::collections::HashSet::<String>::new();
    let mut existing_tckns = std::collections::HashSet::<String>::new();
    {
        let mut stmt = conn
            .prepare("SELECT vkn, tckn FROM firms")
            .map_err(internal_err)?;
        let rows = stmt
            .query_map([], |row| {
                let vkn: String = row.get(0)?;
                let tckn: String = row.get(1)?;
                Ok((vkn, tckn))
            })
            .map_err(internal_err)?;
        for r in rows {
            if let Ok((vkn, tckn)) = r {
                let v = vkn.trim().to_string();
                let t = tckn.trim().to_string();
                if !v.is_empty() {
                    existing_vkns.insert(v);
                }
                if !t.is_empty() {
                    existing_tckns.insert(t);
                }
            }
        }
    }

    let tx = conn.transaction().map_err(internal_err)?;
    let now = Utc::now().to_rfc3339();
    let mut inserted = 0usize;
    let mut skipped = 0usize;
    let mut warnings: Vec<String> = Vec::new();

    for (idx, item) in payload.firms.into_iter().enumerate() {
        let row_no = idx + 1;
        let tanitici = item.tanitici_ad.trim().to_string();
        if tanitici.is_empty() {
            skipped += 1;
            warnings.push(format!("Satır {}: Firma tanıtıcı adı boş, atlandı.", row_no));
            continue;
        }

        let vkn = item.vkn.trim().to_string();
        let tckn = item.tckn.trim().to_string();

        if !vkn.is_empty() && existing_vkns.contains(&vkn) {
            skipped += 1;
            warnings.push(format!(
                "Satır {} ({}): VKN {} zaten kayıtlı, atlandı.",
                row_no, tanitici, vkn
            ));
            continue;
        }
        if !tckn.is_empty() && existing_tckns.contains(&tckn) {
            skipped += 1;
            warnings.push(format!(
                "Satır {} ({}): TCKN {} zaten kayıtlı, atlandı.",
                row_no, tanitici, tckn
            ));
            continue;
        }

        let id = Uuid::new_v4().to_string();
        let sube = if item.sube_adi.trim().is_empty() {
            "MERKEZ".to_string()
        } else {
            item.sube_adi.trim().to_string()
        };
        let mukellefiyet = if item.mukellefiyet_turu.trim().is_empty() {
            "Anonim Şirket".to_string()
        } else {
            item.mukellefiyet_turu.trim().to_string()
        };
        let defter = if item.defter_turu.trim().is_empty() {
            "Genel Muhasebe".to_string()
        } else {
            item.defter_turu.trim().to_string()
        };

        tx.execute(
            r#"INSERT INTO firms (
                id, tanitici_ad, unvan_ad, unvan_soyad, vkn, tckn,
                sube_adi, mukellefiyet_turu, defter_turu,
                e_defter, serbest_meslek, aktif, version, created_at, updated_at,
                firma_bilgileri, faaliyet_bilgileri, sgk_iskur_bilgileri
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6,
                ?7, ?8, ?9,
                ?10, ?11, ?12, 1, ?13, ?13,
                ?14, ?15, ?16
            )"#,
            params![
                id,
                tanitici,
                item.unvan_ad.trim(),
                item.unvan_soyad.trim(),
                vkn,
                tckn,
                sube,
                mukellefiyet,
                defter,
                item.e_defter as i64,
                item.serbest_meslek as i64,
                item.aktif as i64,
                now,
                item.firma_bilgileri.to_string(),
                item.faaliyet_bilgileri.to_string(),
                item.sgk_iskur_bilgileri.to_string(),
            ],
        )
        .map_err(internal_err)?;

        tx.execute(
            "INSERT INTO branches (id, firm_id, kod, ad, unvan, adres) VALUES (?1, ?2, '1', ?3, '', '')",
            params![Uuid::new_v4().to_string(), id, sube],
        )
        .map_err(internal_err)?;

        if !vkn.is_empty() {
            existing_vkns.insert(vkn);
        }
        if !tckn.is_empty() {
            existing_tckns.insert(tckn);
        }
        inserted += 1;
    }

    tx.commit().map_err(internal_err)?;
    drop(conn);

    let log_path = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .log_path();
    append_log(
        &log_path,
        &format!(
            "Excel/CSV içe aktarım: {} eklendi, {} atlandı (yedek: {})",
            inserted, skipped, safety_name
        ),
    );
    if inserted > 0 {
        emit_event(&state, "import", "bulk");
    }

    Ok(Json(ImportFirmsResult {
        inserted,
        skipped,
        safety_backup: safety_name,
        warnings,
    }))
}


async fn update_firm(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(payload): Json<UpsertFirmPayload>,
) -> Result<Json<FirmDetail>, (StatusCode, Json<Value>)> {
    let tanitici = payload.tanitici_ad.trim();
    if tanitici.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Firma tanıtıcı adı zorunludur." })),
        ));
    }

    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;

    let current_version: Option<i64> = conn
        .query_row("SELECT version FROM firms WHERE id = ?1", params![id], |r| r.get(0))
        .optional()
        .map_err(internal_err)?;

    let Some(curr_ver) = current_version else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Firma bulunamadı." })),
        ));
    };

    if let Some(expected_ver) = payload.version {
        if expected_ver != curr_ver {
            return Err((
                StatusCode::CONFLICT,
                Json(json!({
                    "error": "Bu kayıt başka bir kullanıcı tarafından güncellenmiş. Lütfen yenileyip tekrar deneyin.",
                    "current_version": curr_ver
                })),
            ));
        }
    }

    let now = Utc::now().to_rfc3339();
    let updated_rows = conn
        .execute(
            r#"UPDATE firms SET
                tanitici_ad = ?1,
                unvan_ad = ?2,
                unvan_soyad = ?3,
                vkn = ?4,
                tckn = ?5,
                sube_adi = ?6,
                mukellefiyet_turu = ?7,
                defter_turu = ?8,
                e_defter = ?9,
                serbest_meslek = ?10,
                aktif = ?11,
                version = version + 1,
                updated_at = ?12,
                firma_bilgileri = ?13,
                faaliyet_bilgileri = ?14,
                sgk_iskur_bilgileri = ?15
               WHERE id = ?16 AND version = ?17"#,
            params![
                tanitici,
                payload.unvan_ad.trim(),
                payload.unvan_soyad.trim(),
                payload.vkn.trim(),
                payload.tckn.trim(),
                payload.sube_adi.trim(),
                payload.mukellefiyet_turu.trim(),
                payload.defter_turu.trim(),
                payload.e_defter as i64,
                payload.serbest_meslek as i64,
                payload.aktif as i64,
                now,
                payload.firma_bilgileri.to_string(),
                payload.faaliyet_bilgileri.to_string(),
                payload.sgk_iskur_bilgileri.to_string(),
                id,
                curr_ver,
            ],
        )
        .map_err(internal_err)?;

    if updated_rows == 0 {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({ "error": "Kayıt çakışması oluştu. Lütfen yenileyin." })),
        ));
    }

    let updated = fetch_firm_detail(&conn, &id)
        .map_err(internal_err)?
        .ok_or_else(|| internal_err("failed to fetch updated firm"))?;

    let log_path = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .log_path();
    append_log(
        &log_path,
        &format!("Firma güncellendi: {} (v{})", updated.tanitici_ad, updated.version),
    );
    emit_event(&state, "update", &updated.id);

    Ok(Json(updated))
}

async fn delete_firm(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let firm_name: Option<String> = conn
        .query_row(
            "SELECT tanitici_ad FROM firms WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .optional()
        .map_err(internal_err)?;

    let affected = conn
        .execute("DELETE FROM firms WHERE id = ?1", params![id])
        .map_err(internal_err)?;
    if affected == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Firma bulunamadı." })),
        ));
    }

    let log_path = state
        .config
        .lock()
        .map_err(|_| internal_err("config lock error"))?
        .log_path();
    append_log(
        &log_path,
        &format!(
            "Firma silindi: {} (id={})",
            firm_name.unwrap_or_else(|| "Bilinmeyen".to_string()),
            id
        ),
    );
    emit_event(&state, "delete", &id);
    Ok(StatusCode::NO_CONTENT)
}

async fn add_branch(
    State(state): State<Arc<AppState>>,
    Path(firm_id): Path<String>,
    Json(payload): Json<CreateBranchPayload>,
) -> Result<(StatusCode, Json<Branch>), (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO branches (id, firm_id, kod, ad, unvan, adres) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            id,
            firm_id,
            payload.kod.trim(),
            payload.ad.trim(),
            payload.unvan.trim(),
            payload.adres.trim()
        ],
    )
    .map_err(internal_err)?;

    Ok((
        StatusCode::CREATED,
        Json(Branch {
            id,
            firm_id,
            kod: payload.kod.trim().to_string(),
            ad: payload.ad.trim().to_string(),
            unvan: payload.unvan.trim().to_string(),
            adres: payload.adres.trim().to_string(),
        }),
    ))
}

async fn delete_branch(
    State(state): State<Arc<AppState>>,
    Path((firm_id, branch_id)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute(
        "DELETE FROM branches WHERE id = ?1 AND firm_id = ?2",
        params![branch_id, firm_id],
    )
    .map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn add_bank_account(
    State(state): State<Arc<AppState>>,
    Path(firm_id): Path<String>,
    Json(payload): Json<CreateBankAccountPayload>,
) -> Result<(StatusCode, Json<BankAccount>), (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO bank_accounts (id, firm_id, banka_adi, sube_adi, iban, hesap_no, para_birimi, aciklama) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            id,
            firm_id,
            payload.banka_adi.trim(),
            payload.sube_adi.trim(),
            payload.iban.trim(),
            payload.hesap_no.trim(),
            payload.para_birimi.trim(),
            payload.aciklama.trim(),
        ],
    )
    .map_err(internal_err)?;

    Ok((
        StatusCode::CREATED,
        Json(BankAccount {
            id,
            firm_id,
            banka_adi: payload.banka_adi.trim().to_string(),
            sube_adi: payload.sube_adi.trim().to_string(),
            iban: payload.iban.trim().to_string(),
            hesap_no: payload.hesap_no.trim().to_string(),
            para_birimi: payload.para_birimi.trim().to_string(),
            aciklama: payload.aciklama.trim().to_string(),
        }),
    ))
}

async fn delete_bank_account(
    State(state): State<Arc<AppState>>,
    Path((firm_id, bank_id)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute(
        "DELETE FROM bank_accounts WHERE id = ?1 AND firm_id = ?2",
        params![bank_id, firm_id],
    )
    .map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn add_note(
    State(state): State<Arc<AppState>>,
    Path(firm_id): Path<String>,
    Json(payload): Json<CreateNotePayload>,
) -> Result<(StatusCode, Json<Note>), (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO notes (id, firm_id, baslik, icerik, olusturan, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            id,
            firm_id,
            payload.baslik.trim(),
            payload.icerik.trim(),
            payload.olusturan.trim(),
            now,
        ],
    )
    .map_err(internal_err)?;

    Ok((
        StatusCode::CREATED,
        Json(Note {
            id,
            firm_id,
            baslik: payload.baslik.trim().to_string(),
            icerik: payload.icerik.trim().to_string(),
            olusturan: payload.olusturan.trim().to_string(),
            created_at: now,
        }),
    ))
}

async fn delete_note(
    State(state): State<Arc<AppState>>,
    Path((firm_id, note_id)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute(
        "DELETE FROM notes WHERE id = ?1 AND firm_id = ?2",
        params![note_id, firm_id],
    )
    .map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn add_subcontractor(
    State(state): State<Arc<AppState>>,
    Path(firm_id): Path<String>,
    Json(payload): Json<CreateSubcontractorPayload>,
) -> Result<(StatusCode, Json<Subcontractor>), (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO subcontractors (id, firm_id, unvan, vkn_tckn, kurum_tipi, sozlesme_tarihi, aciklama) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            id,
            firm_id,
            payload.unvan.trim(),
            payload.vkn_tckn.trim(),
            payload.kurum_tipi.trim(),
            payload.sozlesme_tarihi.trim(),
            payload.aciklama.trim(),
        ],
    )
    .map_err(internal_err)?;

    Ok((
        StatusCode::CREATED,
        Json(Subcontractor {
            id,
            firm_id,
            unvan: payload.unvan.trim().to_string(),
            vkn_tckn: payload.vkn_tckn.trim().to_string(),
            kurum_tipi: payload.kurum_tipi.trim().to_string(),
            sozlesme_tarihi: payload.sozlesme_tarihi.trim().to_string(),
            aciklama: payload.aciklama.trim().to_string(),
        }),
    ))
}

async fn delete_subcontractor(
    State(state): State<Arc<AppState>>,
    Path((firm_id, sub_id)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute(
        "DELETE FROM subcontractors WHERE id = ?1 AND firm_id = ?2",
        params![sub_id, firm_id],
    )
    .map_err(internal_err)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn add_official(
    State(state): State<Arc<AppState>>,
    Path(firm_id): Path<String>,
    Json(payload): Json<CreateOfficialPayload>,
) -> Result<(StatusCode, Json<Official>), (StatusCode, Json<Value>)> {
    let ad = payload.ad_soyad.trim();
    if ad.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Yetkili adı soyadı zorunludur." })),
        ));
    }
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let id = Uuid::new_v4().to_string();
    let yetki_sekli = if payload.yetki_sekli.trim().is_empty() {
        "Münferiden"
    } else {
        payload.yetki_sekli.trim()
    };
    conn.execute(
        "INSERT INTO officials (id, firm_id, ad_soyad, tckn, gorev, yetki_sekli, baslangic_tarihi, bitis_tarihi, aciklama)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            id,
            firm_id,
            ad,
            payload.tckn.trim(),
            payload.gorev.trim(),
            yetki_sekli,
            payload.baslangic_tarihi.trim(),
            payload.bitis_tarihi.trim(),
            payload.aciklama.trim(),
        ],
    )
    .map_err(internal_err)?;
    drop(conn);
    log_event(&state, &format!("Yetkili eklendi: {} (firma={})", ad, firm_id));
    emit_event(&state, "official_add", &firm_id);

    Ok((
        StatusCode::CREATED,
        Json(Official {
            id,
            firm_id,
            ad_soyad: ad.to_string(),
            tckn: payload.tckn.trim().to_string(),
            gorev: payload.gorev.trim().to_string(),
            yetki_sekli: yetki_sekli.to_string(),
            baslangic_tarihi: payload.baslangic_tarihi.trim().to_string(),
            bitis_tarihi: payload.bitis_tarihi.trim().to_string(),
            aciklama: payload.aciklama.trim().to_string(),
        }),
    ))
}

async fn delete_official(
    State(state): State<Arc<AppState>>,
    Path((firm_id, official_id)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute(
        "DELETE FROM officials WHERE id = ?1 AND firm_id = ?2",
        params![official_id, firm_id],
    )
    .map_err(internal_err)?;
    drop(conn);
    log_event(&state, &format!("Yetkili silindi: {} (firma={})", official_id, firm_id));
    emit_event(&state, "official_delete", &firm_id);
    Ok(StatusCode::NO_CONTENT)
}

async fn add_partner(
    State(state): State<Arc<AppState>>,
    Path(firm_id): Path<String>,
    Json(payload): Json<CreatePartnerPayload>,
) -> Result<(StatusCode, Json<Partner>), (StatusCode, Json<Value>)> {
    let ad = payload.ad_soyad.trim();
    if ad.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Ortak adı / ünvanı zorunludur." })),
        ));
    }
    let ortak_tipi = if payload.ortak_tipi.trim() == "Şirket" {
        "Şirket"
    } else {
        "Şahıs"
    };
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO partners (id, firm_id, ortak_tipi, ad_soyad, tckn_vkn, pay_orani, pay_tutari, aciklama)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            id,
            firm_id,
            ortak_tipi,
            ad,
            payload.tckn_vkn.trim(),
            payload.pay_orani.trim(),
            payload.pay_tutari.trim(),
            payload.aciklama.trim(),
        ],
    )
    .map_err(internal_err)?;
    drop(conn);
    log_event(&state, &format!("Ortak eklendi: {} ({}, firma={})", ad, ortak_tipi, firm_id));
    emit_event(&state, "partner_add", &firm_id);

    Ok((
        StatusCode::CREATED,
        Json(Partner {
            id,
            firm_id,
            ortak_tipi: ortak_tipi.to_string(),
            ad_soyad: ad.to_string(),
            tckn_vkn: payload.tckn_vkn.trim().to_string(),
            pay_orani: payload.pay_orani.trim().to_string(),
            pay_tutari: payload.pay_tutari.trim().to_string(),
            aciklama: payload.aciklama.trim().to_string(),
        }),
    ))
}

async fn delete_partner(
    State(state): State<Arc<AppState>>,
    Path((firm_id, partner_id)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute(
        "DELETE FROM partners WHERE id = ?1 AND firm_id = ?2",
        params![partner_id, firm_id],
    )
    .map_err(internal_err)?;
    drop(conn);
    log_event(&state, &format!("Ortak silindi: {} (firma={})", partner_id, firm_id));
    emit_event(&state, "partner_delete", &firm_id);
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
struct ExpiringQuery {
    days: Option<i64>,
}

async fn list_expiring_officials(
    State(state): State<Arc<AppState>>,
    Query(q): Query<ExpiringQuery>,
) -> Result<Json<Vec<ExpiringOfficial>>, (StatusCode, Json<Value>)> {
    let max_days = q.days.unwrap_or(30).max(0);
    let today = Utc::now().date_naive();
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let mut stmt = conn
        .prepare(
            "SELECT o.id, o.firm_id, f.tanitici_ad, o.ad_soyad, o.gorev, o.yetki_sekli, o.bitis_tarihi
             FROM officials o
             JOIN firms f ON f.id = o.firm_id
             WHERE o.bitis_tarihi <> ''",
        )
        .map_err(internal_err)?;

    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
                r.get::<_, String>(6)?,
            ))
        })
        .map_err(internal_err)?;

    let mut items = Vec::new();
    for row in rows {
        let (id, firm_id, firm_name, ad_soyad, gorev, yetki_sekli, bitis_tarihi) =
            row.map_err(internal_err)?;
        let Ok(end_date) = chrono::NaiveDate::parse_from_str(bitis_tarihi.trim(), "%Y-%m-%d") else {
            continue;
        };
        let kalan_gun = (end_date - today).num_days();
        if kalan_gun <= max_days {
            items.push(ExpiringOfficial {
                id,
                firm_id,
                firm_name,
                ad_soyad,
                gorev,
                yetki_sekli,
                bitis_tarihi,
                kalan_gun,
            });
        }
    }
    items.sort_by_key(|x| x.kalan_gun);
    Ok(Json(items))
}

async fn list_portals(
    State(state): State<Arc<AppState>>,
    Path(firm_id): Path<String>,
) -> Result<Json<Vec<PortalCredential>>, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let mut stmt = conn
        .prepare(
            "SELECT id, firm_id, portal_key, kullanici_adi, isyeri_kodu, sistem_sifresi, isyeri_sifresi, ek_not, updated_at
             FROM portal_credentials WHERE firm_id = ?1 ORDER BY portal_key ASC",
        )
        .map_err(internal_err)?;
    let rows = stmt
        .query_map(params![firm_id], |r| {
            Ok(PortalCredential {
                id: r.get(0)?,
                firm_id: r.get(1)?,
                portal_key: r.get(2)?,
                kullanici_adi: r.get(3)?,
                isyeri_kodu: r.get(4)?,
                sistem_sifresi: r.get(5)?,
                isyeri_sifresi: r.get(6)?,
                ek_not: r.get(7)?,
                updated_at: r.get(8)?,
            })
        })
        .map_err(internal_err)?;
    let mut items = rows.collect::<Result<Vec<_>, _>>().map_err(internal_err)?;
    drop(stmt);
    drop(conn);
    for item in &mut items {
        item.sistem_sifresi = state
            .crypto
            .decrypt(&item.sistem_sifresi)
            .map_err(internal_err)?;
        item.isyeri_sifresi = state
            .crypto
            .decrypt(&item.isyeri_sifresi)
            .map_err(internal_err)?;
    }
    Ok(Json(items))
}

async fn upsert_portal(
    State(state): State<Arc<AppState>>,
    Path((firm_id, portal_key)): Path<(String, String)>,
    Json(payload): Json<UpsertPortalCredentialPayload>,
) -> Result<Json<PortalCredential>, (StatusCode, Json<Value>)> {
    let now = Utc::now().to_rfc3339();
    let new_id = Uuid::new_v4().to_string();
    let enc_sistem = state
        .crypto
        .encrypt(&payload.sistem_sifresi)
        .map_err(internal_err)?;
    let enc_isyeri = state
        .crypto
        .encrypt(&payload.isyeri_sifresi)
        .map_err(internal_err)?;
    let firm_name: Option<String>;
    {
        let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
        firm_name = conn
            .query_row(
                "SELECT tanitici_ad FROM firms WHERE id = ?1",
                params![firm_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(internal_err)?;
        if firm_name.is_none() {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({ "error": "Firma bulunamadı." })),
            ));
        }
        conn.execute(
            r#"INSERT INTO portal_credentials (
                   id, firm_id, portal_key, kullanici_adi, isyeri_kodu,
                   sistem_sifresi, isyeri_sifresi, ek_not, updated_at
               ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
               ON CONFLICT(firm_id, portal_key) DO UPDATE SET
                   kullanici_adi = excluded.kullanici_adi,
                   isyeri_kodu = excluded.isyeri_kodu,
                   sistem_sifresi = excluded.sistem_sifresi,
                   isyeri_sifresi = excluded.isyeri_sifresi,
                   ek_not = excluded.ek_not,
                   updated_at = excluded.updated_at"#,
            params![
                new_id,
                firm_id,
                portal_key.trim(),
                payload.kullanici_adi.trim(),
                payload.isyeri_kodu.trim(),
                enc_sistem,
                enc_isyeri,
                payload.ek_not.trim(),
                now,
            ],
        )
        .map_err(internal_err)?;
    }

    log_event(
        &state,
        &format!(
            "Portal bilgisi güncellendi: {} ({})",
            firm_name.unwrap_or_else(|| firm_id.clone()),
            portal_key
        ),
    );
    emit_event(&state, "portal_update", &firm_id);

    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let mut saved = conn
        .query_row(
            "SELECT id, firm_id, portal_key, kullanici_adi, isyeri_kodu, sistem_sifresi, isyeri_sifresi, ek_not, updated_at
             FROM portal_credentials WHERE firm_id = ?1 AND portal_key = ?2",
            params![firm_id, portal_key.trim()],
            |r| {
                Ok(PortalCredential {
                    id: r.get(0)?,
                    firm_id: r.get(1)?,
                    portal_key: r.get(2)?,
                    kullanici_adi: r.get(3)?,
                    isyeri_kodu: r.get(4)?,
                    sistem_sifresi: r.get(5)?,
                    isyeri_sifresi: r.get(6)?,
                    ek_not: r.get(7)?,
                    updated_at: r.get(8)?,
                })
            },
        )
        .map_err(internal_err)?;
    drop(conn);
    saved.sistem_sifresi = state
        .crypto
        .decrypt(&saved.sistem_sifresi)
        .map_err(internal_err)?;
    saved.isyeri_sifresi = state
        .crypto
        .decrypt(&saved.isyeri_sifresi)
        .map_err(internal_err)?;

    Ok(Json(saved))
}

async fn delete_portal(
    State(state): State<Arc<AppState>>,
    Path((firm_id, portal_key)): Path<(String, String)>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    conn.execute(
        "DELETE FROM portal_credentials WHERE firm_id = ?1 AND portal_key = ?2",
        params![firm_id, portal_key],
    )
    .map_err(internal_err)?;
    drop(conn);
    log_event(&state, &format!("Portal bilgisi silindi: {} ({})", firm_id, portal_key));
    emit_event(&state, "portal_delete", &firm_id);
    Ok(StatusCode::NO_CONTENT)
}

async fn backup_db(State(state): State<Arc<AppState>>) -> Result<impl IntoResponse, (StatusCode, Json<Value>)> {
    let tmp_path = std::env::temp_dir().join(format!("firma-kayit-backup-{}.db", Uuid::new_v4()));
    let tmp_str = tmp_path.to_string_lossy().replace('\'', "''");
    {
        let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
        conn.execute_batch(&format!("VACUUM INTO '{}';", tmp_str))
            .map_err(internal_err)?;
    }

    let bytes = std::fs::read(&tmp_path).map_err(internal_err)?;
    let _ = std::fs::remove_file(&tmp_path);

    let filename = format!("firma-kayit-yedek-{}.db", Utc::now().format("%Y%m%d-%H%M"));
    Ok((
        [
            (header::CONTENT_TYPE, "application/octet-stream".to_string()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{}\"", filename),
            ),
        ],
        bytes,
    ))
}

fn migrate_encrypt_portal_credentials(
    conn: &Connection,
    crypto: &crypto::Crypto,
) -> Result<usize, String> {
    let rows: Vec<(String, String, String)> = {
        let mut stmt = conn
            .prepare("SELECT id, sistem_sifresi, isyeri_sifresi FROM portal_credentials")
            .map_err(|e| e.to_string())?;
        let mapped = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map_err(|e| e.to_string())?;
        mapped
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    let mut migrated = 0usize;
    for (id, sistem, isyeri) in rows {
        let need_sistem = !sistem.is_empty() && !crypto::Crypto::is_encrypted(&sistem);
        let need_isyeri = !isyeri.is_empty() && !crypto::Crypto::is_encrypted(&isyeri);
        if !need_sistem && !need_isyeri {
            continue;
        }
        let new_sistem = if need_sistem {
            crypto.encrypt(&sistem)?
        } else {
            sistem
        };
        let new_isyeri = if need_isyeri {
            crypto.encrypt(&isyeri)?
        } else {
            isyeri
        };
        conn.execute(
            "UPDATE portal_credentials SET sistem_sifresi = ?1, isyeri_sifresi = ?2 WHERE id = ?3",
            params![new_sistem, new_isyeri, id],
        )
        .map_err(|e| e.to_string())?;
        migrated += 1;
    }
    Ok(migrated)
}

fn run_http_server(shutdown_rx: Option<oneshot::Receiver<()>>) -> Result<(), String> {
    let config_path = default_config_path();
    let cfg = load_or_create_config(&config_path);
    cfg.ensure_dirs().map_err(|e| format!("Klasör oluşturulamadı: {}", e))?;

    let db_path = cfg.db_path();
    let log_path = cfg.log_path();
    let bind = cfg.bind.clone();

    let (crypto_mgr, key_created) =
        crypto::Crypto::load_or_create(std::path::Path::new(&cfg.data_dir))?;
    if key_created {
        append_log(
            &log_path,
            "Yeni AES-256-GCM şifreleme anahtarı oluşturuldu (secret.key). Güvenli bir yerde ayrıca yedekleyin!",
        );
    }

    let conn = Connection::open(&db_path).map_err(|e| format!("SQLite açılamadı: {}", e))?;
    db::init_db(&conn).map_err(|e| format!("Şema oluşturulamadı: {}", e))?;
    let integrity = db::quick_check(&conn);
    if integrity == "ok" {
        append_log(&log_path, "DB bütünlük kontrolü (quick_check): OK");
    } else {
        append_log(&log_path, &format!("UYARI - DB bütünlük kontrolü: {}", integrity));
    }

    match migrate_encrypt_portal_credentials(&conn, &crypto_mgr) {
        Ok(n) if n > 0 => append_log(
            &log_path,
            &format!("{} portal kaydı AES-256-GCM ile şifrelendi.", n),
        ),
        Ok(_) => {}
        Err(e) => append_log(&log_path, &format!("UYARI - portal şifreleme göçü: {}", e)),
    }

    let (events_tx, _) = broadcast::channel::<String>(128);
    let state = Arc::new(AppState {
        conn: Mutex::new(conn),
        db_path: db_path.clone(),
        config_path,
        config: Mutex::new(cfg),
        crypto: crypto_mgr,
        events_tx,
        active_clients: Mutex::new(HashMap::new()),
    });

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/", get(admin_page))
        .route("/admin", get(admin_page))
        .route("/api/events", get(events_sse))
        .route("/api/clients", get(get_clients_api))
        .route("/api/shutdown", post(shutdown_api))
        .route("/api/update/check", get(update_check_api))
        .route("/api/update/apply", post(update_apply_api))
        .route("/api/config", get(get_config_api).put(update_config_api))
        .route("/api/logs", get(get_logs_api))
        .route("/api/health", get(health))
        .route("/api/stats", get(get_stats))
        .route("/api/backup", get(backup_db))
        .route("/api/backup/save", post(save_backup_to_disk))
        .route("/api/backups", get(list_backups))
        .route("/api/backup/restore", post(restore_backup))
        .route("/api/firms", get(list_firms).post(create_firm))
        .route("/api/firms/import", post(import_firms))
        .route("/api/firms/:id", get(get_firm).put(update_firm).delete(delete_firm))
        .route("/api/firms/:id/branches", post(add_branch))
        .route("/api/firms/:id/branches/:branch_id", delete(delete_branch))
        .route("/api/firms/:id/bank-accounts", post(add_bank_account))
        .route("/api/firms/:id/bank-accounts/:bank_id", delete(delete_bank_account))
        .route("/api/firms/:id/notes", post(add_note))
        .route("/api/firms/:id/notes/:note_id", delete(delete_note))
        .route("/api/firms/:id/subcontractors", post(add_subcontractor))
        .route("/api/firms/:id/subcontractors/:sub_id", delete(delete_subcontractor))
        .route("/api/firms/:id/officials", post(add_official))
        .route("/api/firms/:id/officials/:official_id", delete(delete_official))
        .route("/api/firms/:id/partners", post(add_partner))
        .route("/api/firms/:id/partners/:partner_id", delete(delete_partner))
        .route("/api/officials/expiring", get(list_expiring_officials))
        .route("/api/firms/:id/portals", get(list_portals))
        .route("/api/firms/:id/portals/:portal_key", put(upsert_portal).delete(delete_portal))
        .layer(cors)
        .with_state(state.clone());

    let addr: SocketAddr = bind
        .parse()
        .map_err(|e| format!("Geçersiz bind adresi '{}': {}", bind, e))?;

    let discovery_state = state.clone();
    let http_port = addr.port();
    let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
    rt.block_on(async move {
        tokio::spawn(async move {
            let bind_udp = format!("0.0.0.0:{}", DISCOVERY_PORT);
            let Ok(sock) = tokio::net::UdpSocket::bind(&bind_udp).await else {
                return;
            };
            let mut buf = [0u8; 256];
            while let Ok((len, peer)) = sock.recv_from(&mut buf).await {
                let msg = std::str::from_utf8(&buf[..len]).unwrap_or("").trim();
                if msg == "FIRMA_DISCOVER" {
                    let total_firms: i64 = discovery_state
                        .conn
                        .lock()
                        .ok()
                        .and_then(|c| c.query_row("SELECT COUNT(*) FROM firms", [], |r| r.get(0)).ok())
                        .unwrap_or(0);
                    let reply = json!({
                        "service": "firma-server",
                        "version": env!("CARGO_PKG_VERSION"),
                        "port": http_port,
                        "total_firms": total_firms,
                    })
                    .to_string();
                    let _ = sock.send_to(reply.as_bytes(), peer).await;
                }
            }
        });

        let backup_state = state.clone();
        tokio::spawn(async move {
            loop {
                if let Ok(cfg) = backup_state.config.lock().map(|c| c.clone()) {
                    let backup_dir = cfg.backup_dir_path();
                    if std::fs::create_dir_all(&backup_dir).is_ok() {
                        let filename = format!("firma-kayit-oto-{}.db", Utc::now().format("%Y%m%d"));
                        let target = backup_dir.join(&filename);
                        if !target.exists() {
                            let escaped = target.to_string_lossy().replace('\'', "''");
                            let res = backup_state
                                .conn
                                .lock()
                                .map_err(|_| "db lock error".to_string())
                                .and_then(|c| {
                                    c.execute_batch(&format!("VACUUM INTO '{}';", escaped))
                                        .map_err(|e| e.to_string())
                                });
                            match res {
                                Ok(_) => {
                                    append_log(
                                        &cfg.log_path(),
                                        &format!("Otomatik günlük yedek alındı: {}", target.display()),
                                    );
                                    // Rotate: keep latest 30 auto-backup files
                                    if let Ok(entries) = std::fs::read_dir(&backup_dir) {
                                        let mut autos: Vec<(String, PathBuf)> = entries
                                            .flatten()
                                            .filter_map(|e| {
                                                let name = e.file_name().to_string_lossy().to_string();
                                                if name.starts_with("firma-kayit-oto-") && name.ends_with(".db") {
                                                    Some((name, e.path()))
                                                } else {
                                                    None
                                                }
                                            })
                                            .collect();
                                        autos.sort_by(|a, b| a.0.cmp(&b.0));
                                        while autos.len() > 30 {
                                            let (_, old_path) = autos.remove(0);
                                            let _ = std::fs::remove_file(old_path);
                                        }
                                    }
                                }
                                Err(e) => append_log(
                                    &cfg.log_path(),
                                    &format!("Otomatik günlük yedek alınamadı: {}", e),
                                ),
                            }
                        }
                    }
                }
                tokio::time::sleep(Duration::from_secs(6 * 3600)).await;
            }
        });

        let listener = tokio::net::TcpListener::bind(addr)
            .await
            .map_err(|e| format!("Port açılamadı ({}): {}", addr, e))?;
        append_log(
            &log_path,
            &format!(
                "firma-server v{} başlatıldı: http://{} (UDP discovery: {}, DB: {})",
                env!("CARGO_PKG_VERSION"),
                addr,
                DISCOVERY_PORT,
                db_path.display()
            ),
        );

        let server = axum::serve(
            listener,
            app.into_make_service_with_connect_info::<SocketAddr>(),
        );
        if let Some(rx) = shutdown_rx {
            tokio::select! {
                res = server => {
                    res.map_err(|e| e.to_string())?;
                }
                _ = rx => {
                    append_log(&log_path, "Kapatma sinyali alındı, bağlantılar sonlandırılıyor...");
                }
            }
        } else {
            server.await.map_err(|e| e.to_string())?;
        }
        append_log(&log_path, "firma-server durduruldu.");
        Ok::<(), String>(())
    })
}

#[cfg(windows)]
mod win_svc {
    use super::*;
    use std::ffi::OsString;
    use std::process::Command;
    use std::sync::Mutex as StdMutex;
    use std::time::Duration;
    use windows_service::{
        define_windows_service,
        service::{
            ServiceControl, ServiceControlAccept, ServiceExitCode, ServiceState, ServiceStatus,
            ServiceType,
        },
        service_control_handler::{self, ServiceControlHandlerResult},
        service_dispatcher,
    };

    static SHUTDOWN_TX: StdMutex<Option<oneshot::Sender<()>>> = StdMutex::new(None);

    define_windows_service!(ffi_service_main, service_main);

    fn service_main(_args: Vec<OsString>) {
        let (tx, rx) = oneshot::channel::<()>();
        if let Ok(mut guard) = SHUTDOWN_TX.lock() {
            *guard = Some(tx);
        }

        let event_handler = move |control_event| -> ServiceControlHandlerResult {
            match control_event {
                ServiceControl::Stop | ServiceControl::Shutdown => {
                    if let Ok(mut guard) = SHUTDOWN_TX.lock() {
                        if let Some(sender) = guard.take() {
                            let _ = sender.send(());
                        }
                    }
                    ServiceControlHandlerResult::NoError
                }
                ServiceControl::Interrogate => ServiceControlHandlerResult::NoError,
                _ => ServiceControlHandlerResult::NotImplemented,
            }
        };

        let status_handle = match service_control_handler::register(SERVICE_NAME, event_handler) {
            Ok(h) => h,
            Err(_) => return,
        };

        let _ = status_handle.set_service_status(ServiceStatus {
            service_type: ServiceType::OWN_PROCESS,
            current_state: ServiceState::Running,
            controls_accepted: ServiceControlAccept::STOP | ServiceControlAccept::SHUTDOWN,
            exit_code: ServiceExitCode::Win32(0),
            checkpoint: 0,
            wait_hint: Duration::default(),
            process_id: None,
        });

        let exit_code = match run_http_server(Some(rx)) {
            Ok(_) => 0,
            Err(e) => {
                let log_path = load_or_create_config(&default_config_path()).log_path();
                append_log(&log_path, &format!("SERVİS HATASI: {}", e));
                1
            }
        };

        let _ = status_handle.set_service_status(ServiceStatus {
            service_type: ServiceType::OWN_PROCESS,
            current_state: ServiceState::Stopped,
            controls_accepted: ServiceControlAccept::empty(),
            exit_code: ServiceExitCode::Win32(exit_code),
            checkpoint: 0,
            wait_hint: Duration::default(),
            process_id: None,
        });
    }

    pub fn run_dispatcher() -> Result<(), String> {
        service_dispatcher::start(SERVICE_NAME, ffi_service_main)
            .map_err(|e| format!("Windows servisi başlatılamadı: {}", e))
    }

    pub fn install_service(data_dir: Option<String>, port: Option<String>) -> Result<(), String> {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let config_path = default_config_path();
        let bind = match port {
            Some(p) => format!("0.0.0.0:{}", p.trim()),
            None => "0.0.0.0:8787".to_string(),
        };
        let dir = match data_dir {
            Some(d) if !d.trim().is_empty() => PathBuf::from(d.trim()),
            _ => config::default_data_dir(),
        };

        let cfg = ServerConfig::from_data_dir(&dir, bind);
        cfg.ensure_dirs().map_err(|e| format!("Veri klasörü oluşturulamadı: {}", e))?;
        save_config(&config_path, &cfg).map_err(|e| format!("config.json yazılamadı: {}", e))?;

        let bin_path = format!("\"{}\" --service", exe.to_string_lossy());
        let create = Command::new("sc.exe")
            .args([
                "create",
                SERVICE_NAME,
                "binPath=",
                &bin_path,
                "start=",
                "auto",
                "DisplayName=",
                "Firma Kayit Sistemi Sunucusu",
            ])
            .status()
            .map_err(|e| e.to_string())?;
        if !create.success() {
            println!("Not: Servis zaten kurulu olabilir, güncelleniyor...");
            let _ = Command::new("sc.exe")
                .args(["config", SERVICE_NAME, "binPath=", &bin_path, "start=", "auto"])
                .status();
        }

        let _ = Command::new("sc.exe")
            .args([
                "description",
                SERVICE_NAME,
                "Ofis ici coklu kullanici Firma Kayit Sistemi arka plan sunucusu",
            ])
            .status();

        // Otomatik kurtarma (çökerse yeniden başlat)
        let _ = Command::new("sc.exe")
            .args(["failure", SERVICE_NAME, "reset=", "86400", "actions=", "restart/5000/restart/10000/restart/30000"])
            .status();

        // Firewall kuralları (TCP HTTP + UDP Discovery)
        let port_num = cfg.bind.split(':').last().unwrap_or("8787");
        let _ = Command::new("netsh")
            .args([
                "advfirewall",
                "firewall",
                "add",
                "rule",
                "name=FirmaKayitServer",
                "dir=in",
                "action=allow",
                "protocol=TCP",
                &format!("localport={}", port_num),
            ])
            .status();
        let _ = Command::new("netsh")
            .args([
                "advfirewall",
                "firewall",
                "add",
                "rule",
                "name=FirmaKayitServerUDP",
                "dir=in",
                "action=allow",
                "protocol=UDP",
                &format!("localport={}", DISCOVERY_PORT),
            ])
            .status();

        let _ = Command::new("sc.exe").args(["start", SERVICE_NAME]).status();

        println!();
        println!("Kurulum tamamlandı!");
        println!("  Servis Adı   : {}", SERVICE_NAME);
        println!("  Veri Klasörü : {}", cfg.data_dir);
        println!("  Yedek Klasörü: {}", cfg.backup_dir);
        println!("  Yönetim Panel: http://localhost:{}", port_num);
        Ok(())
    }

    pub fn uninstall_service() -> Result<(), String> {
        let _ = Command::new("sc.exe").args(["stop", SERVICE_NAME]).status();
        let status = Command::new("sc.exe")
            .args(["delete", SERVICE_NAME])
            .status()
            .map_err(|e| e.to_string())?;
        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=FirmaKayitServer"])
            .status();
        if status.success() {
            println!("Servis kaldırıldı (veritabanı dosyalarınız korundu).");
        } else {
            println!("Servis kaldırılırken uyarı oluştu (zaten kaldırılmış olabilir).");
        }
        Ok(())
    }

    pub fn service_cmd(action: &str) -> Result<(), String> {
        let status = Command::new("sc.exe")
            .args([action, SERVICE_NAME])
            .status()
            .map_err(|e| e.to_string())?;
        if !status.success() {
            return Err(format!("sc.exe {} komutu başarısız oldu.", action));
        }
        Ok(())
    }
}

fn parse_arg_value(args: &[String], flag: &str) -> Option<String> {
    args.windows(2)
        .find(|w| w[0] == flag)
        .map(|w| w[1].clone())
}

fn main() {
    let args: Vec<String> = std::env::args().collect();

    if args.len() > 1 {
        match args[1].as_str() {
            "--service" => {
                #[cfg(windows)]
                {
                    if let Err(e) = win_svc::run_dispatcher() {
                        eprintln!("{}", e);
                        std::process::exit(1);
                    }
                    return;
                }
                #[cfg(not(windows))]
                {
                    if let Err(e) = run_http_server(None) {
                        eprintln!("HATA: {}", e);
                        std::process::exit(1);
                    }
                    return;
                }
            }
            "install" => {
                #[cfg(windows)]
                {
                    let data_dir = parse_arg_value(&args, "--data-dir");
                    let port = parse_arg_value(&args, "--port");
                    if let Err(e) = win_svc::install_service(data_dir, port) {
                        eprintln!("HATA: {}", e);
                        std::process::exit(1);
                    }
                    return;
                }
                #[cfg(not(windows))]
                {
                    eprintln!("'install' komutu Windows servisi içindir.");
                    return;
                }
            }
            "uninstall" => {
                #[cfg(windows)]
                {
                    if let Err(e) = win_svc::uninstall_service() {
                        eprintln!("HATA: {}", e);
                        std::process::exit(1);
                    }
                    return;
                }
                #[cfg(not(windows))]
                {
                    eprintln!("'uninstall' komutu Windows servisi içindir.");
                    return;
                }
            }
            "start" | "stop" | "query" | "status" => {
                #[cfg(windows)]
                {
                    let cmd = if args[1] == "status" { "query" } else { &args[1] };
                    if let Err(e) = win_svc::service_cmd(cmd) {
                        eprintln!("HATA: {}", e);
                        std::process::exit(1);
                    }
                    return;
                }
                #[cfg(not(windows))]
                {
                    eprintln!("Servis kontrol komutları Windows içindir.");
                    return;
                }
            }
            "--help" | "-h" => {
                println!("Firma Kayıt Sunucusu v{}", env!("CARGO_PKG_VERSION"));
                println!("Kullanım:");
                println!("  firma-server                                   Konsol modunda çalıştır");
                println!("  firma-server install --data-dir YOL --port NO  Windows Servisi olarak kur");
                println!("  firma-server uninstall                         Windows Servisini kaldır");
                println!("  firma-server start | stop | status             Servisi yönet");
                return;
            }
            _ => {}
        }
    }

    if let Err(e) = run_http_server(None) {
        let log_path = load_or_create_config(&default_config_path()).log_path();
        append_log(&log_path, &format!("BAŞLATMA HATASI: {}", e));
        eprintln!("HATA: {}", e);
        std::process::exit(1);
    }
}
