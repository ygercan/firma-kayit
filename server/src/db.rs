use chrono::Utc;
use rusqlite::{params, Connection, Result};
use serde_json::json;
use uuid::Uuid;

pub fn init_db(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        r#"
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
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
            sube_unvani TEXT NOT NULL DEFAULT '',
            mukellefiyet_turu TEXT NOT NULL DEFAULT 'Anonim Şirket',
            defter_turu TEXT NOT NULL DEFAULT 'Genel Muhasebe',
            e_defter INTEGER NOT NULL DEFAULT 0,
            serbest_meslek INTEGER NOT NULL DEFAULT 0,
            aktif INTEGER NOT NULL DEFAULT 1,
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            firma_bilgileri TEXT NOT NULL DEFAULT '{}',
            modul_bilgileri TEXT NOT NULL DEFAULT '{}',
            faaliyet_bilgileri TEXT NOT NULL DEFAULT '{}',
            beyanname_bilgileri TEXT NOT NULL DEFAULT '{}',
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
        "#,
    )?;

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
                "gecici_vergi_orani": "25",
                "stok_envanter": "",
                "muhasebeci_bilgilerini_yaz": true,
                "adi_ortaklik": false,
                "vergi_dairesi": "DOĞANBEY VERGİ DAİRESİ",
                "vd_kodu": "006265",
                "adres": "Beytepe Mh. 5388. Sk. No: 1C/62 Çankaya Ankara",
                "mahalle_koy": "BEYTEPE",
                "bulvar": "",
                "cadde": "",
                "sokak": "5388",
                "ada_parsel": "",
                "dis_kapi_no": "1C",
                "ic_kapi_no": "62",
                "posta_kodu": "06800",
                "semt": "",
                "ilce": "ÇANKAYA",
                "il": "ANKARA",
                "adres_no": "5280271114",
                "eposta": "info@oguzatagroup.com",
                "tel_alan": "555",
                "tel_no": "8243385",
                "cep1": "05558243385",
                "web": "",
                "eposta2": "",
                "kep": ""
            }),
            json!({
                "kdv1_periyot": "Aylık",
                "kdv2_periyot": "Aylık",
                "turizm_periyot": "Aylık",
                "muhsgk_periyot": "Aylık",
                "muhsgk_vergi_3_aylik": false,
                "poset_periyot": "Üç Aylık",
                "gecici_vergi_bilanco": "Bilanço Eklenmesin",
                "edefter_periyot": "Aylık",
                "moduller": {
                    "genel_muhasebe": true,
                    "isletme_defteri": false,
                    "gecici_vergi": true,
                    "kurumlar_vergisi": true,
                    "gelir_vergisi": false,
                    "defter_tasdik": true,
                    "basit_usul": false,
                    "e_defter": true,
                    "muhtasar": true,
                    "muhsgk_2": false,
                    "kdv_1": true,
                    "kdv_2": true,
                    "kdv_4": false,
                    "kdv_tahakkuku": true,
                    "express_aktarim": true,
                    "e_envanter": false,
                    "b_formlari": false,
                    "damga_vergisi": true,
                    "poset_beyannamesi": false,
                    "turizm_beyannamesi": false,
                    "e_beyanname_paket": true,
                    "beyanname_kontrol": true,
                    "bordro_personel": true,
                    "kira_entegrasyonu": true,
                    "serbest_meslek_makbuzu": true,
                    "demirbas": true,
                    "musavir_stok": true,
                    "ofis_otomasyonu": true
                }
            }),
            json!({
                "kurulus_tarihi": "2024-10-30",
                "terk_tarihi": "",
                "nace_kodu": "521004",
                "tehlike_sinifi": "Çok Tehlikeli",
                "faaliyet_adi": "İKAMET AMAÇLI OLMAYAN BİNALARIN İNŞAATI (FABRİKA, ATÖLYE VB.)",
                "faaliyet_niteligi": "Devamlı",
                "sektor": "",
                "tic_sicil_mem": "ANKARA",
                "tic_sicil_no": "426478",
                "mersis_no": "0464209562500001",
                "isyeri_turu": "Merkez",
                "isyeri_kodu": "2",
                "isyeri_mulkiyet": "Kira",
                "yetkili_ad_soyad": "ESRA YAŞAR ÖZDİL",
                "yetkili_tckn": "49651030592",
                "taahhut_sermaye": "1000000",
                "odenen_sermaye": "1000000"
            }),
            json!({
                "sifat": "Mükellef",
                "duzenleyen": {
                    "tckn": "37183158624",
                    "vkn": "6880004972",
                    "tic_sicil_no": "3726",
                    "soyadi": "ÖZER",
                    "adi": "AHMET",
                    "tel_alan": "532",
                    "tel_no": "7438600",
                    "eposta": "ozermusavirlik@hotmail.com"
                },
                "gonderen": {
                    "tckn": "37183158624",
                    "vkn": "6880004972",
                    "tic_sicil_no": "3726",
                    "soyadi": "ÖZER",
                    "adi": "AHMET",
                    "tel_alan": "532",
                    "tel_no": "7438600",
                    "eposta": "ozermusavirlik@hotmail.com"
                },
                "ymm": {},
                "mirasci": {},
                "kanuni_temsilci": {}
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
            json!({"vergi_dairesi": "ÇANKAYA VERGİ DAİRESİ", "vd_kodu": "006260", "il": "ANKARA", "ilce": "ÇANKAYA", "gecici_vergi_orani": "25"}),
            json!({"kdv1_periyot": "Aylık", "muhsgk_periyot": "Aylık", "poset_periyot": "Üç Aylık", "moduller": {"genel_muhasebe": true, "e_defter": true, "kdv_1": true, "kurumlar_vergisi": true}}),
            json!({"nace_kodu": "620101", "tehlike_sinifi": "Az Tehlikeli", "faaliyet_niteligi": "Devamlı"}),
            json!({"sifat": "Mükellef"}),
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
            json!({"vergi_dairesi": "DOĞANBEY VERGİ DAİRESİ", "vd_kodu": "006265", "il": "ANKARA", "adi_ortaklik": true, "gecici_vergi_orani": "25"}),
            json!({"kdv1_periyot": "Aylık", "muhsgk_periyot": "Aylık", "moduller": {"genel_muhasebe": true, "e_defter": true, "kdv_1": true}}),
            json!({"faaliyet_niteligi": "Devamlı"}),
            json!({"sifat": "Mükellef"}),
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
            json!({"vergi_dairesi": "MALTEPE VERGİ DAİRESİ", "il": "ANKARA", "adi_ortaklik": true}),
            json!({"kdv1_periyot": "Aylık", "muhsgk_periyot": "Üç Aylık", "moduller": {"isletme_defteri": true, "kdv_1": true}}),
            json!({"faaliyet_niteligi": "Devamlı"}),
            json!({"sifat": "Mükellef"}),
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
            json!({"vergi_dairesi": "DOĞANBEY VERGİ DAİRESİ", "il": "ANKARA", "adi_ortaklik": true}),
            json!({"kdv1_periyot": "Aylık", "muhsgk_periyot": "Aylık", "moduller": {"genel_muhasebe": true, "kdv_1": true}}),
            json!({"faaliyet_niteligi": "Devamlı", "tehlike_sinifi": "Çok Tehlikeli"}),
            json!({"sifat": "Mükellef"}),
            json!({"il": "ANKARA", "kvsp_orani": "2,25"}),
        ),
    ];

    for (tanitici, unvan_ad, unvan_soyad, vkn, tckn, muk, defter, e_defter, serbest, fb, mb, fab, bb, sb) in samples {
        let id = Uuid::new_v4().to_string();
        conn.execute(
            r#"INSERT INTO firms (
                id, tanitici_ad, unvan_ad, unvan_soyad, vkn, tckn,
                sube_adi, sube_unvani, mukellefiyet_turu, defter_turu,
                e_defter, serbest_meslek, aktif, version, created_at, updated_at,
                firma_bilgileri, modul_bilgileri, faaliyet_bilgileri,
                beyanname_bilgileri, sgk_iskur_bilgileri
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6,
                'MERKEZ', '', ?7, ?8,
                ?9, ?10, 1, 1, ?11, ?11,
                ?12, ?13, ?14, ?15, ?16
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
                mb.to_string(),
                fab.to_string(),
                bb.to_string(),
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
