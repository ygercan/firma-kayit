use chrono::Utc;
use rusqlite::{params, Connection, Result};
use serde_json::json;
use uuid::Uuid;

fn table_has_column(conn: &Connection, table: &str, column: &str) -> Result<bool> {
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({})", table))?;
    let cols: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(cols.iter().any(|c| c == column))
}

fn migrate_drop_legacy_columns(conn: &Connection) -> Result<bool> {
    let legacy_cols = ["sube_unvani", "modul_bilgileri", "beyanname_bilgileri"];
    let mut changed = false;
    for col in legacy_cols {
        if table_has_column(conn, "firms", col)? {
            conn.execute_batch(&format!("ALTER TABLE firms DROP COLUMN {};", col))?;
            changed = true;
        }
    }
    Ok(changed)
}

fn filter_json_keys(raw: &str, allowed: &[&str], merge_tel: bool) -> (String, bool) {
    let Ok(mut val) = serde_json::from_str::<serde_json::Value>(raw) else {
        return (raw.to_string(), false);
    };
    let Some(obj) = val.as_object_mut() else {
        return (raw.to_string(), false);
    };

    let mut changed = false;

    if merge_tel {
        let alan = obj
            .get("tel_alan")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if !alan.is_empty() {
            let no = obj
                .get("tel_no")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let combined = if no.is_empty() {
                alan
            } else {
                format!("{} {}", alan, no)
            };
            obj.insert("tel_no".to_string(), json!(combined));
            changed = true;
        }
    }

    let before = obj.len();
    obj.retain(|k, _| allowed.contains(&k.as_str()));
    if obj.len() != before {
        changed = true;
    }

    if changed {
        (serde_json::to_string(&val).unwrap_or_else(|_| raw.to_string()), true)
    } else {
        (raw.to_string(), false)
    }
}

fn migrate_clean_json_fields(conn: &Connection) -> Result<bool> {
    const FIRMA_KEYS: &[&str] = &[
        "vergi_dairesi",
        "vd_kodu",
        "adres",
        "adres_no",
        "tel_no",
        "tel2",
        "cep1",
        "eposta",
        "eposta2",
        "kep",
    ];
    const FAALIYET_KEYS: &[&str] = &[
        "kurulus_tarihi",
        "terk_tarihi",
        "nace_kodu",
        "tehlike_sinifi",
        "faaliyet_adi",
        "tic_sicil_mem",
        "tic_sicil_no",
        "mersis_no",
        "isyeri_turu",
        "isyeri_kodu",
        "isyeri_mulkiyet",
        "yetkili_ad_soyad",
        "yetkili_tckn",
        "yetkili_vkn",
        "oda_sicil_no",
        "taahhut_sermaye",
        "odenen_sermaye",
    ];
    const SGK_KEYS: &[&str] = &[
        "sgk_acilis_tarihi",
        "sgk_kapanis_tarihi",
        "m",
        "is_kolu_kod",
        "yeni",
        "eski",
        "isyeri_sira_no",
        "il_kodu",
        "ilce_kodu",
        "kontrol_no",
        "araci_kodu",
        "is_kodu",
        "sgk_bolge_mud",
        "il",
        "ilce",
        "tehlike_derecesi",
        "tehlike_sinifi",
        "kvsp_orani",
        "fazla_mesai_1",
        "fazla_mesai_3",
        "otomatik_bes",
        "tesvik_6111",
        "tesvik_6645_ay",
        "imalat_5510",
        "varsayilan_kanun_no",
        "yedek_kanun_no",
    ];

    let rows: Vec<(String, String, String, String)> = {
        let mut stmt = conn.prepare(
            "SELECT id, firma_bilgileri, faaliyet_bilgileri, sgk_iskur_bilgileri FROM firms",
        )?;
        let out = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        out
    };

    let mut any_changed = false;
    for (id, fb_raw, fab_raw, sgk_raw) in rows {
        let (fb, c1) = filter_json_keys(&fb_raw, FIRMA_KEYS, true);
        let (fab, c2) = filter_json_keys(&fab_raw, FAALIYET_KEYS, false);
        let (sgk, c3) = filter_json_keys(&sgk_raw, SGK_KEYS, false);
        if c1 || c2 || c3 {
            conn.execute(
                "UPDATE firms SET firma_bilgileri = ?1, faaliyet_bilgileri = ?2, sgk_iskur_bilgileri = ?3 WHERE id = ?4",
                params![fb, fab, sgk, id],
            )?;
            any_changed = true;
        }
    }
    Ok(any_changed)
}

