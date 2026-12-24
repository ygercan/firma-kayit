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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {/* Sol Sütun */}
      <div className="space-y-3">
        <div className="section-card">
          <div className="section-title">Firma Bilgileri</div>
          <div className="space-y-2">
            <div>
              <label className="field-label">Firma Tanıtıcı Klasör Adı *</label>
              <input
                className="field-input font-medium"
                value={firm.tanitici_ad}
                onChange={(e) =>
                  onChange((p) => ({ ...p, tanitici_ad: e.target.value }))
                }
                placeholder="Örn: METACORE_PETROL_TİCARET_AŞ"
              />
            </div>
            <div>
              <label className="field-label">Firma Unvanı (Adı)</label>
              <input
                className="field-input"
                value={firm.unvan_ad}
                onChange={(e) =>
                  onChange((p) => ({ ...p, unvan_ad: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="field-label">Firma Unvanı (Soyadı)</label>
              <input
                className="field-input"
                value={firm.unvan_soyad}
                onChange={(e) =>
                  onChange((p) => ({ ...p, unvan_soyad: e.target.value }))
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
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
                <label className="field-label">Şube Unvanı</label>
                <input
                  className="field-input"
                  value={firm.sube_unvani}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, sube_unvani: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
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
              <div>
                <label className="field-label">Geçici Vergi Oranı (%)</label>
                <input
                  className="field-input"
                  value={fb.gecici_vergi_orani ?? "25"}
                  onChange={(e) => setFb("gecici_vergi_orani", e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Stok Envanter Bilgileri</label>
                <select
                  className="field-input"
                  value={fb.stok_envanter ?? ""}
                  onChange={(e) => setFb("stok_envanter", e.target.value)}
                >
                  <option value="">Seçiniz</option>
                  <option value="Sürekli">Sürekli Envanter</option>
                  <option value="Aralıklı">Aralıklı Envanter</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-1.5 text-[12px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!fb.muhasebeci_bilgilerini_yaz}
                  onChange={(e) =>
                    setFb("muhasebeci_bilgilerini_yaz", e.target.checked)
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                Muhasebeci Bilgilerini Beyannameye Yaz
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!fb.adi_ortaklik}
                  onChange={(e) => setFb("adi_ortaklik", e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Firma Adi Ortaklık mı
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-purple-700">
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

        <div className="section-card">
          <div className="section-title">Defter / Beyanname Bilgileri</div>
          <div className="flex flex-wrap gap-6 text-[12px]">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="defter_turu"
                checked={firm.defter_turu === "Genel Muhasebe"}
                onChange={() =>
                  onChange((p) => ({ ...p, defter_turu: "Genel Muhasebe" }))
                }
              />
              Genel Muhasebe
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="defter_turu"
                checked={firm.defter_turu === "İşletme Defteri"}
                onChange={() =>
                  onChange((p) => ({ ...p, defter_turu: "İşletme Defteri" }))
                }
              />
              İşletme Defteri
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={firm.e_defter}
                onChange={(e) =>
                  onChange((p) => ({ ...p, e_defter: e.target.checked }))
                }
              />
              E-Defter Mükellefi
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={firm.serbest_meslek}
                onChange={(e) =>
                  onChange((p) => ({ ...p, serbest_meslek: e.target.checked }))
                }
              />
              Serbest Meslek
            </label>
          </div>
        </div>
      </div>

      {/* Sağ Sütun: Adres ve İletişim */}
      <div className="section-card">
        <div className="section-title">Adres Bilgileri</div>
        <div className="space-y-2">
          <div>
            <label className="field-label">Adres</label>
            <input
              className="field-input"
              value={fb.adres ?? ""}
              onChange={(e) => setFb("adres", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="field-label">Mahalle / Köy</label>
              <input
                className="field-input"
                value={fb.mahalle_koy ?? ""}
                onChange={(e) => setFb("mahalle_koy", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Bulvar</label>
              <input
                className="field-input"
                value={fb.bulvar ?? ""}
                onChange={(e) => setFb("bulvar", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Cadde</label>
              <input
                className="field-input"
                value={fb.cadde ?? ""}
                onChange={(e) => setFb("cadde", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-5 gap-2">
            <div>
              <label className="field-label">Sokak</label>
              <input
                className="field-input"
                value={fb.sokak ?? ""}
                onChange={(e) => setFb("sokak", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Ada Parsel</label>
              <input
                className="field-input"
                value={fb.ada_parsel ?? ""}
                onChange={(e) => setFb("ada_parsel", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Dış Kapı No</label>
              <input
                className="field-input"
                value={fb.dis_kapi_no ?? ""}
                onChange={(e) => setFb("dis_kapi_no", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">İç Kapı No</label>
              <input
                className="field-input"
                value={fb.ic_kapi_no ?? ""}
                onChange={(e) => setFb("ic_kapi_no", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Posta Kodu</label>
              <input
                className="field-input"
                value={fb.posta_kodu ?? ""}
                onChange={(e) => setFb("posta_kodu", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="field-label">Semt</label>
              <input
                className="field-input"
                value={fb.semt ?? ""}
                onChange={(e) => setFb("semt", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">İlçe</label>
              <input
                className="field-input"
                value={fb.ilce ?? ""}
                onChange={(e) => setFb("ilce", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">İl</label>
              <input
                className="field-input"
                value={fb.il ?? ""}
                onChange={(e) => setFb("il", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="field-label">Adres No (UAVT)</label>
              <input
                className="field-input font-mono"
                value={fb.adres_no ?? ""}
                onChange={(e) => setFb("adres_no", e.target.value)}
              />
            </div>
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
              <label className="field-label">Telefon</label>
              <div className="flex gap-1 min-w-0">
                <input
                  className="field-input w-12 shrink-0"
                  placeholder="Alan"
                  value={fb.tel_alan ?? ""}
                  onChange={(e) => setFb("tel_alan", e.target.value)}
                />
                <input
                  className="field-input min-w-0 flex-1"
                  placeholder="Numara"
                  value={fb.tel_no ?? ""}
                  onChange={(e) => setFb("tel_no", e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="field-label">Telefon (Ev)</label>
              <input
                className="field-input"
                value={fb.tel_ev ?? ""}
                onChange={(e) => setFb("tel_ev", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Telefon (2)</label>
              <input
                className="field-input"
                value={fb.tel2 ?? ""}
                onChange={(e) => setFb("tel2", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Telefon (3)</label>
              <input
                className="field-input"
                value={fb.tel3 ?? ""}
                onChange={(e) => setFb("tel3", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="field-label">Fax (1)</label>
              <input
                className="field-input"
                value={fb.fax1 ?? ""}
                onChange={(e) => setFb("fax1", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Fax (2)</label>
              <input
                className="field-input"
                value={fb.fax2 ?? ""}
                onChange={(e) => setFb("fax2", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Cep (1)</label>
              <input
                className="field-input"
                value={fb.cep1 ?? ""}
                onChange={(e) => setFb("cep1", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Cep (2)</label>
              <input
                className="field-input"
                value={fb.cep2 ?? ""}
                onChange={(e) => setFb("cep2", e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="field-label">Adres 2</label>
            <input
              className="field-input"
              value={fb.adres2 ?? ""}
              onChange={(e) => setFb("adres2", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="field-label">Firma Web Adresi</label>
              <input
                className="field-input"
                value={fb.web ?? ""}
                onChange={(e) => setFb("web", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">e-Posta Adresi 2</label>
              <input
                className="field-input"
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
