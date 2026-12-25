export interface FirmListItem {
  id: string;
  tanitici_ad: string;
  unvan_ad: string;
  unvan_soyad: string;
  vkn: string;
  tckn: string;
  mukellefiyet_turu: string;
  defter_turu: string;
  e_defter: boolean;
  serbest_meslek: boolean;
  aktif: boolean;
  version: number;
  updated_at: string;
}

export interface Branch {
  id: string;
  firm_id: string;
  kod: string;
  ad: string;
  unvan: string;
  adres: string;
}

export interface BankAccount {
  id: string;
  firm_id: string;
  banka_adi: string;
  sube_adi: string;
  iban: string;
  hesap_no: string;
  para_birimi: string;
  aciklama: string;
}

export interface Note {
  id: string;
  firm_id: string;
  baslik: string;
  icerik: string;
  olusturan: string;
  created_at: string;
}

export interface Subcontractor {
  id: string;
  firm_id: string;
  unvan: string;
  vkn_tckn: string;
  kurum_tipi: string;
  sozlesme_tarihi: string;
  aciklama: string;
}

export interface Official {
  id: string;
  firm_id: string;
  ad_soyad: string;
  tckn: string;
  gorev: string;
  yetki_sekli: string;
  baslangic_tarihi: string;
  bitis_tarihi: string;
  aciklama: string;
}

export interface ExpiringOfficial {
  id: string;
  firm_id: string;
  firm_name: string;
  ad_soyad: string;
  gorev: string;
  yetki_sekli: string;
  bitis_tarihi: string;
  kalan_gun: number;
}

export interface Partner {
  id: string;
  firm_id: string;
  ortak_tipi: "Şahıs" | "Şirket" | string;
  ad_soyad: string;
  tckn_vkn: string;
  pay_orani: string;
  pay_tutari: string;
  aciklama: string;
}

export interface FirmDetail {
  id: string;
  tanitici_ad: string;
  unvan_ad: string;
  unvan_soyad: string;
  vkn: string;
  tckn: string;
  sube_adi: string;
  mukellefiyet_turu: string;
  defter_turu: string;
  e_defter: boolean;
  serbest_meslek: boolean;
  aktif: boolean;
  version: number;
  created_at: string;
  updated_at: string;
  firma_bilgileri: Record<string, any>;
  faaliyet_bilgileri: Record<string, any>;
  sgk_iskur_bilgileri: Record<string, any>;
  branches: Branch[];
  bank_accounts: BankAccount[];
  notes: Note[];
  subcontractors: Subcontractor[];
  officials: Official[];
  partners: Partner[];
}

export interface Stats {
  toplam_defter: number;
  genel_muhasebe: number;
  e_defter: number;
  isletme: number;
  serbest_meslek: number;
  aktif_firma: number;
}

export interface PortalCredential {
  id: string;
  firm_id: string;
  portal_key: string;
  kullanici_adi: string;
  isyeri_kodu: string;
  sistem_sifresi: string;
  isyeri_sifresi: string;
  ek_not: string;
  updated_at: string;
}

export function createEmptyFirm(): FirmDetail {
  return {
    id: "",
    tanitici_ad: "",
    unvan_ad: "",
    unvan_soyad: "",
    vkn: "",
    tckn: "",
    sube_adi: "MERKEZ",
    mukellefiyet_turu: "Anonim Şirket",
    defter_turu: "Genel Muhasebe",
    e_defter: false,
    serbest_meslek: false,
    aktif: true,
    version: 1,
    created_at: "",
    updated_at: "",
    firma_bilgileri: {},
    faaliyet_bilgileri: {
      isyeri_turu: "Merkez",
      isyeri_mulkiyet: "Kira",
    },
    sgk_iskur_bilgileri: {
      tehlike_derecesi: "NORMAL",
      kvsp_orani: "2,25",
      fazla_mesai_1: "50",
      fazla_mesai_3: "50",
      otomatik_bes: "H",
      tesvik_6111: "H",
    },
    branches: [],
    bank_accounts: [],
    notes: [],
    subcontractors: [],
    officials: [],
    partners: [],
  };
}
