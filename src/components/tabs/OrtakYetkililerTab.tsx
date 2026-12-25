import React, { useMemo, useState } from "react";
import { Building2, Plus, Trash2, User } from "lucide-react";
import { api } from "../../lib/api";
import { CopyButton } from "../CopyButton";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  editMode: boolean;
  onRefresh: () => Promise<void>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

function daysUntil(dateStr: string): number | null {
  if (!dateStr?.trim()) return null;
  const target = new Date(`${dateStr.trim()}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function addYearsToIso(dateStr: string, years: number): string {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setFullYear(d.getFullYear() + years);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const OrtakYetkililerTab: React.FC<Props> = ({
  firm,
  editMode,
  onRefresh,
  onSuccess,
  onError,
}) => {
  const [offForm, setOffForm] = useState({
    ad_soyad: "",
    tckn: "",
    gorev: "",
    yetki_sekli: "Münferiden",
    baslangic_tarihi: "",
    bitis_tarihi: "",
    aciklama: "",
  });

  const [partForm, setPartForm] = useState({
    ortak_tipi: "Şahıs" as "Şahıs" | "Şirket",
    ad_soyad: "",
    tckn_vkn: "",
    pay_orani: "",
    pay_tutari: "",
    aciklama: "",
  });

  const totalShare = useMemo(() => {
    return (firm.partners || []).reduce((sum, p) => {
      const normalized = (p.pay_orani || "").replace(",", ".").replace(/[^0-9.]/g, "");
      const num = parseFloat(normalized);
      return sum + (Number.isFinite(num) ? num : 0);
    }, 0);
  }, [firm.partners]);

  const handleAddOfficial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firm.id || !offForm.ad_soyad.trim()) return;
    try {
      await api.addOfficial(firm.id, offForm);
      setOffForm({
        ad_soyad: "",
        tckn: "",
        gorev: "",
        yetki_sekli: "Münferiden",
        baslangic_tarihi: "",
        bitis_tarihi: "",
        aciklama: "",
      });
      await onRefresh();
      onSuccess("Yetkili eklendi.");
    } catch (err: any) {
      onError(err.message);
    }
  };

  const handleAddPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firm.id || !partForm.ad_soyad.trim()) return;
    try {
      await api.addPartner(firm.id, partForm);
      setPartForm({
        ortak_tipi: partForm.ortak_tipi,
        ad_soyad: "",
        tckn_vkn: "",
        pay_orani: "",
        pay_tutari: "",
        aciklama: "",
      });
      await onRefresh();
      onSuccess("Ortak eklendi.");
    } catch (err: any) {
      onError(err.message);
    }
  };

  if (!firm.id) {
    return (
      <div className="py-8 text-center text-[12px]" style={{ color: "var(--lg-text-soft)" }}>
        Yetkili ve ortak eklemek için önce firmayı kaydedin.
      </div>
    );
  }

  return (
    <div className="max-w-[960px] space-y-6">
      {/* BÖLÜM 1: YETKİLİLER */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b" style={{ borderColor: "var(--lg-border-subtle)" }}>
          <div className="flex items-center gap-2">
            <h3 className="text-[12px] font-bold uppercase tracking-wider" style={{ color: "var(--lg-accent)" }}>
              Yetkililer ({firm.officials?.length ?? 0})
            </h3>
            <span className="text-[11px]" style={{ color: "var(--lg-text-soft)" }}>
              Yetki bitiş tarihi 30 gün veya altına indiğinde masaüstü uyarısı verilir.
            </span>
          </div>
        </div>

        {(firm.officials || []).length === 0 ? (
          <div className="py-4 text-[12px] border-b" style={{ borderColor: "var(--lg-border-subtle)", color: "var(--lg-text-soft)" }}>
            Henüz kayıtlı yetkili yok.
          </div>
        ) : (
          <div className="divide-y border-b" style={{ borderColor: "var(--lg-border-subtle)" }}>
            {(firm.officials || []).map((o) => {
              const rem = daysUntil(o.bitis_tarihi);
              const badge =
                rem === null ? (
                  <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-slate-500/15 text-slate-600">
                    Süresiz
                  </span>
                ) : rem <= 0 ? (
                  <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-red-500/15 text-red-700 border border-red-500/30">
                    {rem === 0 ? "Bugün doluyor" : `Süresi doldu (${Math.abs(rem)} gün önce)`}
                  </span>
                ) : rem <= 30 ? (
                  <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-amber-500/20 text-amber-800 border border-amber-500/35">
                    {rem} gün içinde dolacak
                  </span>
                ) : (
                  <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-emerald-500/15 text-emerald-700">
                    {rem} gün kaldı
                  </span>
                );

              return (
                <div key={o.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold">{o.ad_soyad}</span>
                      {o.gorev && (
                        <span className="text-[11.5px]" style={{ color: "var(--lg-text-muted)" }}>
                          • {o.gorev}
                        </span>
                      )}
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-medium border"
                        style={{
                          background: "var(--lg-surface-soft)",
                          borderColor: "var(--lg-border-subtle)",
                          color: "var(--lg-text-muted)",
                        }}
                      >
                        {o.yetki_sekli || "Münferiden"}
                      </span>
                      {badge}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11.5px]" style={{ color: "var(--lg-text-soft)" }}>
                      {o.tckn && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          TC: {o.tckn}
                          <CopyButton value={o.tckn} label="Yetkili TCKN" onCopied={onSuccess} />
                        </span>
                      )}
                      {(o.baslangic_tarihi || o.bitis_tarihi) && (
                        <span>
                          {o.baslangic_tarihi || "-"} → {o.bitis_tarihi || "Süresiz"}
                        </span>
                      )}
                      {o.aciklama && <span>{o.aciklama}</span>}
                    </div>
                  </div>
                  {editMode && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteOfficial(firm.id, o.id);
                          await onRefresh();
                          onSuccess("Yetkili silindi.");
                        } catch (err: any) {
                          onError(err.message);
                        }
                      }}
                      className="glass-danger p-1.5"
                      title="Yetkiliyi Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {editMode && (
          <form onSubmit={handleAddOfficial} className="mt-3 pt-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <div>
                <label className="field-label">Adı Soyadı *</label>
                <input
                  className="field-input"
                  placeholder="Örn: Bedri Yaşar"
                  value={offForm.ad_soyad}
                  onChange={(e) => setOffForm({ ...offForm, ad_soyad: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">T.C. Kimlik No</label>
                <input
                  className="field-input font-mono"
                  maxLength={11}
                  placeholder="11 hane"
                  value={offForm.tckn}
                  onChange={(e) => setOffForm({ ...offForm, tckn: e.target.value.replace(/\D/g, "") })}
                />
              </div>
              <div>
                <label className="field-label">Görev / Ünvan</label>
                <input
                  className="field-input"
                  placeholder="Örn: Yönetim Kurulu Başkanı"
                  value={offForm.gorev}
                  onChange={(e) => setOffForm({ ...offForm, gorev: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Yetki Şekli</label>
                <select
                  className="field-input"
                  value={offForm.yetki_sekli}
                  onChange={(e) => setOffForm({ ...offForm, yetki_sekli: e.target.value })}
                >
                  <option>Münferiden</option>
                  <option>Müştereken</option>
                  <option>Sınırlı Yetkili</option>
                  <option>İmza Yetkilisi</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 items-end">
              <div>
                <label className="field-label">Başlangıç Tarihi</label>
                <input
                  type="date"
                  className="field-input"
                  value={offForm.baslangic_tarihi}
                  onChange={(e) => setOffForm({ ...offForm, baslangic_tarihi: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Bitiş Tarihi (boş = Süresiz)</label>
                <input
                  type="date"
                  className="field-input"
                  value={offForm.bitis_tarihi}
                  onChange={(e) => setOffForm({ ...offForm, bitis_tarihi: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Hızlı Süre Ekle</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 5].map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => {
                        const base =
                          offForm.baslangic_tarihi || new Date().toISOString().slice(0, 10);
                        setOffForm({
                          ...offForm,
                          baslangic_tarihi: base,
                          bitis_tarihi: addYearsToIso(base, y),
                        });
                      }}
                      className="glass-btn flex-1 py-1 text-[11px] font-medium"
                    >
                      {y}Y
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOffForm({ ...offForm, bitis_tarihi: "" })}
                    className="glass-btn px-2 py-1 text-[11px]"
                    title="Süresiz yap"
                  >
                    ∞
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="glass-primary flex items-center justify-center gap-1 py-1.5 px-3 text-[12px] font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Yetkili Ekle
              </button>
            </div>
          </form>
        )}
      </section>

      {/* BÖLÜM 2: ORTAKLIK YAPISI (ŞAHIS / ŞİRKET) */}
      <section className="hairline-group">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b" style={{ borderColor: "var(--lg-border-subtle)" }}>
          <div className="flex items-center gap-2">
            <h3 className="text-[12px] font-bold uppercase tracking-wider" style={{ color: "var(--lg-accent)" }}>
              Ortaklık Yapısı ({firm.partners?.length ?? 0})
            </h3>
            <span className="text-[11px]" style={{ color: "var(--lg-text-soft)" }}>
              Şahıs veya şirket ortaklar
            </span>
          </div>
          {(firm.partners || []).length > 0 && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                Math.abs(totalShare - 100) < 0.01
                  ? "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-800 border border-amber-500/35"
              }`}
            >
              Toplam Pay: %{Number.isInteger(totalShare) ? totalShare : totalShare.toFixed(2)}
            </span>
          )}
        </div>

        {(firm.partners || []).length === 0 ? (
          <div className="py-4 text-[12px] border-b" style={{ borderColor: "var(--lg-border-subtle)", color: "var(--lg-text-soft)" }}>
            Henüz ortak kaydı yok.
          </div>
        ) : (
          <div className="divide-y border-b" style={{ borderColor: "var(--lg-border-subtle)" }}>
            {(firm.partners || []).map((p) => {
              const isCompany = p.ortak_tipi === "Şirket";
              return (
                <div key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border"
                        style={{
                          background: isCompany ? "var(--lg-accent-soft)" : "var(--lg-surface-soft)",
                          borderColor: isCompany ? "var(--lg-accent-border)" : "var(--lg-border-subtle)",
                          color: isCompany ? "var(--lg-accent)" : "var(--lg-text-muted)",
                        }}
                      >
                        {isCompany ? <Building2 className="h-3 w-3" /> : <User className="h-3 w-3" />}
                        {isCompany ? "Şirket" : "Şahıs"}
                      </span>
                      <span className="text-[13px] font-semibold">{p.ad_soyad}</span>
                      {p.pay_orani && (
                        <span className="font-mono text-[12px] font-semibold" style={{ color: "var(--lg-accent)" }}>
                          %{p.pay_orani}
                        </span>
                      )}
                      {p.pay_tutari && (
                        <span className="font-mono text-[11.5px]" style={{ color: "var(--lg-text-muted)" }}>
                          ({p.pay_tutari} ₺)
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11.5px]" style={{ color: "var(--lg-text-soft)" }}>
                      {p.tckn_vkn && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          {isCompany ? "VKN" : "TC"}: {p.tckn_vkn}
                          <CopyButton
                            value={p.tckn_vkn}
                            label={isCompany ? "Ortak VKN" : "Ortak TCKN"}
                            onCopied={onSuccess}
                          />
                        </span>
                      )}
                      {p.aciklama && <span>{p.aciklama}</span>}
                    </div>
                  </div>
                  {editMode && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deletePartner(firm.id, p.id);
                          await onRefresh();
                          onSuccess("Ortak silindi.");
                        } catch (err: any) {
                          onError(err.message);
                        }
                      }}
                      className="glass-danger p-1.5"
                      title="Ortağı Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {editMode && (
          <form onSubmit={handleAddPartner} className="mt-3 pt-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium" style={{ color: "var(--lg-text-muted)" }}>
                Ortak Türü:
              </span>
              <div className="glass-dock text-[11.5px]">
                {(["Şahıs", "Şirket"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPartForm({ ...partForm, ortak_tipi: t, tckn_vkn: "" })}
                    className={`rounded-full px-3 py-1 font-medium transition ${
                      partForm.ortak_tipi === t ? "glass-pill-active" : ""
                    }`}
                    style={partForm.ortak_tipi === t ? undefined : { color: "var(--lg-text-muted)" }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-end">
              <div className="lg:col-span-2">
                <label className="field-label">
                  {partForm.ortak_tipi === "Şirket" ? "Şirket Ünvanı *" : "Ortak Adı Soyadı *"}
                </label>
                <input
                  className="field-input"
                  placeholder={
                    partForm.ortak_tipi === "Şirket"
                      ? "Örn: ABC Holding A.Ş."
                      : "Örn: Ahmet Yılmaz"
                  }
                  value={partForm.ad_soyad}
                  onChange={(e) => setPartForm({ ...partForm, ad_soyad: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">
                  {partForm.ortak_tipi === "Şirket" ? "Vergi Kimlik No (10)" : "T.C. Kimlik No (11)"}
                </label>
                <input
                  className="field-input font-mono"
                  maxLength={partForm.ortak_tipi === "Şirket" ? 10 : 11}
                  placeholder={partForm.ortak_tipi === "Şirket" ? "10 hane VKN" : "11 hane TCKN"}
                  value={partForm.tckn_vkn}
                  onChange={(e) =>
                    setPartForm({ ...partForm, tckn_vkn: e.target.value.replace(/\D/g, "") })
                  }
                />
              </div>
              <div>
                <label className="field-label">Pay Oranı (%)</label>
                <input
                  className="field-input font-mono"
                  placeholder="Örn: 50"
                  value={partForm.pay_orani}
                  onChange={(e) => setPartForm({ ...partForm, pay_orani: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Pay Tutarı (₺)</label>
                <input
                  className="field-input font-mono"
                  placeholder="Örn: 500000"
                  value={partForm.pay_tutari}
                  onChange={(e) => setPartForm({ ...partForm, pay_tutari: e.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="flex-1 min-w-[200px]">
                <label className="field-label">Açıklama</label>
                <input
                  className="field-input"
                  placeholder="İsteğe bağlı not (A grubu pay, karar tarihi vb.)"
                  value={partForm.aciklama}
                  onChange={(e) => setPartForm({ ...partForm, aciklama: e.target.value })}
                />
              </div>
              <button
                type="submit"
                className="glass-primary flex items-center gap-1 py-1.5 px-3.5 text-[12px] font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Ortak Ekle
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};
