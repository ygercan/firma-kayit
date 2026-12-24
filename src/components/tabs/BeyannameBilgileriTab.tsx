import React from "react";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  onChange: (updater: (prev: FirmDetail) => FirmDetail) => void;
}

const PersonSection: React.FC<{
  title: string;
  data: Record<string, string>;
  onUpdate: (key: string, val: string) => void;
  surnameLabel?: string;
  nameLabel?: string;
  footerNote?: string;
}> = ({
  title,
  data,
  onUpdate,
  surnameLabel = "Soyadı",
  nameLabel = "Adı",
  footerNote,
}) => (
  <div className="section-card">
    <div className="section-title">{title}</div>
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="field-label">TC Kimlik No</label>
          <input
            className="field-input font-mono"
            value={data.tckn ?? ""}
            onChange={(e) => onUpdate("tckn", e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Vergi No</label>
          <input
            className="field-input font-mono"
            value={data.vkn ?? ""}
            onChange={(e) => onUpdate("vkn", e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Ticaret Sicil No</label>
          <input
            className="field-input font-mono"
            value={data.tic_sicil_no ?? ""}
            onChange={(e) => onUpdate("tic_sicil_no", e.target.value)}
          />
        </div>
      </div>
      <div>
        <label className="field-label">{surnameLabel}</label>
        <input
          className="field-input"
          value={data.soyadi ?? ""}
          onChange={(e) => onUpdate("soyadi", e.target.value)}
        />
      </div>
      <div>
        <label className="field-label">{nameLabel}</label>
        <input
          className="field-input"
          value={data.adi ?? ""}
          onChange={(e) => onUpdate("adi", e.target.value)}
        />
      </div>
      <div className="grid grid-cols-12 gap-2">
        <div className="col-span-5">
          <label className="field-label">Telefon No</label>
          <div className="flex gap-1">
            <input
              className="field-input w-14"
              placeholder="Alan"
              value={data.tel_alan ?? ""}
              onChange={(e) => onUpdate("tel_alan", e.target.value)}
            />
            <input
              className="field-input flex-1"
              value={data.tel_no ?? ""}
              onChange={(e) => onUpdate("tel_no", e.target.value)}
            />
          </div>
        </div>
        <div className="col-span-7">
          <label className="field-label">E-Posta Adresi</label>
          <input
            className="field-input"
            type="email"
            value={data.eposta ?? ""}
            onChange={(e) => onUpdate("eposta", e.target.value)}
          />
        </div>
      </div>
      {footerNote && <p className="text-[11px] text-slate-500 pt-1">{footerNote}</p>}
    </div>
  </div>
);

export const BeyannameBilgileriTab: React.FC<Props> = ({ firm, onChange }) => {
  const bb = firm.beyanname_bilgileri || {};

  const setSifat = (sifat: string) => {
    onChange((prev) => ({
      ...prev,
      beyanname_bilgileri: { ...prev.beyanname_bilgileri, sifat },
    }));
  };

  const setGroup = (group: string, key: string, val: string) => {
    onChange((prev) => ({
      ...prev,
      beyanname_bilgileri: {
        ...prev.beyanname_bilgileri,
        [group]: {
          ...(prev.beyanname_bilgileri?.[group] || {}),
          [key]: val,
        },
      },
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <div className="section-card flex flex-col justify-between">
        <div>
          <div className="section-title">Beyannamenin Hangi Sıfatla Verildiği</div>
          <div className="flex flex-wrap gap-5 py-3 text-[12px]">
            {["Mükellef", "Mirasçı", "Kanuni Temsilci"].map((opt) => (
              <label key={opt} className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="beyanname_sifat"
                  checked={(bb.sifat || "Mükellef") === opt}
                  onChange={() => setSifat(opt)}
                />
                {opt}
              </label>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-emerald-700 font-medium">
          Beyanname Yazdırma / E-Beyanname Gönderimi İçin Bilgiler
        </p>
      </div>

      <PersonSection
        title="Beyannameyi Düzenleyene Ait Bilgiler"
        data={bb.duzenleyen || {}}
        onUpdate={(k, v) => setGroup("duzenleyen", k, v)}
      />

      <PersonSection
        title="YMM Bilgileri"
        data={bb.ymm || {}}
        onUpdate={(k, v) => setGroup("ymm", k, v)}
      />

      <PersonSection
        title="Mirasçı Bilgileri"
        data={bb.mirasci || {}}
        onUpdate={(k, v) => setGroup("mirasci", k, v)}
        surnameLabel="Soyadı (Unvanı)"
        nameLabel="Adı (Unvanın Devamı)"
      />

      <PersonSection
        title="Kanuni Temsilci Bilgileri"
        data={bb.kanuni_temsilci || {}}
        onUpdate={(k, v) => setGroup("kanuni_temsilci", k, v)}
        surnameLabel="Soyadı (Unvanı)"
        nameLabel="Adı (Unvanın Devamı)"
      />

      <PersonSection
        title="Beyannameyi Gönderen Bilgileri"
        data={bb.gonderen || {}}
        onUpdate={(k, v) => setGroup("gonderen", k, v)}
        footerNote="Ayarlar bölümündeki muhasebeci bilgilerinden farklı ise doldurulacaktır."
      />
    </div>
  );
};
