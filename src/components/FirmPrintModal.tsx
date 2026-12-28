import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { api } from "../lib/api";
import { PORTALS } from "../lib/portals";
import type { FirmDetail, PortalCredential } from "../types/firm";

interface FirmPrintModalProps {
  open: boolean;
  firm: FirmDetail | null;
  onClose: () => void;
}

function fmt(val: unknown): string {
  if (val === null || val === undefined) return "—";
  const s = String(val).trim();
  return s || "—";
}

function hasAnyValue(obj: Record<string, any>, keys: string[]): boolean {
  return keys.some((k) => {
    const v = obj[k];
    return v !== null && v !== undefined && String(v).trim() !== "";
  });
}

function formatSgkNo(sb: Record<string, any>): string {
  const parts = [
    sb.m,
    sb.is_kolu_kod,
    sb.yeni,
    sb.eski,
    sb.isyeri_sira_no,
    sb.il_kodu,
    sb.ilce_kodu,
    sb.kontrol_no,
    sb.araci_kodu,
  ]
    .map((p) => String(p ?? "").trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : "—";
}

const Field: React.FC<{ label: string; value: unknown; mono?: boolean; span2?: boolean }> = ({
  label,
  value,
  mono,
  span2,
}) => (
  <div className={span2 ? "col-span-2" : ""}>
    <div className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
      {label}
    </div>
    <div className={`text-[11.5px] text-slate-900 break-words ${mono ? "font-mono" : "font-medium"}`}>
      {fmt(value)}
    </div>
  </div>
);

export const FirmPrintModal: React.FC<FirmPrintModalProps> = ({ open, firm, onClose }) => {
  const [includeNotes, setIncludeNotes] = useState(false);
  const [includePortals, setIncludePortals] = useState(false);
  const [portals, setPortals] = useState<PortalCredential[]>([]);
  const [loadingPortals, setLoadingPortals] = useState(false);
  const [portalError, setPortalError] = useState("");

  useEffect(() => {
    if (!open || !firm || !includePortals) {
      setPortals([]);
      setPortalError("");
      return;
    }
    let cancelled = false;
    setLoadingPortals(true);
    setPortalError("");
    api
      .listPortals(firm.id)
      .then((list) => {
        if (!cancelled) setPortals(list);
      })
      .catch((err: any) => {
        if (!cancelled) setPortalError(err?.message || "Portal bilgileri yüklenemedi.");
      })
      .finally(() => {
        if (!cancelled) setLoadingPortals(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, firm, includePortals]);

  if (!open || !firm) return null;

  const fb = firm.firma_bilgileri || {};
  const fab = firm.faaliyet_bilgileri || {};
  const sb = firm.sgk_iskur_bilgileri || {};
  const fullTitle =
    [firm.unvan_ad, firm.unvan_soyad].filter(Boolean).join(" ").trim() || firm.tanitici_ad;
  const telefon =
    [fb.tel_alan, fb.tel_no].filter((x) => String(x || "").trim()).join(" ") || fb.cep1 || "";
  const showSgk =
    formatSgkNo(sb) !== "—" ||
    hasAnyValue(sb, ["varsayilan_kanun_no", "sgk_acilis_tarihi", "sgk_bolge_mud"]);
  const portalName = (key: string) =>
    PORTALS.find((p) => p.key === key)?.name || key;
  const printedAt = new Date().toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const handlePrint = () => {
    window.print();
  };

  return createPortal(
    <div
      id="firm-print-backdrop"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4"
      style={{ background: "var(--lg-backdrop)", backdropFilter: "blur(6px)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[860px] max-h-[92vh] flex flex-col gap-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Üst kontrol çubuğu — yazdırmada gizlenir */}
        <div className="no-print glass-card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeNotes}
                onChange={(e) => setIncludeNotes(e.target.checked)}
                className="accent-blue-600"
              />
              <span>Notları dahil et</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePortals}
                onChange={(e) => setIncludePortals(e.target.checked)}
                className="accent-amber-600"
              />
              <span className="font-medium text-amber-700">Portal şifrelerini dahil et</span>
            </label>
            {loadingPortals && (
              <span className="text-[11px]" style={{ color: "var(--lg-text-soft)" }}>
                Şifreler yükleniyor...
              </span>
            )}
            {portalError && (
              <span className="text-[11px] text-red-600">{portalError}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={loadingPortals}
              className="glass-primary flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-semibold"
            >
              <Printer className="h-3.5 w-3.5" />
              Yazdır / PDF Kaydet
            </button>
            <button type="button" onClick={onClose} className="glass-btn p-1.5" title="Kapat">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Beyaz A4 önizleme ve çıktı alanı */}
        <div className="flex-1 overflow-y-auto rounded-[12px] shadow-xl bg-white">
          <article id="firm-print-sheet" className="bg-white text-slate-900 p-8 sm:p-10 space-y-5">
            {/* Başlık: Sadece Firma Ünvanı & Temel Bilgiler */}
            <header className="border-b-2 border-slate-900 pb-3 flex items-start justify-between gap-4">
              <div>
                <h1 className="text-[19px] font-bold leading-tight text-slate-950">
                  {fullTitle}
                </h1>
                {firm.tanitici_ad && firm.tanitici_ad !== fullTitle && (
                  <div className="text-[11.5px] text-slate-600 mt-0.5">
                    Tanıtıcı Ad: {firm.tanitici_ad}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-slate-800">
                    {firm.mukellefiyet_turu}
                  </span>
                  <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-slate-800">
                    {firm.defter_turu}
                  </span>
                  {firm.e_defter && (
                    <span className="rounded border border-blue-300 bg-blue-50 px-2 py-0.5 text-blue-800">
                      E-Defter
                    </span>
                  )}
                  <span
                    className={`rounded border px-2 py-0.5 ${
                      firm.aktif
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-red-300 bg-red-50 text-red-800"
                    }`}
                  >
                    {firm.aktif ? "Aktif" : "Pasif"}
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0 text-[10px] text-slate-500">
                <div>Döküm Tarihi</div>
                <div className="font-semibold text-slate-800 text-[11px]">{printedAt}</div>
                <div className="mt-1">Şube: <span className="font-semibold text-slate-800">{firm.sube_adi || "MERKEZ"}</span></div>
              </div>
            </header>

            {/* Temel Kimlik & İletişim */}
            <section className="space-y-2 print-break-inside-avoid">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                Temel Kimlik ve İletişim Bilgileri
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                <Field label="Vergi Kimlik No (VKN)" value={firm.vkn} mono />
                <Field label="T.C. Kimlik No (TCKN)" value={firm.tckn} mono />
                <Field
                  label="Vergi Dairesi"
                  value={
                    fb.vergi_dairesi
                      ? `${fb.vergi_dairesi}${fb.vd_kodu ? ` (${fb.vd_kodu})` : ""}`
                      : fb.vd_kodu
                  }
                />
                <Field label="Telefon" value={telefon} mono />
                <Field label="E-Posta" value={fb.eposta} />
                <Field label="KEP Adresi" value={fb.kep} />
                <Field label="Adres" value={fb.adres} span2 />
                <Field label="Adres Kodu (UAVT)" value={fb.adres_no} mono />
              </div>
            </section>

            {/* Faaliyet & Sicil */}
            <section className="space-y-2 print-break-inside-avoid">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                Faaliyet ve Ticaret Sicil Bilgileri
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                <Field label="NACE Kodu" value={fab.nace_kodu} mono />
                <Field label="Faaliyet Konusu" value={fab.faaliyet_adi} span2 />
                <Field label="Ticaret Sicil Memurluğu" value={fab.tic_sicil_mem} />
                <Field label="Ticaret Sicil No" value={fab.tic_sicil_no} mono />
                <Field label="MERSİS No" value={fab.mersis_no} mono />
                <Field label="Oda Sicil No" value={fab.oda_sicil_no} mono />
                <Field label="Kuruluş / İşe Başlama" value={fab.kurulus_tarihi} />
                <Field
                  label="Sermaye (Taahhüt / Ödenen)"
                  value={
                    fab.taahhut_sermaye || fab.odenen_sermaye
                      ? `${fmt(fab.taahhut_sermaye)} / ${fmt(fab.odenen_sermaye)}`
                      : ""
                  }
                />
              </div>
            </section>

            {/* SGK & İŞKUR */}
            {showSgk && (
              <section className="space-y-2 print-break-inside-avoid">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                  SGK ve İŞKUR Bilgileri
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                  <Field label="SGK Sicil No" value={formatSgkNo(sb)} mono span2 />
                  <Field label="Açılış Tarihi" value={sb.sgk_acilis_tarihi} />
                  <Field label="Varsayılan Kanun No" value={sb.varsayilan_kanun_no} mono />
                  <Field label="Tehlike Derecesi / KVSP" value={`${fmt(sb.tehlike_derecesi)} / ${fmt(sb.kvsp_orani)}`} />
                  <Field label="SGK Bölge Müdürlüğü" value={sb.sgk_bolge_mud} />
                </div>
              </section>
            )}

            {/* Ortaklar */}
            {firm.partners.length > 0 && (
              <section className="space-y-2 print-break-inside-avoid">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                  Ortaklar ({firm.partners.length})
                </h2>
                <table className="w-full text-left border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1 pr-2 font-semibold">Tip</th>
                      <th className="py-1 pr-2 font-semibold">Ad Soyad / Ünvan</th>
                      <th className="py-1 pr-2 font-semibold">TCKN / VKN</th>
                      <th className="py-1 pr-2 font-semibold">Pay Oranı</th>
                      <th className="py-1 font-semibold">Pay Tutarı</th>
                    </tr>
                  </thead>
                  <tbody>
                    {firm.partners.map((p) => (
                      <tr key={p.id} className="border-b border-slate-200 last:border-b-0">
                        <td className="py-1 pr-2">{p.ortak_tipi || "Şahıs"}</td>
                        <td className="py-1 pr-2 font-medium">{p.ad_soyad}</td>
                        <td className="py-1 pr-2 font-mono">{fmt(p.tckn_vkn)}</td>
                        <td className="py-1 pr-2">{fmt(p.pay_orani)}</td>
                        <td className="py-1">{fmt(p.pay_tutari)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Yetkililer */}
            {firm.officials.length > 0 && (
              <section className="space-y-2 print-break-inside-avoid">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                  Yetkililer ({firm.officials.length})
                </h2>
                <table className="w-full text-left border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1 pr-2 font-semibold">Ad Soyad</th>
                      <th className="py-1 pr-2 font-semibold">TCKN</th>
                      <th className="py-1 pr-2 font-semibold">Görev</th>
                      <th className="py-1 pr-2 font-semibold">Yetki Şekli</th>
                      <th className="py-1 font-semibold">Bitiş Tarihi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {firm.officials.map((o) => (
                      <tr key={o.id} className="border-b border-slate-200 last:border-b-0">
                        <td className="py-1 pr-2 font-medium">{o.ad_soyad}</td>
                        <td className="py-1 pr-2 font-mono">{fmt(o.tckn)}</td>
                        <td className="py-1 pr-2">{fmt(o.gorev)}</td>
                        <td className="py-1 pr-2">{fmt(o.yetki_sekli)}</td>
                        <td className="py-1">{fmt(o.bitis_tarihi)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Banka Hesapları */}
            {firm.bank_accounts.length > 0 && (
              <section className="space-y-2 print-break-inside-avoid">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                  Banka Hesapları ({firm.bank_accounts.length})
                </h2>
                <table className="w-full text-left border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1 pr-2 font-semibold">Banka</th>
                      <th className="py-1 pr-2 font-semibold">Şube</th>
                      <th className="py-1 pr-2 font-semibold">IBAN</th>
                      <th className="py-1 font-semibold">Birim</th>
                    </tr>
                  </thead>
                  <tbody>
                    {firm.bank_accounts.map((b) => (
                      <tr key={b.id} className="border-b border-slate-200 last:border-b-0">
                        <td className="py-1 pr-2 font-medium">{b.banka_adi}</td>
                        <td className="py-1 pr-2">{fmt(b.sube_adi)}</td>
                        <td className="py-1 pr-2 font-mono">{fmt(b.iban)}</td>
                        <td className="py-1">{fmt(b.para_birimi)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Taşeronlar */}
            {firm.subcontractors.length > 0 && (
              <section className="space-y-2 print-break-inside-avoid">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                  Taşeronlar ({firm.subcontractors.length})
                </h2>
                <table className="w-full text-left border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1 pr-2 font-semibold">Ünvan</th>
                      <th className="py-1 pr-2 font-semibold">VKN / TCKN</th>
                      <th className="py-1 pr-2 font-semibold">Kurum Tipi</th>
                      <th className="py-1 font-semibold">Sözleşme Tarihi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {firm.subcontractors.map((s) => (
                      <tr key={s.id} className="border-b border-slate-200 last:border-b-0">
                        <td className="py-1 pr-2 font-medium">{s.unvan}</td>
                        <td className="py-1 pr-2 font-mono">{fmt(s.vkn_tckn)}</td>
                        <td className="py-1 pr-2">{fmt(s.kurum_tipi)}</td>
                        <td className="py-1">{fmt(s.sozlesme_tarihi)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Opsiyonel: Notlar */}
            {includeNotes && firm.notes.length > 0 && (
              <section className="space-y-2 print-break-inside-avoid">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1">
                  Notlar ({firm.notes.length})
                </h2>
                <div className="space-y-2">
                  {firm.notes.map((n) => (
                    <div key={n.id} className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px]">
                      <div className="font-semibold text-slate-800">{n.baslik}</div>
                      <div className="text-slate-700 whitespace-pre-wrap mt-0.5">{n.icerik}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Opsiyonel: Portal Şifreleri (varsayılan kapalı) */}
            {includePortals && portals.length > 0 && (
              <section className="space-y-2 print-break-inside-avoid">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-amber-800 border-b border-amber-300 pb-1">
                  Portal Giriş Bilgileri (Gizli)
                </h2>
                <table className="w-full text-left border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1 pr-2 font-semibold">Portal</th>
                      <th className="py-1 pr-2 font-semibold">Kullanıcı Adı</th>
                      <th className="py-1 pr-2 font-semibold">İşyeri Kodu</th>
                      <th className="py-1 pr-2 font-semibold">Sistem Şifresi</th>
                      <th className="py-1 font-semibold">İşyeri Şifresi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {portals.map((p) => (
                      <tr key={p.id} className="border-b border-slate-200 last:border-b-0">
                        <td className="py-1 pr-2 font-medium">{portalName(p.portal_key)}</td>
                        <td className="py-1 pr-2 font-mono">{fmt(p.kullanici_adi)}</td>
                        <td className="py-1 pr-2 font-mono">{fmt(p.isyeri_kodu)}</td>
                        <td className="py-1 pr-2 font-mono">{fmt(p.sistem_sifresi)}</td>
                        <td className="py-1 font-mono">{fmt(p.isyeri_sifresi)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
};
