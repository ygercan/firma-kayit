import React from "react";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  onChange: (updater: (prev: FirmDetail) => FirmDetail) => void;
}

export const FirmaBilgileriTab: React.FC<Props> = ({ firm, onChange }) => {
  const fb = firm.firma_bilgileri || {};

  const setFb = (key: string, value: any) => {
    onChange((prev) => ({
      ...prev,
      firma_bilgileri: { ...prev.firma_bilgileri, [key]: value },
    }));
  };

  const syncTitle = (nextAd: string, nextSoyad: string) => {
    const combined = `${nextAd} ${nextSoyad}`.trim();
    onChange((prev) => ({
      ...prev,
      unvan_ad: nextAd,
      unvan_soyad: nextSoyad,
      tanitici_ad: prev.tanitici_ad || combined,
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {/* Sol Sütun */}
      <div className="space-y-3">
        <div className="section-card">
          <div className="section-title">Firma Bilgileri</div>
          <div className="space-y-2.5">
            <div>
              <label className="field-label">Firma Unvanı (Adı)</label>
              <input
                className="field-input font-medium"
                value={firm.unvan_ad}
                onChange={(e) => syncTitle(e.target.value, firm.unvan_soyad)}
              />
            </div>
            <div>
              <label className="field-label">Firma Unvanı (Soyadı)</label>
              <input
                className="field-input"
                value={firm.unvan_soyad}
                onChange={(e) => syncTitle(firm.unvan_ad, e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="field-label">Şube Adı</label>
                <input
                  className="field-input"
                  value={firm.sube_adi}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, sube_adi: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="field-label">Mükellefiyet Türü</label>
                <select
                  className="field-input"
                  value={firm.mukellefiyet_turu}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, mukellefiyet_turu: e.target.value }))
                  }
                >
                  <option>Anonim Şirket</option>
                  <option>Limited Şirket</option>
                  <option>Şahıs İşletmesi</option>
                  <option>Adi Ortaklık</option>
                  <option>İş Ortaklığı</option>
                  <option>Kooperatif</option>
                  <option>Dernek / Vakıf</option>
                </select>
              </div>
            </div>

            <div className="pt-1 text-[12px]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-purple-700">
                <input
                  type="checkbox"
                  checked={firm.aktif}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, aktif: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-purple-600"
                />
                Aktif
              </label>
            </div>
          </div>
        </div>

        <div className="section-card">
          <div className="section-title">Vergi Dairesi Bilgileri</div>
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-5">
              <label className="field-label">Vergi Dairesi</label>
              <input
                className="field-input"
                value={fb.vergi_dairesi ?? ""}
                onChange={(e) => setFb("vergi_dairesi", e.target.value)}
              />
            </div>
            <div className="col-span-2">
              <label className="field-label">V.D. Kodu</label>
              <input
                className="field-input font-mono"
                value={fb.vd_kodu ?? ""}
                onChange={(e) => setFb("vd_kodu", e.target.value)}
              />
            </div>
            <div className="col-span-3">
              <label className="field-label">Vergi Numarası</label>
              <input
                className="field-input font-mono"
                value={firm.vkn}
                onChange={(e) =>
                  onChange((p) => ({ ...p, vkn: e.target.value }))
                }
              />
            </div>
            <div className="col-span-2">
              <label className="field-label">Şahıs T.C. No</label>
              <input
                className="field-input font-mono"
                value={firm.tckn}
                onChange={(e) =>
                  onChange((p) => ({ ...p, tckn: e.target.value }))
                }
              />
            </div>
          </div>
        </div>
      </div>

      {/* Sağ Sütun: Adres ve İletişim Bilgileri */}
      <div className="section-card">
        <div className="section-title">Adres ve İletişim Bilgileri</div>
        <div className="space-y-2.5">
          <div>
            <label className="field-label">Adres</label>
            <textarea
              rows={2}
              className="field-input"
              value={fb.adres ?? ""}
              onChange={(e) => setFb("adres", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="field-label">Adres No (UAVT)</label>
              <input
                className="field-input font-mono"
                value={fb.adres_no ?? ""}
                onChange={(e) => setFb("adres_no", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Telefon</label>
              <input
                className="field-input font-mono"
                placeholder="Örn: 0312 123 45 67"
                value={
                  fb.tel_alan
                    ? `${fb.tel_alan} ${fb.tel_no ?? ""}`.trim()
                    : fb.tel_no ?? ""
                }
                onChange={(e) => {
                  const val = e.target.value;
                  onChange((prev) => ({
                    ...prev,
                    firma_bilgileri: {
                      ...prev.firma_bilgileri,
                      tel_alan: "",
                      tel_no: val,
                    },
                  }));
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="field-label">Telefon (2)</label>
              <input
                className="field-input font-mono"
                value={fb.tel2 ?? ""}
                onChange={(e) => setFb("tel2", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Cep (1)</label>
              <input
                className="field-input font-mono"
                value={fb.cep1 ?? ""}
                onChange={(e) => setFb("cep1", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="field-label">e-Posta Adresi</label>
              <input
                className="field-input"
                type="email"
                value={fb.eposta ?? ""}
                onChange={(e) => setFb("eposta", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">e-Posta Adresi 2</label>
              <input
                className="field-input"
                type="email"
                value={fb.eposta2 ?? ""}
                onChange={(e) => setFb("eposta2", e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="field-label">KEP Adresi (Kayıtlı Elektronik Posta)</label>
            <input
              className="field-input"
              value={fb.kep ?? ""}
              onChange={(e) => setFb("kep", e.target.value)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
