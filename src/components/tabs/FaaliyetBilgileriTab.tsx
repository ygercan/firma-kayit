import React from "react";
import { CopyButton } from "../CopyButton";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  onChange: (updater: (prev: FirmDetail) => FirmDetail) => void;
  onCopied?: (msg: string) => void;
}

export const FaaliyetBilgileriTab: React.FC<Props> = ({ firm, onChange, onCopied }) => {
  const fab = firm.faaliyet_bilgileri || {};

  const setFab = (key: string, value: any) => {
    onChange((prev) => ({
      ...prev,
      faaliyet_bilgileri: { ...prev.faaliyet_bilgileri, [key]: value },
    }));
  };

  return (
    <section className="hairline-group">
      <div className="section-title">Faaliyet &amp; Ticaret Sicil Bilgileri</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3">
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
        <div>
          <label className="field-label">Ticaret Sicil No</label>
          <div className="flex items-center gap-1">
            <input
              className="field-input font-mono flex-1 min-w-0"
              value={fab.tic_sicil_no ?? ""}
              onChange={(e) => setFab("tic_sicil_no", e.target.value)}
            />
            <CopyButton value={fab.tic_sicil_no ?? ""} label="Ticaret Sicil No" onCopied={onCopied} />
          </div>
        </div>
        <div>
          <label className="field-label">Mersis No</label>
          <div className="flex items-center gap-1">
            <input
              className="field-input font-mono flex-1 min-w-0"
              value={fab.mersis_no ?? ""}
              onChange={(e) => setFab("mersis_no", e.target.value)}
            />
            <CopyButton value={fab.mersis_no ?? ""} label="Mersis No" onCopied={onCopied} />
          </div>
        </div>
        <div>
          <label className="field-label">Ticaret Sicil Müdürlüğü</label>
          <input
            className="field-input"
            value={fab.tic_sicil_mem ?? ""}
            onChange={(e) => setFab("tic_sicil_mem", e.target.value)}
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
        <div>
          <label className="field-label">İşyeri Türü / Mülkiyet</label>
          <div className="grid grid-cols-2 gap-1.5">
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
          <label className="field-label">İşyeri Kodu</label>
          <input
            className="field-input font-mono"
            value={fab.isyeri_kodu ?? ""}
            onChange={(e) => setFab("isyeri_kodu", e.target.value)}
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="field-label">Faaliyet Adı</label>
          <textarea
            rows={2}
            className="field-input"
            value={fab.faaliyet_adi ?? ""}
            onChange={(e) => setFab("faaliyet_adi", e.target.value)}
          />
        </div>
      </div>
    </section>
  );
};