fn migrate_legacy_officials(conn: &Connection) -> Result<()> {
    let rows: Vec<(String, String)> = {
        let mut stmt = conn.prepare("SELECT id, faaliyet_bilgileri FROM firms")?;
        let out = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        out
    };

    for (firm_id, fab_raw) in rows {
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM officials WHERE firm_id = ?1",
            params![firm_id],
            |r| r.get(0),
        )?;
        if count > 0 {
            continue;
        }
        let Ok(val) = serde_json::from_str::<serde_json::Value>(&fab_raw) else {
            continue;
        };
        let ad = val
            .get("yetkili_ad_soyad")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim();
        let tckn = val
            .get("yetkili_tckn")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim();
        if !ad.is_empty() {
            conn.execute(
                "INSERT INTO officials (id, firm_id, ad_soyad, tckn, gorev, yetki_sekli, baslangic_tarihi, bitis_tarihi, aciklama)
                 VALUES (?1, ?2, ?3, ?4, '', 'Münferiden', '', '', '')",
                params![Uuid::new_v4().to_string(), firm_id, ad, tckn],
            )?;
        }
    }
    Ok(())
}

pub fn quick_check(conn: &Connection) -> String {
    conn.query_row("PRAGMA quick_check;", [], |r| r.get::<_, String>(0))
        .unwrap_or_else(|e| format!("error: {}", e))
}

