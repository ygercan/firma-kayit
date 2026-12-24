mod db;
mod models;

use axum::{
    extract::{Path, Query, State},
    http::{header, StatusCode},
    response::IntoResponse,
    routing::{delete, get, post},
    Json, Router,
};
use chrono::Utc;
use models::*;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    net::SocketAddr,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tower_http::cors::{Any, CorsLayer};
use uuid::Uuid;

struct AppState {
    conn: Mutex<Connection>,
    db_path: PathBuf,
}

#[derive(Debug, Deserialize)]
struct ListQuery {
    q: Option<String>,
    active_only: Option<bool>,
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

async fn health(State(state): State<Arc<AppState>>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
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

async fn get_stats(State(state): State<Arc<AppState>>) -> Result<Json<Stats>, (StatusCode, Json<Value>)> {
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
    Query(params_q): Query<ListQuery>,
) -> Result<Json<Vec<FirmListItem>>, (StatusCode, Json<Value>)> {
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
                      sube_adi, sube_unvani, mukellefiyet_turu, defter_turu,
                      e_defter, serbest_meslek, aktif, version, created_at, updated_at,
                      firma_bilgileri, modul_bilgileri, faaliyet_bilgileri,
                      beyanname_bilgileri, sgk_iskur_bilgileri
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
                    sube_unvani: r.get(7)?,
                    mukellefiyet_turu: r.get(8)?,
                    defter_turu: r.get(9)?,
                    e_defter: r.get::<_, i64>(10)? != 0,
                    serbest_meslek: r.get::<_, i64>(11)? != 0,
                    aktif: r.get::<_, i64>(12)? != 0,
                    version: r.get(13)?,
                    created_at: r.get(14)?,
                    updated_at: r.get(15)?,
                    firma_bilgileri: parse_json(r.get(16)?),
                    modul_bilgileri: parse_json(r.get(17)?),
                    faaliyet_bilgileri: parse_json(r.get(18)?),
                    beyanname_bilgileri: parse_json(r.get(19)?),
                    sgk_iskur_bilgileri: parse_json(r.get(20)?),
                    branches: Vec::new(),
                    bank_accounts: Vec::new(),
                    notes: Vec::new(),
                    subcontractors: Vec::new(),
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
            sube_adi, sube_unvani, mukellefiyet_turu, defter_turu,
            e_defter, serbest_meslek, aktif, version, created_at, updated_at,
            firma_bilgileri, modul_bilgileri, faaliyet_bilgileri,
            beyanname_bilgileri, sgk_iskur_bilgileri
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6,
            ?7, ?8, ?9, ?10,
            ?11, ?12, ?13, 1, ?14, ?14,
            ?15, ?16, ?17, ?18, ?19
        )"#,
        params![
            id,
            tanitici,
            payload.unvan_ad.trim(),
            payload.unvan_soyad.trim(),
            payload.vkn.trim(),
            payload.tckn.trim(),
            sube,
            payload.sube_unvani.trim(),
            payload.mukellefiyet_turu.trim(),
            payload.defter_turu.trim(),
            payload.e_defter as i64,
            payload.serbest_meslek as i64,
            payload.aktif as i64,
            now,
            payload.firma_bilgileri.to_string(),
            payload.modul_bilgileri.to_string(),
            payload.faaliyet_bilgileri.to_string(),
            payload.beyanname_bilgileri.to_string(),
            payload.sgk_iskur_bilgileri.to_string(),
        ],
    )
    .map_err(internal_err)?;

    conn.execute(
        "INSERT INTO branches (id, firm_id, kod, ad, unvan, adres) VALUES (?1, ?2, '1', ?3, ?4, '')",
        params![
            Uuid::new_v4().to_string(),
            id,
            sube,
            payload.sube_unvani.trim()
        ],
    )
    .map_err(internal_err)?;

    let created = fetch_firm_detail(&conn, &id)
        .map_err(internal_err)?
        .ok_or_else(|| internal_err("failed to fetch created firm"))?;

    Ok((StatusCode::CREATED, Json(created)))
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
                sube_unvani = ?7,
                mukellefiyet_turu = ?8,
                defter_turu = ?9,
                e_defter = ?10,
                serbest_meslek = ?11,
                aktif = ?12,
                version = version + 1,
                updated_at = ?13,
                firma_bilgileri = ?14,
                modul_bilgileri = ?15,
                faaliyet_bilgileri = ?16,
                beyanname_bilgileri = ?17,
                sgk_iskur_bilgileri = ?18
               WHERE id = ?19 AND version = ?20"#,
            params![
                tanitici,
                payload.unvan_ad.trim(),
                payload.unvan_soyad.trim(),
                payload.vkn.trim(),
                payload.tckn.trim(),
                payload.sube_adi.trim(),
                payload.sube_unvani.trim(),
                payload.mukellefiyet_turu.trim(),
                payload.defter_turu.trim(),
                payload.e_defter as i64,
                payload.serbest_meslek as i64,
                payload.aktif as i64,
                now,
                payload.firma_bilgileri.to_string(),
                payload.modul_bilgileri.to_string(),
                payload.faaliyet_bilgileri.to_string(),
                payload.beyanname_bilgileri.to_string(),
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

    Ok(Json(updated))
}

async fn delete_firm(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let conn = state.conn.lock().map_err(|_| internal_err("db lock error"))?;
    let affected = conn
        .execute("DELETE FROM firms WHERE id = ?1", params![id])
        .map_err(internal_err)?;
    if affected == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Firma bulunamadı." })),
        ));
    }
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

#[tokio::main]
async fn main() {
    let db_path = std::env::var("FIRMA_DB_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("data/firma-kayit.db"));

    if let Some(parent) = db_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    let conn = Connection::open(&db_path).expect("SQLite veritabanı açılamadı");
    db::init_db(&conn).expect("Veritabanı şeması oluşturulamadı");

    let state = Arc::new(AppState {
        conn: Mutex::new(conn),
        db_path: db_path.clone(),
    });

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/stats", get(get_stats))
        .route("/api/backup", get(backup_db))
        .route("/api/firms", get(list_firms).post(create_firm))
        .route("/api/firms/:id", get(get_firm).put(update_firm).delete(delete_firm))
        .route("/api/firms/:id/branches", post(add_branch))
        .route("/api/firms/:id/branches/:branch_id", delete(delete_branch))
        .route("/api/firms/:id/bank-accounts", post(add_bank_account))
        .route("/api/firms/:id/bank-accounts/:bank_id", delete(delete_bank_account))
        .route("/api/firms/:id/notes", post(add_note))
        .route("/api/firms/:id/notes/:note_id", delete(delete_note))
        .route("/api/firms/:id/subcontractors", post(add_subcontractor))
        .route("/api/firms/:id/subcontractors/:sub_id", delete(delete_subcontractor))
        .layer(cors)
        .with_state(state);

    let bind = std::env::var("FIRMA_BIND").unwrap_or_else(|_| "0.0.0.0:8787".to_string());
    let addr: SocketAddr = bind.parse().expect("Geçersiz FIRMA_BIND adresi");
    println!("firma-server çalışıyor: http://{} (DB: {})", addr, db_path.display());

    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
