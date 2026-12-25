import React, { useRef } from "react";
import { CopyButton } from "../CopyButton";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  editMode?: boolean;
  onChange: (updater: (prev: FirmDetail) => FirmDetail) => void;
  onCopied?: (msg: string) => void;
}

const SGK_SEGMENTS = [
  { key: "m", label: "M", max: 1, widthClass: "w-9" },
  { key: "is_kolu_kod", label: "İş Kolu", max: 4, widthClass: "w-16" },
  { key: "yeni", label: "Yeni", max: 2, widthClass: "w-11" },
  { key: "eski", label: "Eski", max: 2, widthClass: "w-11" },
  { key: "isyeri_sira_no", label: "Sıra No", max: 7, widthClass: "w-24" },
  { key: "il_kodu", label: "İl", max: 3, widthClass: "w-12" },
  { key: "ilce_kodu", label: "İlçe", max: 2, widthClass: "w-11", sepAfter: "-" },
  { key: "kontrol_no", label: "Knt", max: 2, widthClass: "w-11" },
  { key: "araci_kodu", label: "Aracı", max: 3, widthClass: "w-14" },
];

export const SgkIskurTab: React.FC<Props> = ({
  firm,
  editMode = false,
  onChange,
  onCopied,
}) => {
  const sb = firm.sgk_iskur_bilgileri || {};
  const boxRefs = useRef<(HTMLInputElement | null)[]>([]);

  const setSb = (key: string, value: any) => {
    onChange((prev) => ({
      ...prev,
      sgk_iskur_bilgileri: { ...prev.sgk_iskur_bilgileri, [key]: value },
    }));
  };

  const hasSgkNo = Boolean(sb.m || sb.is_kolu_kod || sb.isyeri_sira_no);
  const formattedDisplay = hasSgkNo
    ? `${sb.m || "_"} ${sb.is_kolu_kod || "____"} ${sb.yeni || "__"} ${sb.eski || "__"} ${sb.isyeri_sira_no || "_______"} ${sb.il_kodu || "___"} ${sb.ilce_kodu || "__"}-${sb.kontrol_no || "__"} ${sb.araci_kodu || "___"}`
    : "";
  const compactCopyValue = hasSgkNo
    ? `${sb.m || ""}${sb.is_kolu_kod || ""}${sb.yeni || ""}${sb.eski || ""}${sb.isyeri_sira_no || ""}${sb.il_kodu || ""}${sb.ilce_kodu || ""}${sb.kontrol_no || ""}${sb.araci_kodu || ""}`.replace(/\D/g, "")
    : "";

  return (
    <div className="space-y-4">
      <div className="section-title">SGK İşyeri Bilgileri</div>

      {/* SGK İşyeri Sicil No: Düzenlemede 9 kutu auto-advance, salt okunurda düz + bitişik kopyala */}
      <div>
        <label className="field-label">SGK İşyeri Sicil No</label>
        {editMode ? (
          <div className="flex flex-wrap items-end gap-1.5 pt-0.5">
            {SGK_SEGMENTS.map((seg, idx) => (
              <div key={seg.key} className="flex flex-col items-center gap-0.5">
                <span className="text-[10px]" style={{ color: "var(--lg-text-soft)" }}>
                  {seg.label}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={(el) => {
                      boxRefs.current[idx] = el;
                    }}
                    inputMode="numeric"
                    maxLength={seg.max}
                    className={`sgk-box ${seg.widthClass}`}
                    value={sb[seg.key] ?? ""}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, "").slice(0, seg.max);
                      setSb(seg.key, clean);
                      if (clean.length === seg.max && boxRefs.current[idx + 1]) {
                        boxRefs.current[idx + 1]?.focus();
                        boxRefs.current[idx + 1]?.select();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Backspace" && !(sb[seg.key] ?? "") && boxRefs.current[idx - 1]) {
                        boxRefs.current[idx - 1]?.focus();
                      }
                    }}
                  />
                  {seg.sepAfter && (
                    <span className="font-mono font-bold" style={{ color: "var(--lg-text-soft)" }}>
                      {seg.sepAfter}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap py-0.5">
            <span className="font-mono text-[14px] font-semibold tracking-wide">
              {formattedDisplay || "Tanımlanmamış"}
            </span>
            {compactCopyValue && (
              <CopyButton
                value={compactCopyValue}
                label="SGK Sicil No (bitişik)"
                onCopied={onCopied}
              />
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-3">
        <div>
          <label className="field-label">SGK Dosya Açılış Tarihi</label>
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
        <div>
          <label className="field-label">Tehlike Derecesi</label>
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
          <label className="field-label">KVSP Prim Oranı (%)</label>
          <input
            className="field-input font-mono"
            value={sb.kvsp_orani ?? "2,25"}
            onChange={(e) => setSb("kvsp_orani", e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3">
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-3 items-end">
        <div>
          <label className="field-label">6645 Teşvik Süresi (Ay)</label>
          <input
            className="field-input"
            value={sb.tesvik_6645_ay ?? ""}
            onChange={(e) => setSb("tesvik_6645_ay", e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Otomatik Kanun No</label>
          <input
            className="field-input font-mono"
            value={sb.varsayilan_kanun_no ?? ""}
            onChange={(e) => setSb("varsayilan_kanun_no", e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Yedek Kanun No</label>
          <input
            className="field-input font-mono"
            value={sb.yedek_kanun_no ?? ""}
            onChange={(e) => setSb("yedek_kanun_no", e.target.value)}
          />
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-[12px] cursor-pointer">
        <input
          type="checkbox"
          checked={!!sb.imalat_5510}
          onChange={(e) => setSb("imalat_5510", e.target.checked)}
        />
        İmalat yapan firma (5510 hesabı buna göre yapılsın)
      </label>
    </div>
  );
};