pub fn init_db(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        r#"
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = FULL;
        PRAGMA foreign_keys = ON;
        PRAGMA busy_timeout = 5000;

        CREATE TABLE IF NOT EXISTS firms (
            id TEXT PRIMARY KEY,
            tanitici_ad TEXT NOT NULL,
            unvan_ad TEXT NOT NULL DEFAULT '',
            unvan_soyad TEXT NOT NULL DEFAULT '',
            vkn TEXT NOT NULL DEFAULT '',
            tckn TEXT NOT NULL DEFAULT '',
            sube_adi TEXT NOT NULL DEFAULT 'MERKEZ',
            mukellefiyet_turu TEXT NOT NULL DEFAULT 'Anonim Şirket',
            defter_turu TEXT NOT NULL DEFAULT 'Genel Muhasebe',
            e_defter INTEGER NOT NULL DEFAULT 0,
            serbest_meslek INTEGER NOT NULL DEFAULT 0,
            aktif INTEGER NOT NULL DEFAULT 1,
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            firma_bilgileri TEXT NOT NULL DEFAULT '{}',
            faaliyet_bilgileri TEXT NOT NULL DEFAULT '{}',
            sgk_iskur_bilgileri TEXT NOT NULL DEFAULT '{}'
        );

        CREATE INDEX IF NOT EXISTS idx_firms_tanitici ON firms(tanitici_ad);
        CREATE INDEX IF NOT EXISTS idx_firms_vkn ON firms(vkn);
        CREATE INDEX IF NOT EXISTS idx_firms_tckn ON firms(tckn);

        CREATE TABLE IF NOT EXISTS branches (
            id TEXT PRIMARY KEY,
            firm_id TEXT NOT NULL,
            kod TEXT NOT NULL,
            ad TEXT NOT NULL,
            unvan TEXT NOT NULL DEFAULT '',
            adres TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (firm_id) REFERENCES firms(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS bank_accounts (
            id TEXT PRIMARY KEY,
            firm_id TEXT NOT NULL,
            banka_adi TEXT NOT NULL,
            sube_adi TEXT NOT NULL DEFAULT '',
            iban TEXT NOT NULL,
            hesap_no TEXT NOT NULL DEFAULT '',
            para_birimi TEXT NOT NULL DEFAULT 'TRY',
            aciklama TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (firm_id) REFERENCES firms(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY,
            firm_id TEXT NOT NULL,
            baslik TEXT NOT NULL,
            icerik TEXT NOT NULL,
            olusturan TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (firm_id) REFERENCES firms(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS subcontractors (
            id TEXT PRIMARY KEY,
            firm_id TEXT NOT NULL,
            unvan TEXT NOT NULL,
            vkn_tckn TEXT NOT NULL DEFAULT '',
            kurum_tipi TEXT NOT NULL DEFAULT 'Taşeron',
            sozlesme_tarihi TEXT NOT NULL DEFAULT '',
            aciklama TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (firm_id) REFERENCES firms(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS portal_credentials (
            id TEXT PRIMARY KEY,
            firm_id TEXT NOT NULL,
            portal_key TEXT NOT NULL,
            kullanici_adi TEXT NOT NULL DEFAULT '',
            isyeri_kodu TEXT NOT NULL DEFAULT '',
            sistem_sifresi TEXT NOT NULL DEFAULT '',
            isyeri_sifresi TEXT NOT NULL DEFAULT '',
            ek_not TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL,
            UNIQUE(firm_id, portal_key),
            FOREIGN KEY (firm_id) REFERENCES firms(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS officials (
            id TEXT PRIMARY KEY,
            firm_id TEXT NOT NULL,
            ad_soyad TEXT NOT NULL,
            tckn TEXT NOT NULL DEFAULT '',
            gorev TEXT NOT NULL DEFAULT '',
            yetki_sekli TEXT NOT NULL DEFAULT 'Münferiden',
            baslangic_tarihi TEXT NOT NULL DEFAULT '',
            bitis_tarihi TEXT NOT NULL DEFAULT '',
            aciklama TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (firm_id) REFERENCES firms(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS partners (
            id TEXT PRIMARY KEY,
            firm_id TEXT NOT NULL,
            ortak_tipi TEXT NOT NULL DEFAULT 'Şahıs',
            ad_soyad TEXT NOT NULL,
            tckn_vkn TEXT NOT NULL DEFAULT '',
            pay_orani TEXT NOT NULL DEFAULT '',
            pay_tutari TEXT NOT NULL DEFAULT '',
            aciklama TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (firm_id) REFERENCES firms(id) ON DELETE CASCADE
        );
        "#,
    )?;

    // Safely drop removed legacy columns and unused JSON keys without losing active firm data.
    let dropped = match migrate_drop_legacy_columns(conn) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("UYARI (migrate_drop_legacy_columns): {}", e);
            false
        }
    };
    let cleaned = match migrate_clean_json_fields(conn) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("UYARI (migrate_clean_json_fields): {}", e);
            false
        }
    };
    if dropped || cleaned {
        let _ = conn.execute_batch("VACUUM;");
    }

    // One-time safe migration: move existing faaliyet_bilgileri.yetkili_* into officials if a firm has none yet.
    if let Err(e) = migrate_legacy_officials(conn) {
        eprintln!("UYARI (migrate_legacy_officials): {}", e);
    }

    let count: i64 = conn.query_row("SELECT COUNT(*) FROM firms", [], |r| r.get(0))?;
    if count == 0 {
        seed_sample_data(conn)?;
    }

    Ok(())
}

fn seed_sample_data(conn: &Connection) -> Result<()> {
    let now = Utc::now().to_rfc3339();

    let samples = vec![
        (
            "METACORE_PETROL_TİCARET_AŞ",
            "METACORE PETROL",
            "TİCARET ANONİM ŞİRKETİ",
            "4642095625",
            "",
            "Anonim Şirket",
            "Genel Muhasebe",
            true,
            false,
            json!({
                "vergi_dairesi": "DOĞANBEY VERGİ DAİRESİ",
                "vd_kodu": "006265",
                "adres": "Beytepe Mh. 5388. Sk. No: 1C/62 Çankaya Ankara",
                "adres_no": "5280271114",
                "eposta": "info@oguzatagroup.com",
                "tel_no": "555 8243385",
                "tel2": "",
                "cep1": "05558243385",
                "eposta2": "",
                "kep": ""
            }),
            json!({
                "kurulus_tarihi": "2024-10-30",
                "terk_tarihi": "",
                "nace_kodu": "521004",
                "tehlike_sinifi": "Çok Tehlikeli",
                "faaliyet_adi": "İKAMET AMAÇLI OLMAYAN BİNALARIN İNŞAATI (FABRİKA, ATÖLYE VB.)",
                "tic_sicil_mem": "ANKARA",
                "tic_sicil_no": "426478",
                "mersis_no": "0464209562500001",
                "isyeri_turu": "Merkez",
                "isyeri_kodu": "2",
                "isyeri_mulkiyet": "Kira",
                "yetkili_ad_soyad": "ESRA YAŞAR ÖZDİL",
                "yetkili_tckn": "49651030592",
                "yetkili_vkn": "",
                "oda_sicil_no": "",
                "taahhut_sermaye": "1000000",
                "odenen_sermaye": "1000000"
            }),
            json!({
                "sgk_acilis_tarihi": "2026-08-07",
                "sgk_kapanis_tarihi": "",
                "m": "2",
                "is_kolu_kod": "5210",
                "yeni": "02",
                "eski": "02",
                "isyeri_sira_no": "1394306",
                "il_kodu": "006",
                "ilce_kodu": "07",
                "kontrol_no": "96",
                "araci_kodu": "000",
                "is_kodu": "1",
                "sgk_bolge_mud": "ÇANKAYA",
                "il": "ANKARA",
                "ilce": "ÇANKAYA",
                "tehlike_derecesi": "NORMAL",
                "kvsp_orani": "2,25",
                "fazla_mesai_1": "50",
                "fazla_mesai_3": "50",
                "otomatik_bes": "H",
                "tesvik_6111": "H"
            }),
        ),
        (
            "IPF_TEKNOLOJİ",
            "IPF TEKNOLOJİ",
            "YAZILIM LİMİTED ŞİRKETİ",
            "4651013977",
            "",
            "Limited Şirket",
            "Genel Muhasebe",
            true,
            false,
            json!({"vergi_dairesi": "ÇANKAYA VERGİ DAİRESİ", "vd_kodu": "006260"}),
            json!({"nace_kodu": "620101", "tehlike_sinifi": "Az Tehlikeli"}),
            json!({"il": "ANKARA", "ilce": "ÇANKAYA", "kvsp_orani": "2,25"}),
        ),
        (
            "KARAKOÇ_OĞUZ_ATA_İŞ_ORTAKLIĞI",
            "KARAKOÇ OĞUZ ATA",
            "İŞ ORTAKLIĞI",
            "5151243077",
            "",
            "İş Ortaklığı",
            "Genel Muhasebe",
            true,
            false,
            json!({"vergi_dairesi": "DOĞANBEY VERGİ DAİRESİ", "vd_kodu": "006265"}),
            json!({}),
            json!({"il": "ANKARA", "kvsp_orani": "2,25"}),
        ),
        (
            "KARE_1_ADİ_İŞ_ORTAKLIĞI",
            "KARE 1",
            "ADİ İŞ ORTAKLIĞI",
            "5241599119",
            "",
            "Adi Ortaklık",
            "İşletme Defteri",
            false,
            false,
            json!({"vergi_dairesi": "MALTEPE VERGİ DAİRESİ"}),
            json!({}),
            json!({"il": "ANKARA", "kvsp_orani": "2,25"}),
        ),
        (
            "KORU_1923_İNŞAAT_ADİ_İŞ_ORTAKLIĞI",
            "KORU 1923 İNŞAAT",
            "ADİ İŞ ORTAKLIĞI",
            "5801007514",
            "",
            "Adi Ortaklık",
            "Genel Muhasebe",
            false,
            true,
            json!({"vergi_dairesi": "DOĞANBEY VERGİ DAİRESİ"}),
            json!({"tehlike_sinifi": "Çok Tehlikeli"}),
            json!({"il": "ANKARA", "kvsp_orani": "2,25"}),
        ),
    ];

    for (tanitici, unvan_ad, unvan_soyad, vkn, tckn, muk, defter, e_defter, serbest, fb, fab, sb) in samples {
        let id = Uuid::new_v4().to_string();
        conn.execute(
            r#"INSERT INTO firms (
                id, tanitici_ad, unvan_ad, unvan_soyad, vkn, tckn,
                sube_adi, mukellefiyet_turu, defter_turu,
                e_defter, serbest_meslek, aktif, version, created_at, updated_at,
                firma_bilgileri, faaliyet_bilgileri, sgk_iskur_bilgileri
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6,
                'MERKEZ', ?7, ?8,
                ?9, ?10, 1, 1, ?11, ?11,
                ?12, ?13, ?14
            )"#,
            params![
                id,
                tanitici,
                unvan_ad,
                unvan_soyad,
                vkn,
                tckn,
                muk,
                defter,
                e_defter as i64,
                serbest as i64,
                now,
                fb.to_string(),
                fab.to_string(),
                sb.to_string(),
            ],
        )?;

        conn.execute(
            "INSERT INTO branches (id, firm_id, kod, ad, unvan, adres) VALUES (?1, ?2, '1', 'MERKEZ', '', '')",
            params![Uuid::new_v4().to_string(), id],
        )?;
    }

    Ok(())
}
