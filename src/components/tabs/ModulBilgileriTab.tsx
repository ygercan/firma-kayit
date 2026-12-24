import React from "react";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  onChange: (updater: (prev: FirmDetail) => FirmDetail) => void;
}

const MODULE_COLUMNS: { key: string; label: string }[][] = [
  [
    { key: "genel_muhasebe", label: "Genel Muhasebe" },
    { key: "isletme_defteri", label: "İşletme Defteri" },
    { key: "gecici_vergi", label: "Geçici Vergi" },
    { key: "kurumlar_vergisi", label: "Kurumlar Vergisi Mükellefi" },
    { key: "gelir_vergisi", label: "Gelir Vergisi Mükellefi" },
    { key: "defter_tasdik", label: "Defter Tasdik" },
    { key: "basit_usul", label: "Basit Usul Gel.Ver. Mükellefi" },
    { key: "e_defter", label: "E - Defter" },
  ],
  [
    { key: "muhtasar", label: "Muhtasar" },
    { key: "muhsgk_2", label: "MuhSgk-2 Beyannamesi" },
    { key: "kdv_1", label: "KDV - 1 Beyannamesi" },
    { key: "kdv_2", label: "KDV - 2 Beyannamesi" },
    { key: "kdv_4", label: "KDV - 4 Beyannamesi" },
    { key: "kdv_tahakkuku", label: "KDV Tahakkuku" },
    { key: "express_aktarim", label: "Firma Express Aktarım Listesinde Görünsün" },
    { key: "e_envanter", label: "e - Envanter" },
  ],
  [
    { key: "b_formlari", label: "B Formları" },
    { key: "damga_vergisi", label: "Damga Vergisi" },
    { key: "poset_beyannamesi", label: "Poşet Beyannamesi" },
    { key: "turizm_beyannamesi", label: "Turizm Beyannamesi" },
  ],
  [
    { key: "e_beyanname_paket", label: "E - Beyanname Paket" },
    { key: "beyanname_kontrol", label: "Beyanname Kontrol" },
    { key: "bordro_personel", label: "Bordro / Personel" },
    { key: "kira_entegrasyonu", label: "Kira Entegrasyonu" },
    { key: "serbest_meslek_makbuzu", label: "Serbest Meslek Makbuzu" },
    { key: "demirbas", label: "Demirbaş Modülü" },
    { key: "musavir_stok", label: "Müşavir Stok Modülü" },
    { key: "ofis_otomasyonu", label: "Ofis Otomasyonu" },
  ],
];

const PERIOD_GROUPS = [
  { key: "kdv1_periyot", label: "KDV 1" },
  { key: "kdv2_periyot", label: "KDV 2" },
  { key: "turizm_periyot", label: "Turizm" },
  { key: "muhsgk_periyot", label: "MuhSgk" },
  { key: "poset_periyot", label: "Poşet" },
];

export const ModulBilgileriTab: React.FC<Props> = ({ firm, onChange }) => {
  const mb = firm.modul_bilgileri || {};
  const moduller: Record<string, boolean> = mb.moduller || {};

  const setMb = (key: string, value: any) => {
    onChange((prev) => ({
      ...prev,
      modul_bilgileri: { ...prev.modul_bilgileri, [key]: value },
    }));
  };

  const setModul = (key: string, checked: boolean) => {
    onChange((prev) => ({
      ...prev,
      e_defter: key === "e_defter" ? checked : prev.e_defter,
      modul_bilgileri: {
        ...prev.modul_bilgileri,
        moduller: { ...(prev.modul_bilgileri?.moduller || {}), [key]: checked },
      },
    }));
  };

  return (
    <div className="space-y-3">
      <div className="section-card">
        <div className="section-title">Defter Beyanname Bilgileri</div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
          <div className="xl:col-span-3 space-y-1 text-[12px]">
            <div>
              <span className="text-slate-500">Defter Türü:</span>{" "}
              <span className="font-semibold text-slate-800">{firm.defter_turu}</span>
            </div>
            <p className="text-[11px] text-red-600">
              Not: Defter Türü "Firma Bilgileri" sekmesinden seçilmektedir.
            </p>
          </div>
          <div className="xl:col-span-9 grid grid-cols-2 md:grid-cols-5 gap-2">
            {PERIOD_GROUPS.map((g) => (
              <div
                key={g.key}
                className="rounded border border-blue-200 bg-slate-50 p-2 space-y-1"
              >
                <div className="text-[11px] font-semibold text-blue-800">{g.label}</div>
                <label className="flex items-center gap-1.5 text-[12px] cursor-pointer">
                  <input
                    type="radio"
                    name={g.key}
                    checked={(mb[g.key] || "Aylık") === "Aylık"}
                    onChange={() => setMb(g.key, "Aylık")}
                  />
                  Aylık
                </label>
                <label className="flex items-center gap-1.5 text-[12px] cursor-pointer">
                  <input
                    type="radio"
                    name={g.key}
                    checked={mb[g.key] === "Üç Aylık"}
                    onChange={() => setMb(g.key, "Üç Aylık")}
                  />
                  Üç Aylık
                </label>
                {g.key === "muhsgk_periyot" && (
                  <label className="flex items-center gap-1.5 text-[11px] pt-1 border-t border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!mb.muhsgk_vergi_3_aylik}
                      onChange={(e) => setMb("muhsgk_vergi_3_aylik", e.target.checked)}
                    />
                    Vergi 3 Aylık
                  </label>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-title">Firma İşaretlenen Sayfalarda Görünsün</div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {MODULE_COLUMNS.map((col, idx) => (
            <div key={idx} className="space-y-2">
              {col.map((item) => (
                <div key={item.key} className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-[12px] cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={
                        item.key === "e_defter"
                          ? firm.e_defter || !!moduller[item.key]
                          : !!moduller[item.key]
                      }
                      onChange={(e) => setModul(item.key, e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>{item.label}</span>
                  </label>
                  {item.key === "gecici_vergi" && (
                    <select
                      className="field-input w-36 py-0.5 text-[11px]"
                      value={mb.gecici_vergi_bilanco ?? "Bilanço Eklenmesin"}
                      onChange={(e) => setMb("gecici_vergi_bilanco", e.target.value)}
                    >
                      <option>Bilanço Eklenmesin</option>
                      <option>Bilanço Eklensin</option>
                    </select>
                  )}
                  {item.key === "e_defter" && (
                    <select
                      className="field-input w-24 py-0.5 text-[11px]"
                      value={mb.edefter_periyot ?? "Aylık"}
                      onChange={(e) => setMb("edefter_periyot", e.target.value)}
                    >
                      <option>Aylık</option>
                      <option>Üç Aylık</option>
                    </select>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="mt-4 rounded bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] text-amber-800">
          Buradaki Aylık / 3 Aylık e-Defter seçimi yalnızca sistem içi işlem ve raporlamalar içindir.
          Resmi gönderim periyodu GİB e-Defter Uygulaması üzerinden onaylanmalıdır.
        </p>
      </div>
    </div>
  );
};
