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
  CREDENTIAL_GROUPS,
  hasCredentialValues,
  PORTALS,
  resolvePortalCredential,
  type CredentialGroupDefinition,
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

export const HizliGirisTab: React.FC<Props> = ({
  firm,
  editMode = false,
  onSuccess,
  onError,
}) => {
  const [creds, setCreds] = useState<Record<string, PortalCredentialData>>({});
  const [loading, setLoading] = useState(false);
  const [activeGroup, setActiveGroup] = useState<CredentialGroupDefinition | null>(null);
  const [draft, setDraft] = useState<PortalCredentialData>(emptyCred());
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPortals = async (firmId: string) => {
    setLoading(true);
    try {
      const list = await api.listPortals(firmId);
      const map: Record<string, PortalCredentialData> = {};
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

  /** Pre-fills the shared group modal from the shared key, or the first legacy portal in that category. */
  const openGroupModal = (group: CredentialGroupDefinition) => {
    const shared = creds[group.key];
    if (hasCredentialValues(shared)) {
      setDraft({ ...shared });
    } else {
      const legacyPortal = PORTALS.find(
        (p) => p.category === group.category && hasCredentialValues(creds[p.key])
      );
      setDraft(legacyPortal ? { ...creds[legacyPortal.key] } : emptyCred());
    }
    setActiveGroup(group);
    setShowPwd(false);
  };

  const openGroupModalForCategory = (category: "GİB" | "SGK") => {
    const grp = CREDENTIAL_GROUPS.find((g) => g.category === category);
    if (grp) openGroupModal(grp);
  };

  const closeModal = () => {
    setActiveGroup(null);
    setShowPwd(false);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !firm.id) return;
    setSaving(true);
    try {
      await api.upsertPortal(firm.id, activeGroup.key, draft);
      setCreds((prev) => ({ ...prev, [activeGroup.key]: { ...draft } }));
      onSuccess(`${activeGroup.name} kaydedildi.`);
      closeModal();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!activeGroup || !firm.id) return;
    if (!window.confirm(`${activeGroup.name} bilgileri silinsin mi?`)) {
      return;
    }
    try {
      await api.deletePortal(firm.id, activeGroup.key);
      setCreds((prev) => {
        const next = { ...prev };
        delete next[activeGroup.key];
        return next;
      });
      onSuccess(`${activeGroup.name} temizlendi.`);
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
    const { data } = resolvePortalCredential(portal, creds);
    const effective = data || emptyCred();
    if (!isTauriRuntime()) {
      window.open(portal.url, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const initScript = buildAutofillScript(portal, effective);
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
    <div className="space-y-4">
      {/* Üst Ortak Şifre Kartları (GİB + SGK) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {CREDENTIAL_GROUPS.map((group) => {
          const sharedSaved = hasCredentialValues(creds[group.key]);
          const hasLegacy =
            !sharedSaved &&
            PORTALS.some(
              (p) => p.category === group.category && hasCredentialValues(creds[p.key])
            );

          return (
            <div
              key={group.key}
              className="rounded-lg border border-slate-300 bg-slate-50/80 p-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${group.accentClass} text-white font-bold text-[12px] shadow-sm`}
                >
                  {group.logoText}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[12.5px] font-bold text-slate-900 truncate">
                      {group.name}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        sharedSaved
                          ? "bg-emerald-100 text-emerald-800"
                          : hasLegacy
                          ? "bg-sky-100 text-sky-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {sharedSaved ? "Kayıtlı" : hasLegacy ? "Eski Kayıttan" : "Tanımsız"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">{group.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openGroupModal(group)}
                className="shrink-0 flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-700 shadow-sm"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {sharedSaved ? (editMode ? "Düzenle" : "Görüntüle") : "Şifre Gir"}
              </button>
            </div>
          );
        })}
      </div>

      {!editMode && (
        <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11.5px] text-blue-900">
          GİB ve SGK şifreleri bir kez kaydedildiğinde ilgili tüm portallar ortak kullanır. Değiştirmek için üstten <strong>Düzelt</strong> modunu açın.
        </div>
      )}

      {loading && (
        <div className="text-[12px] text-slate-500 px-1">Portal bilgileri yükleniyor...</div>
      )}

      {/* Logolu Portal Giriş Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {PORTALS.map((portal) => {
          const { source } = resolvePortalCredential(portal, creds);
          const configured = source !== "none";

          return (
            <div
              key={portal.key}
              className="group relative rounded-lg border border-slate-300 bg-white p-3.5 shadow-sm transition hover:border-blue-400 hover:shadow-md flex flex-col justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => openGroupModalForCategory(portal.category)}
                className="absolute right-2.5 top-2.5 rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 transition"
                title={`${portal.category} ortak şifresini ${editMode ? "düzenle" : "görüntüle"}`}
              >
                <Settings className="h-3.5 w-3.5" />
              </button>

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
                      {source === "shared"
                        ? "Ortak Şifre"
                        : source === "legacy"
                        ? "Kayıtlı"
                        : "Tanımsız"}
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

              <button
                type="button"
                onClick={() => {
                  if (!configured) {
                    openGroupModalForCategory(portal.category);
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
                    {portal.category} Şifresi Tanımla
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Ortak Şifre Popup Modalı */}
      {activeGroup && (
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
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${activeGroup.accentClass} text-white font-bold text-[12px]`}
                >
                  {activeGroup.logoText}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[13px] font-bold text-slate-800">
                    {activeGroup.name}
                  </h2>
                  <p className="truncate text-[11px] text-slate-500">
                    {firm.tanitici_ad} • {activeGroup.subtitle}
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

            <div className="p-4 space-y-2.5">
              {!editMode && (
                <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                  Salt okunur moddasınız. Kopyalayabilirsiniz; değiştirmek için üstten <strong>Düzelt</strong> butonuna basın.
                </div>
              )}

              <div>
                <label className="field-label">{activeGroup.fields.kullanici_adi.label}</label>
                <div className="flex gap-1">
                  <input
                    disabled={!editMode}
                    placeholder={activeGroup.fields.kullanici_adi.placeholder}
                    className="field-input font-mono flex-1 min-w-0"
                    value={draft.kullanici_adi}
                    onChange={(e) => setDraft({ ...draft, kullanici_adi: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(activeGroup.fields.kullanici_adi.label, draft.kullanici_adi)
                    }
                    className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-100"
                    title="Kopyala"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {activeGroup.fields.isyeri_kodu && (
                <div>
                  <label className="field-label">{activeGroup.fields.isyeri_kodu.label}</label>
                  <div className="flex gap-1">
                    <input
                      disabled={!editMode}
                      placeholder={activeGroup.fields.isyeri_kodu.placeholder}
                      className="field-input font-mono flex-1 min-w-0"
                      value={draft.isyeri_kodu}
                      onChange={(e) => setDraft({ ...draft, isyeri_kodu: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activeGroup.fields.isyeri_kodu!.label, draft.isyeri_kodu)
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
                <label className="field-label">{activeGroup.fields.sistem_sifresi.label}</label>
                <div className="flex gap-1">
                  <input
                    disabled={!editMode}
                    type={showPwd ? "text" : "password"}
                    placeholder={activeGroup.fields.sistem_sifresi.placeholder}
                    className="field-input font-mono flex-1 min-w-0"
                    value={draft.sistem_sifresi}
                    onChange={(e) => setDraft({ ...draft, sistem_sifresi: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(activeGroup.fields.sistem_sifresi.label, draft.sistem_sifresi)
                    }
                    className="rounded border border-slate-200 px-2 text-slate-500 hover:bg-slate-100"
                    title="Kopyala"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {activeGroup.fields.isyeri_sifresi && (
                <div>
                  <label className="field-label">{activeGroup.fields.isyeri_sifresi.label}</label>
                  <div className="flex gap-1">
                    <input
                      disabled={!editMode}
                      type={showPwd ? "text" : "password"}
                      placeholder={activeGroup.fields.isyeri_sifresi.placeholder}
                      className="field-input font-mono flex-1 min-w-0"
                      value={draft.isyeri_sifresi}
                      onChange={(e) => setDraft({ ...draft, isyeri_sifresi: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activeGroup.fields.isyeri_sifresi!.label, draft.isyeri_sifresi)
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

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                {editMode && hasCredentialValues(creds[activeGroup.key]) && (
                  <button
                    type="button"
                    onClick={handleDeleteGroup}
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
                {editMode && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-1 rounded bg-blue-700 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Kaydediliyor..." : "Kaydet"}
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
