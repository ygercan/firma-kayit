import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../../lib/api";
import {
  buildAutofillScript,
  PORTALS,
  type PortalCredentialData,
  type PortalDefinition,
} from "../../lib/portals";
import { isTauriRuntime } from "../../lib/updater";
import type { FirmDetail } from "../../types/firm";

interface Props {
  firm: FirmDetail;
  editMode?: boolean;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

const emptyCred = (): PortalCredentialData => ({
  kullanici_adi: "",
  isyeri_kodu: "",
  sistem_sifresi: "",
  isyeri_sifresi: "",
  ek_not: "",
});

function hasCredentials(data?: PortalCredentialData): boolean {
  if (!data) return false;
  return !!(
    data.kullanici_adi.trim() ||
    data.isyeri_kodu.trim() ||
    data.sistem_sifresi ||
    data.isyeri_sifresi
  );
}

export const HizliGirisTab: React.FC<Props> = ({
  firm,
  editMode = false,
  onSuccess,
  onError,
}) => {
  const [creds, setCreds] = useState<Record<string, PortalCredentialData>>({});
  const [loading, setLoading] = useState(false);
  const [activePortal, setActivePortal] = useState<PortalDefinition | null>(null);
  const [draft, setDraft] = useState<PortalCredentialData>(emptyCred());
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPortals = async (firmId: string) => {
    setLoading(true);
    try {
      const list = await api.listPortals(firmId);
      const map: Record<string, PortalCredentialData> = {};
      for (const p of PORTALS) {
        map[p.key] = emptyCred();
      }
      for (const item of list) {
        map[item.portal_key] = {
          kullanici_adi: item.kullanici_adi,
          isyeri_kodu: item.isyeri_kodu,
          sistem_sifresi: item.sistem_sifresi,
          isyeri_sifresi: item.isyeri_sifresi,
          ek_not: item.ek_not,
        };
      }
      setCreds(map);
    } catch (err: any) {
      onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!firm.id) return;
    loadPortals(firm.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firm.id]);

  const openModal = (portal: PortalDefinition) => {
    setActivePortal(portal);
    setDraft({ ...(creds[portal.key] || emptyCred()) });
    setShowPwd(false);
  };

  const closeModal = () => {
    setActivePortal(null);
    setShowPwd(false);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePortal || !firm.id) return;
    setSaving(true);
    try {
      await api.upsertPortal(firm.id, activePortal.key, draft);
      setCreds((prev) => ({ ...prev, [activePortal.key]: { ...draft } }));
      onSuccess(`${activePortal.name} bilgileri kaydedildi.`);
      closeModal();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePortal = async () => {
    if (!activePortal || !firm.id) return;
    if (!window.confirm(`${activePortal.name} şifre bilgileri silinsin mi?`)) {
      return;
    }
    try {
      await api.deletePortal(firm.id, activePortal.key);
      setCreds((prev) => ({ ...prev, [activePortal.key]: emptyCred() }));
      onSuccess(`${activePortal.name} bilgileri temizlendi.`);
      closeModal();
    } catch (err: any) {
      onError(err.message);
    }
  };

  const handleCopy = async (label: string, val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      onSuccess(`${label} kopyalandı.`);
    } catch {
      onError("Panoya kopyalanamadı.");
    }
  };

  const handleOpenPortal = async (portal: PortalDefinition) => {
    const data = creds[portal.key] || emptyCred();
    if (!isTauriRuntime()) {
      window.open(portal.url, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const initScript = buildAutofillScript(portal, data);
      await invoke("open_portal_window", {
        label: `portal_${portal.key}_${firm.id.slice(0, 8)}`,
        title: `${portal.name} — ${firm.tanitici_ad}`,
        url: portal.url,
        initScript,
      });
    } catch (err: any) {
      onError(`Portal penceresi açılamadı: ${err.message || err}`);
    }
  };

  if (!firm.id) {
    return (
      <div className="section-card text-center py-8 text-slate-500">
        Portal giriş bilgilerini kaydetmek için önce firmayı kaydedin.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-[12px] text-blue-900 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 shrink-0 text-blue-700" />
          <span>
            Bir karta tıklayarak portala doğrudan giriş yapın. Şifreleri tek sefer{" "}
            <strong>dişli (⚙)</strong> ikonundan kaydedebilirsiniz.
          </span>
        </div>
        {!editMode && (
          <span className="text-[11px] font-medium text-blue-700">
            Şifre düzenlemek için üstten &quot;Düzelt&quot; modunu açın.
          </span>
        )}
      </div>

      {loading && (
        <div className="text-[12px] text-slate-500 px-1">Portal bilgileri yükleniyor...</div>
      )}

      {/* Logolu Buton Kart Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {PORTALS.map((portal) => {
          const data = creds[portal.key];
          const configured = hasCredentials(data);

          return (
            <div
              key={portal.key}
              className="group relative rounded-lg border border-slate-300 bg-white p-3.5 shadow-sm transition hover:border-blue-400 hover:shadow-md flex flex-col justify-between gap-3"
            >
              {/* Sağ üst şifre ayarları butonu */}
              <button
                type="button"
                onClick={() => openModal(portal)}
                className="absolute right-2.5 top-2.5 rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 transition"
                title={editMode ? "Şifreleri Düzenle" : "Şifreleri Görüntüle / Kopyala"}
              >
                <Settings className="h-3.5 w-3.5" />
              </button>

              {/* Logo + Başlık */}
              <div className="flex items-center gap-3 pr-8">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${portal.accentClass} text-white font-bold text-[14px] tracking-tight shadow-sm`}
                >
                  {portal.logoText}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      {portal.category}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        configured
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {configured ? "Kayıtlı" : "Tanımsız"}
                    </span>
                  </div>
                  <h3 className="truncate text-[13px] font-bold text-slate-900">
                    {portal.name}
                  </h3>
                  <p className="truncate text-[11px] text-slate-500">
                    {portal.description}
                  </p>
                </div>
              </div>

              {/* Alt Giriş Butonu */}
              <button
                type="button"
                onClick={() => {
                  if (!configured) {
                    openModal(portal);
                  } else {
                    handleOpenPortal(portal);
                  }
                }}
                className={`w-full flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[12px] font-semibold transition ${
                  configured
                    ? "bg-blue-700 text-white hover:bg-blue-800"
                    : "border border-dashed border-slate-300 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                }`}
              >
                {configured ? (
                  <>
                    <ExternalLink className="h-3.5 w-3.5" />
                    Giriş Yap
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5" />
                    Bilgi Tanımla
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Portal Şifre Popup Modalı */}
      {activePortal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <form
            onSubmit={handleSaveModal}
            className="w-full max-w-md rounded-lg border border-slate-300 bg-white shadow-2xl overflow-hidden"
          >
            {/* Modal Başlık */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${activePortal.accentClass} text-white font-bold text-[12px]`}
                >
                  {activePortal.logoText}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[13px] font-bold text-slate-800">
                    {activePortal.name}
                  </h2>
                  <p className="truncate text-[11px] text-slate-500">
                    {firm.tanitici_ad}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                  title={showPwd ? "Şifreleri Gizle" : "Şifreleri Göster"}
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Modal Gövde */}
            <div className="p-4 space-y-2.5">
              {!editMode && (
                <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                  Salt okunur moddasınız. Kopyalayabilir veya portala giriş yapabilirsiniz; değiştirmek için üstten <strong>Düzelt</strong> butonuna basın.
                </div>
              )}

              {activePortal.fields.kullanici_adi && (
                <div>
                  <label className="field-label">{activePortal.fields.kullanici_adi.label}</label>
                  <div className="flex gap-1">
                    <input
                      disabled={!editMode}
                      className="field-input font-mono flex-1 min-w-0"
                      value={draft.kullanici_adi}
                      onChange={(e) => setDraft({ ...draft, kullanici_adi: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activePortal.fields.kullanici_adi!.label, draft.kullanici_adi)
                      }
                      className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-100"
                      title="Kopyala"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {activePortal.fields.isyeri_kodu && (
                <div>
                  <label className="field-label">{activePortal.fields.isyeri_kodu.label}</label>
                  <div className="flex gap-1">
                    <input
                      disabled={!editMode}
                      className="field-input font-mono flex-1 min-w-0"
                      value={draft.isyeri_kodu}
                      onChange={(e) => setDraft({ ...draft, isyeri_kodu: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activePortal.fields.isyeri_kodu!.label, draft.isyeri_kodu)
                      }
                      className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-100"
                      title="Kopyala"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {activePortal.fields.sistem_sifresi && (
                <div>
                  <label className="field-label">{activePortal.fields.sistem_sifresi.label}</label>
                  <div className="flex gap-1">
                    <input
                      disabled={!editMode}
                      type={showPwd ? "text" : "password"}
                      className="field-input font-mono flex-1 min-w-0"
                      value={draft.sistem_sifresi}
                      onChange={(e) => setDraft({ ...draft, sistem_sifresi: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activePortal.fields.sistem_sifresi!.label, draft.sistem_sifresi)
                      }
                      className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-100"
                      title="Kopyala"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {activePortal.fields.isyeri_sifresi && (
                <div>
                  <label className="field-label">{activePortal.fields.isyeri_sifresi.label}</label>
                  <div className="flex gap-1">
                    <input
                      disabled={!editMode}
                      type={showPwd ? "text" : "password"}
                      className="field-input font-mono flex-1 min-w-0"
                      value={draft.isyeri_sifresi}
                      onChange={(e) => setDraft({ ...draft, isyeri_sifresi: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activePortal.fields.isyeri_sifresi!.label, draft.isyeri_sifresi)
                      }
                      className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-100"
                      title="Kopyala"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="field-label">Ek Not</label>
                <input
                  disabled={!editMode}
                  className="field-input"
                  placeholder="İsteğe bağlı kısa not..."
                  value={draft.ek_not}
                  onChange={(e) => setDraft({ ...draft, ek_not: e.target.value })}
                />
              </div>
            </div>

            {/* Modal Alt Butonlar */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                {editMode && hasCredentials(creds[activePortal.key]) && (
                  <button
                    type="button"
                    onClick={handleDeletePortal}
                    className="flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Temizle
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-medium hover:bg-slate-100"
                >
                  Kapat
                </button>
                {editMode ? (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-1 rounded bg-blue-700 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Kaydediliyor..." : "Kaydet"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenPortal(activePortal)}
                    className="flex items-center gap-1 rounded bg-blue-700 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-blue-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Giriş Yap
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
