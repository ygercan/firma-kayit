import React from "react";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  onChange: (updater: (prev: FirmDetail) => FirmDetail) => void;
}

export const SgkIskurTab: React.FC<Props> = ({ firm, onChange }) => {
  const sb = firm.sgk_iskur_bilgileri || {};

  const setSb = (key: string, value: any) => {
    onChange((prev) => ({
      ...prev,
      sgk_iskur_bilgileri: { ...prev.sgk_iskur_bilgileri, [key]: value },
    }));
  };

  return (
    <div className="section-card">
      <div className="section-title">SGK Bilgileri</div>
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
          <div>
            <label className="field-label text-red-700">SGK Dosya Açılış Tarihi</label>
            <input
              type="date"
              className="field-input"
              value={sb.sgk_acilis_tarihi ?? ""}
              onChange={(e) => setSb("sgk_acilis_tarihi", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">SGK Dosya Kapanış Tarihi</label>
            <input
              type="date"
              className="field-input"
              value={sb.sgk_kapanis_tarihi ?? ""}
              onChange={(e) => setSb("sgk_kapanis_tarihi", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
          <div>
            <label className="field-label">M</label>
            <input
              className="field-input font-mono text-center"
              value={sb.m ?? ""}
              onChange={(e) => setSb("m", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">İş Kolu</label>
            <input
              className="field-input font-mono"
              value={sb.is_kolu_kod ?? ""}
              onChange={(e) => setSb("is_kolu_kod", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Yeni</label>
            <input
              className="field-input font-mono"
              value={sb.yeni ?? ""}
              onChange={(e) => setSb("yeni", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Eski</label>
            <input
              className="field-input font-mono"
              value={sb.eski ?? ""}
              onChange={(e) => setSb("eski", e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="field-label">İşyeri Sıra No</label>
            <input
              className="field-input font-mono"
              value={sb.isyeri_sira_no ?? ""}
              onChange={(e) => setSb("isyeri_sira_no", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">İl K.</label>
            <input
              className="field-input font-mono"
              value={sb.il_kodu ?? ""}
              onChange={(e) => setSb("il_kodu", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">İlçe K.</label>
            <input
              className="field-input font-mono"
              value={sb.ilce_kodu ?? ""}
              onChange={(e) => setSb("ilce_kodu", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Kontrol</label>
            <input
              className="field-input font-mono"
              value={sb.kontrol_no ?? ""}
              onChange={(e) => setSb("kontrol_no", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div>
            <label className="field-label">Aracı Kodu</label>
            <input
              className="field-input font-mono"
              value={sb.araci_kodu ?? "000"}
              onChange={(e) => setSb("araci_kodu", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">İş Kodu</label>
            <input
              className="field-input font-mono"
              value={sb.is_kodu ?? "1"}
              onChange={(e) => setSb("is_kodu", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">SGK Bölge Müd.</label>
            <input
              className="field-input"
              value={sb.sgk_bolge_mud ?? ""}
              onChange={(e) => setSb("sgk_bolge_mud", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">İl</label>
            <input
              className="field-input"
              value={sb.il ?? ""}
              onChange={(e) => setSb("il", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">İlçe</label>
            <input
              className="field-input"
              value={sb.ilce ?? ""}
              onChange={(e) => setSb("ilce", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="field-label">İş Kolunun Tehlike Derecesi</label>
            <select
              className="field-input"
              value={sb.tehlike_derecesi ?? "NORMAL"}
              onChange={(e) => setSb("tehlike_derecesi", e.target.value)}
            >
              <option>NORMAL</option>
              <option>AZ TEHLİKELİ</option>
              <option>TEHLİKELİ</option>
              <option>ÇOK TEHLİKELİ</option>
            </select>
          </div>
          <div>
            <label className="field-label">İş Kolunun Tehlike Sınıfı</label>
            <input
              className="field-input"
              value={sb.tehlike_sinifi ?? ""}
              onChange={(e) => setSb("tehlike_sinifi", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label text-red-700">
              Kısa Vadeli Sigorta Kolları Prim Oranı
            </label>
            <input
              className="field-input font-mono"
              value={sb.kvsp_orani ?? "2,25"}
              onChange={(e) => setSb("kvsp_orani", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="field-label">1. Fazla Mesai (%)</label>
            <input
              className="field-input font-mono"
              value={sb.fazla_mesai_1 ?? "50"}
              onChange={(e) => setSb("fazla_mesai_1", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">3. Fazla Mesai (%)</label>
            <input
              className="field-input font-mono"
              value={sb.fazla_mesai_3 ?? "50"}
              onChange={(e) => setSb("fazla_mesai_3", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Otomatik BES (E/H)</label>
            <select
              className="field-input"
              value={sb.otomatik_bes ?? "H"}
              onChange={(e) => setSb("otomatik_bes", e.target.value)}
            >
              <option value="H">H (Hayır)</option>
              <option value="E">E (Evet)</option>
            </select>
          </div>
          <div>
            <label className="field-label">6111 Teşvik (E/H)</label>
            <select
              className="field-input"
              value={sb.tesvik_6111 ?? "H"}
              onChange={(e) => setSb("tesvik_6111", e.target.value)}
            >
              <option value="H">H (Hayır)</option>
              <option value="E">E (Evet)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div>
            <label className="field-label">6645 Teşvik Süresi (Ay)</label>
            <input
              className="field-input"
              value={sb.tesvik_6645_ay ?? ""}
              onChange={(e) => setSb("tesvik_6645_ay", e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-[12px] cursor-pointer pb-1">
            <input
              type="checkbox"
              checked={!!sb.imalat_5510}
              onChange={(e) => setSb("imalat_5510", e.target.checked)}
            />
            İmalat yapan firma (5510 hesabı buna göre yapılsın)
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="field-label">Personel Girişinde Otomatik Kanun No</label>
            <input
              className="field-input"
              value={sb.varsayilan_kanun_no ?? ""}
              onChange={(e) => setSb("varsayilan_kanun_no", e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">6111/6645 Yararlanamıyorsa Yeni Kanun No</label>
            <input
              className="field-input"
              value={sb.yedek_kanun_no ?? ""}
              onChange={(e) => setSb("yedek_kanun_no", e.target.value)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
