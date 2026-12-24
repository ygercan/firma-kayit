import React from "react";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  onChange: (updater: (prev: FirmDetail) => FirmDetail) => void;
}

export const FaaliyetBilgileriTab: React.FC<Props> = ({ firm, onChange }) => {
  const fab = firm.faaliyet_bilgileri || {};

  const setFab = (key: string, value: any) => {
    onChange((prev) => ({
      ...prev,
      faaliyet_bilgileri: { ...prev.faaliyet_bilgileri, [key]: value },
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {/* Sol: Faaliyet Bilgileri */}
      <div className="section-card">
        <div className="section-title">Faaliyet Bilgileri</div>
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="field-label">Kuruluş Tarihi</label>
              <input
                type="date"
                className="field-input"
                value={fab.kurulus_tarihi ?? ""}
                onChange={(e) => setFab("kurulus_tarihi", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Terk Tarihi</label>
              <input
                type="date"
                className="field-input"
                value={fab.terk_tarihi ?? ""}
                onChange={(e) => setFab("terk_tarihi", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="field-label">Ana Faaliyet (NACE) Kodu</label>
              <input
                className="field-input font-mono"
                value={fab.nace_kodu ?? ""}
                onChange={(e) => setFab("nace_kodu", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Tehlike Sınıfı</label>
              <select
                className="field-input"
                value={fab.tehlike_sinifi ?? ""}
                onChange={(e) => setFab("tehlike_sinifi", e.target.value)}
              >
                <option value="">Seçiniz</option>
                <option value="Az Tehlikeli">Az Tehlikeli</option>
                <option value="Tehlikeli">Tehlikeli</option>
                <option value="Çok Tehlikeli">Çok Tehlikeli</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Faaliyet Adı</label>
            <textarea
              rows={2}
              className="field-input"
              value={fab.faaliyet_adi ?? ""}
              onChange={(e) => setFab("faaliyet_adi", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="field-label">Faaliyetin Niteliği</label>
              <select
                className="field-input"
                value={fab.faaliyet_niteligi ?? "Devamlı"}
                onChange={(e) => setFab("faaliyet_niteligi", e.target.value)}
              >
                <option>Devamlı</option>
                <option>Mevsimlik</option>
                <option>Geçici</option>
              </select>
            </div>
            <div>
              <label className="field-label">Tabi Olduğu Sektör</label>
              <input
                className="field-input"
                value={fab.sektor ?? ""}
                onChange={(e) => setFab("sektor", e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="field-label">Yapılan İşin Niteliği</label>
            <input
              className="field-input"
              value={fab.yapilan_is ?? ""}
              onChange={(e) => setFab("yapilan_is", e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">Çalışma ve Sosyal Güvenlik Bakanlığı İşkolu</label>
            <input
              className="field-input"
              value={fab.csgb_iskolu ?? ""}
              onChange={(e) => setFab("csgb_iskolu", e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">Şahıs ise Ticaret Unvanı</label>
            <input
              className="field-input"
              value={fab.sahis_ticaret_unvani ?? ""}
              onChange={(e) => setFab("sahis_ticaret_unvani", e.target.value)}
            />
          </div>

          <div className="space-y-1.5 pt-1 text-[12px]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!fab.kuyumcu}
                onChange={(e) => setFab("kuyumcu", e.target.checked)}
              />
              Faaliyet Alanı Kuyumcu (Enflasyon Muhasebesi İçin)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!fab.ciro_50m_ustu}
                onChange={(e) => setFab("ciro_50m_ustu", e.target.checked)}
              />
              Cirosu 50 Milyon ve Üstü Firma (Enflasyon Muhasebesi İçin)
            </label>
          </div>

          <div className="w-48 pt-1">
            <label className="field-label">Özel Hesap Dönemi Başlangıç (gg.aa)</label>
            <input
              className="field-input"
              placeholder="01.01"
              value={fab.ozel_hesap_baslangic ?? ""}
              onChange={(e) => setFab("ozel_hesap_baslangic", e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Sağ: Diğer Bilgiler */}
      <div className="section-card">
        <div className="section-title">Diğer Bilgiler</div>
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="field-label">Kayıtlı Old. Tic. Sicil Mem.</label>
              <input
                className="field-input"
                value={fab.tic_sicil_mem ?? ""}
                onChange={(e) => setFab("tic_sicil_mem", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Ticaret Sicil No</label>
              <input
                className="field-input font-mono"
                value={fab.tic_sicil_no ?? ""}
                onChange={(e) => setFab("tic_sicil_no", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Mersis No</label>
              <input
                className="field-input font-mono"
                value={fab.mersis_no ?? ""}
                onChange={(e) => setFab("mersis_no", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="field-label">İşyeri Türü</label>
              <select
                className="field-input"
                value={fab.isyeri_turu ?? "Merkez"}
                onChange={(e) => setFab("isyeri_turu", e.target.value)}
              >
                <option>Merkez</option>
                <option>Şube</option>
                <option>Depo</option>
                <option>Şantiye</option>
              </select>
            </div>
            <div>
              <label className="field-label">İşyeri Kodu</label>
              <input
                className="field-input font-mono"
                value={fab.isyeri_kodu ?? ""}
                onChange={(e) => setFab("isyeri_kodu", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">İşyeri Mülkiyet Durumu</label>
              <select
                className="field-input"
                value={fab.isyeri_mulkiyet ?? "Kira"}
                onChange={(e) => setFab("isyeri_mulkiyet", e.target.value)}
              >
                <option>Kira</option>
                <option>Mülk</option>
                <option>Diğer</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1 border-t border-slate-100">
            <div>
              <label className="field-label">Yetkili Adı Soyadı</label>
              <input
                className="field-input"
                value={fab.yetkili_ad_soyad ?? ""}
                onChange={(e) => setFab("yetkili_ad_soyad", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Yetkili T.C. Kimlik No</label>
              <input
                className="field-input font-mono"
                value={fab.yetkili_tckn ?? ""}
                onChange={(e) => setFab("yetkili_tckn", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Yetkili Vergi Kimlik No</label>
              <input
                className="field-input font-mono"
                value={fab.yetkili_vkn ?? ""}
                onChange={(e) => setFab("yetkili_vkn", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Bağlı Olduğu Oda Sic. No</label>
              <input
                className="field-input"
                value={fab.oda_sicil_no ?? ""}
                onChange={(e) => setFab("oda_sicil_no", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div>
              <label className="field-label">Taahhüt Edilen Sermaye</label>
              <input
                className="field-input font-mono text-right"
                value={fab.taahhut_sermaye ?? ""}
                onChange={(e) => setFab("taahhut_sermaye", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Ödenen Sermaye</label>
              <input
                className="field-input font-mono text-right"
                value={fab.odenen_sermaye ?? ""}
                onChange={(e) => setFab("odenen_sermaye", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Çevre Temizlik Vergi No</label>
              <input
                className="field-input"
                value={fab.ctv_no ?? ""}
                onChange={(e) => setFab("ctv_no", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Bld. İlan Reklam Vergi No</label>
              <input
                className="field-input"
                value={fab.ilan_reklam_no ?? ""}
                onChange={(e) => setFab("ilan_reklam_no", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div>
              <label className="field-label">Kobi</label>
              <input
                className="field-input"
                value={fab.kobi ?? ""}
                onChange={(e) => setFab("kobi", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Kobi Tarihi</label>
              <input
                type="date"
                className="field-input"
                value={fab.kobi_tarihi ?? ""}
                onChange={(e) => setFab("kobi_tarihi", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Eydep</label>
              <input
                className="field-input"
                value={fab.eydep ?? ""}
                onChange={(e) => setFab("eydep", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Eydep Tarihi</label>
              <input
                type="date"
                className="field-input"
                value={fab.eydep_tarihi ?? ""}
                onChange={(e) => setFab("eydep_tarihi", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div>
              <label className="field-label">Tic. Sicili Gaz. Tarihi</label>
              <input
                type="date"
                className="field-input"
                value={fab.tsg_tarihi ?? ""}
                onChange={(e) => setFab("tsg_tarihi", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">TSG Sayfa No</label>
              <input
                className="field-input"
                value={fab.tsg_sayfa ?? ""}
                onChange={(e) => setFab("tsg_sayfa", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Tic. Sicili Gazete No</label>
              <input
                className="field-input"
                value={fab.tsg_no ?? ""}
                onChange={(e) => setFab("tsg_no", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Sayıştay Kurum Kodu</label>
              <input
                className="field-input"
                value={fab.sayistay_kodu ?? ""}
                onChange={(e) => setFab("sayistay_kodu", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="field-label">Meslek Teşekkülü Adı</label>
              <input
                className="field-input"
                value={fab.meslek_tesekkulu_adi ?? ""}
                onChange={(e) => setFab("meslek_tesekkulu_adi", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Meslek Teşekkülü No</label>
              <input
                className="field-input"
                value={fab.meslek_tesekkulu_no ?? ""}
                onChange={(e) => setFab("meslek_tesekkulu_no", e.target.value)}
              />
            </div>
            <div>
              <label className="field-label text-teal-700">KDV1/KDV2 VD Kodu</label>
              <input
                className="field-input font-mono"
                value={fab.kdv_vd_kodu ?? ""}
                onChange={(e) => setFab("kdv_vd_kodu", e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
