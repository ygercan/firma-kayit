use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FirmListItem {
    pub id: String,
    pub tanitici_ad: String,
    pub unvan_ad: String,
    pub unvan_soyad: String,
    pub vkn: String,
    pub tckn: String,
    pub mukellefiyet_turu: String,
    pub defter_turu: String,
    pub e_defter: bool,
    pub serbest_meslek: bool,
    pub aktif: bool,
    pub version: i64,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Branch {
    pub id: String,
    pub firm_id: String,
    pub kod: String,
    pub ad: String,
    pub unvan: String,
    pub adres: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BankAccount {
    pub id: String,
    pub firm_id: String,
    pub banka_adi: String,
    pub sube_adi: String,
    pub iban: String,
    pub hesap_no: String,
    pub para_birimi: String,
    pub aciklama: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    pub firm_id: String,
    pub baslik: String,
    pub icerik: String,
    pub olusturan: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Subcontractor {
    pub id: String,
    pub firm_id: String,
    pub unvan: String,
    pub vkn_tckn: String,
    pub kurum_tipi: String,
    pub sozlesme_tarihi: String,
    pub aciklama: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Official {
    pub id: String,
    pub firm_id: String,
    pub ad_soyad: String,
    pub tckn: String,
    pub gorev: String,
    pub yetki_sekli: String,
    pub baslangic_tarihi: String,
    pub bitis_tarihi: String,
    pub aciklama: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpiringOfficial {
    pub id: String,
    pub firm_id: String,
    pub firm_name: String,
    pub ad_soyad: String,
    pub gorev: String,
    pub yetki_sekli: String,
    pub bitis_tarihi: String,
    pub kalan_gun: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Partner {
    pub id: String,
    pub firm_id: String,
    pub ortak_tipi: String, // "Şahıs" | "Şirket"
    pub ad_soyad: String,
    pub tckn_vkn: String,
    pub pay_orani: String,
    pub pay_tutari: String,
    pub aciklama: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FirmDetail {
    pub id: String,
    pub tanitici_ad: String,
    pub unvan_ad: String,
    pub unvan_soyad: String,
    pub vkn: String,
    pub tckn: String,
    pub sube_adi: String,
    pub mukellefiyet_turu: String,
    pub defter_turu: String,
    pub e_defter: bool,
    pub serbest_meslek: bool,
    pub aktif: bool,
    pub version: i64,
    pub created_at: String,
    pub updated_at: String,
    pub firma_bilgileri: Value,
    pub faaliyet_bilgileri: Value,
    pub sgk_iskur_bilgileri: Value,
    pub branches: Vec<Branch>,
    pub bank_accounts: Vec<BankAccount>,
    pub notes: Vec<Note>,
    pub subcontractors: Vec<Subcontractor>,
    pub officials: Vec<Official>,
    pub partners: Vec<Partner>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpsertFirmPayload {
    pub tanitici_ad: String,
    #[serde(default)]
    pub unvan_ad: String,
    #[serde(default)]
    pub unvan_soyad: String,
    #[serde(default)]
    pub vkn: String,
    #[serde(default)]
    pub tckn: String,
    #[serde(default)]
    pub sube_adi: String,
    #[serde(default)]
    pub mukellefiyet_turu: String,
    #[serde(default = "default_defter_turu")]
    pub defter_turu: String,
    #[serde(default)]
    pub e_defter: bool,
    #[serde(default)]
    pub serbest_meslek: bool,
    #[serde(default = "default_true")]
    pub aktif: bool,
    #[serde(default)]
    pub version: Option<i64>,
    #[serde(default = "empty_object")]
    pub firma_bilgileri: Value,
    #[serde(default = "empty_object")]
    pub faaliyet_bilgileri: Value,
    #[serde(default = "empty_object")]
    pub sgk_iskur_bilgileri: Value,
}

fn default_defter_turu() -> String {
    "Genel Muhasebe".to_string()
}

fn default_true() -> bool {
    true
}

fn empty_object() -> Value {
    serde_json::json!({})
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Stats {
    pub toplam_defter: i64,
    pub genel_muhasebe: i64,
    pub e_defter: i64,
    pub isletme: i64,
    pub serbest_meslek: i64,
    pub aktif_firma: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateBranchPayload {
    pub kod: String,
    pub ad: String,
    #[serde(default)]
    pub unvan: String,
    #[serde(default)]
    pub adres: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateBankAccountPayload {
    pub banka_adi: String,
    #[serde(default)]
    pub sube_adi: String,
    pub iban: String,
    #[serde(default)]
    pub hesap_no: String,
    #[serde(default = "default_currency")]
    pub para_birimi: String,
    #[serde(default)]
    pub aciklama: String,
}

fn default_currency() -> String {
    "TRY".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateNotePayload {
    pub baslik: String,
    pub icerik: String,
    #[serde(default)]
    pub olusturan: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSubcontractorPayload {
    pub unvan: String,
    #[serde(default)]
    pub vkn_tckn: String,
    #[serde(default)]
    pub kurum_tipi: String,
    #[serde(default)]
    pub sozlesme_tarihi: String,
    #[serde(default)]
    pub aciklama: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortalCredential {
    pub id: String,
    pub firm_id: String,
    pub portal_key: String,
    pub kullanici_adi: String,
    pub isyeri_kodu: String,
    pub sistem_sifresi: String,
    pub isyeri_sifresi: String,
    pub ek_not: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpsertPortalCredentialPayload {
    #[serde(default)]
    pub kullanici_adi: String,
    #[serde(default)]
    pub isyeri_kodu: String,
    #[serde(default)]
    pub sistem_sifresi: String,
    #[serde(default)]
    pub isyeri_sifresi: String,
    #[serde(default)]
    pub ek_not: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateOfficialPayload {
    pub ad_soyad: String,
    #[serde(default)]
    pub tckn: String,
    #[serde(default)]
    pub gorev: String,
    #[serde(default = "default_yetki_sekli")]
    pub yetki_sekli: String,
    #[serde(default)]
    pub baslangic_tarihi: String,
    #[serde(default)]
    pub bitis_tarihi: String,
    #[serde(default)]
    pub aciklama: String,
}

fn default_yetki_sekli() -> String {
    "Münferiden".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePartnerPayload {
    #[serde(default = "default_ortak_tipi")]
    pub ortak_tipi: String,
    pub ad_soyad: String,
    #[serde(default)]
    pub tckn_vkn: String,
    #[serde(default)]
    pub pay_orani: String,
    #[serde(default)]
    pub pay_tutari: String,
    #[serde(default)]
    pub aciklama: String,
}

fn default_ortak_tipi() -> String {
    "Şahıs".to_string()
}
