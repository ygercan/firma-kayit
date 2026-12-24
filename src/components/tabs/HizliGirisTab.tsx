import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Briefcase,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  KeyRound,
  Landmark,
  ReceiptText,
  Save,
  Settings,
  Stethoscope,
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

function portalOriginFavicon(url: string): string | null {
  try {
    return `${new URL(url).origin}/favicon.ico`;
  } catch {
    return null;
  }
}

const PortalFallbackIcon: React.FC<{ portalKey: string }> = ({ portalKey }) => {
  const cls = "h-5 w-5";
  switch (portalKey) {
    case "dijital_vd":
      return <Landmark className={cls} />;
    case "earsiv":
      return <ReceiptText className={cls} />;
    case "sgk_isveren":
      return <Briefcase className={cls} />;
    case "sgk_ebildirge":
      return <FileSpreadsheet className={cls} />;
    case "sgk_ebildirge_v2":
      return <FileCheck2 className={cls} />;
    case "sgk_evizite":
      return <Stethoscope className={cls} />;
    default:
      return <KeyRound className={cls} />;
  }
};

const PortalLogoGem: React.FC<{ portal: PortalDefinition }> = ({ portal }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const favicon = portalOriginFavicon(portal.url);

  return (
    <div
      className="logo-gem flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden"
      style={{ color: "var(--lg-accent)" }}
    >
      {favicon && !imgFailed ? (
        <img
          src={favicon}
          alt={portal.name}
          className="h-6 w-6 object-contain"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <PortalFallbackIcon portalKey={portal.key} />
      )}
    </div>
  );
};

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
      <div className="section-card text-center py-8" style={{ color: "var(--lg-text-soft)" }}>
        Portal giriş bilgilerini kaydetmek için önce firmayı kaydedin.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!editMode && (
        <div
          className="rounded-xl border px-3 py-1.5 text-[11.5px]"
          style={{
            background: "var(--lg-accent-soft)",
            borderColor: "var(--lg-accent-border)",
            color: "var(--lg-text)",
          }}
        >
          GİB ve SGK şifreleri bir kez kaydedildiğinde ilgili tüm portallar ortak kullanır. Değiştirmek için üstten <strong>Düzelt</strong> modunu açın.
        </div>
      )}

      {loading && (
        <div className="text-[12px] px-1" style={{ color: "var(--lg-text-soft)" }}>
          Portal bilgileri yükleniyor...
        </div>
      )}

      {CREDENTIAL_GROUPS.map((group) => {
        const groupPortals = PORTALS.filter((p) => p.category === group.category);
        const sharedSaved = hasCredentialValues(creds[group.key]);
        const hasLegacy =
          !sharedSaved &&
          groupPortals.some((p) => hasCredentialValues(creds[p.key]));

        return (
          <section key={group.key} className="space-y-2.5">
            {/* Grup Başlığı + Tek Satır Ortak Şifre Durum / Buton */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b pb-1.5"
              style={{ borderColor: "var(--lg-border-subtle)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-[12.5px] font-bold uppercase tracking-wider">
                  {group.category} ({groupPortals.length})
                </h3>
                <span
                  className="hidden sm:inline text-[11px] truncate"
                  style={{ color: "var(--lg-text-soft)" }}
                >
                  {group.subtitle}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    sharedSaved
                      ? "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30"
                      : hasLegacy
                      ? "bg-sky-500/15 text-sky-700 border border-sky-500/30"
                      : "bg-amber-500/15 text-amber-700 border border-amber-500/30"
                  }`}
                >
                  {sharedSaved ? "Kayıtlı" : hasLegacy ? "Eski Kayıttan" : "Tanımsız"}
                </span>
                <button
                  type="button"
                  onClick={() => openGroupModal(group)}
                  className="glass-btn flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-semibold"
                >
                  <KeyRound className="h-3.5 w-3.5" style={{ color: "var(--lg-accent)" }} />
                  {sharedSaved ? (editMode ? "Şifreyi Düzenle" : "Şifreyi Gör") : "Şifre Gir"}
                </button>
              </div>
            </div>

            {/* Portal Kartları */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {groupPortals.map((portal) => {
                const { source } = resolvePortalCredential(portal, creds);
                const configured = source !== "none";

                return (
                  <div
                    key={portal.key}
                    className="glass-portal relative p-3.5 flex flex-col justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => openGroupModalForCategory(portal.category)}
                      className="glass-btn absolute right-2.5 top-2.5 p-1.5"
                      title={`${portal.category} ortak şifresini ${editMode ? "düzenle" : "görüntüle"}`}
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex items-center gap-3 pr-8">
                      <PortalLogoGem portal={portal} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              configured
                                ? "bg-emerald-500/15 text-emerald-700"
                                : "bg-amber-500/15 text-amber-700"
                            }`}
                          >
                            {source === "shared"
                              ? "Ortak Şifre"
                              : source === "legacy"
                              ? "Kayıtlı"
                              : "Tanımsız"}
                          </span>
                        </div>
                        <h4 className="truncate text-[13px] font-bold mt-0.5">
                          {portal.name}
                        </h4>
                        <p
                          className="truncate text-[11px]"
                          style={{ color: "var(--lg-text-soft)" }}
                        >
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
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold ${
                        configured ? "glass-primary" : "glass-btn"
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
          </section>
        );
      })}

      {/* Ortak Şifre Popup Modalı */}
      {activeGroup && (
        <div
          className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <form
            onSubmit={handleSaveModal}
            className="glass-modal w-full max-w-md overflow-hidden"
          >
            <div
              className="flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: "var(--lg-border-subtle)" }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="logo-gem flex h-9 w-9 shrink-0 items-center justify-center font-bold text-[12px]"
                  style={{ color: "var(--lg-accent)" }}
                >
                  {activeGroup.logoText}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[13px] font-bold">
                    {activeGroup.name}
                  </h2>
                  <p className="truncate text-[11px]" style={{ color: "var(--lg-text-soft)" }}>
                    {firm.tanitici_ad} • {activeGroup.subtitle}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="glass-btn p-1.5"
                  title={showPwd ? "Şifreleri Gizle" : "Şifreleri Göster"}
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="glass-btn p-1.5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-2.5">
              {!editMode && (
                <div className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px]">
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
                    className="glass-btn px-2"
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
                      className="glass-btn px-2"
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
                    className="glass-btn px-2"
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
                      className="glass-btn px-2"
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

            <div
              className="flex items-center justify-between gap-2 border-t px-4 py-2.5"
              style={{ borderColor: "var(--lg-border-subtle)" }}
            >
              <div>
                {editMode && hasCredentialValues(creds[activeGroup.key]) && (
                  <button
                    type="button"
                    onClick={handleDeleteGroup}
                    className="glass-danger flex items-center gap-1 px-2.5 py-1.5 text-[12px] font-medium"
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
                  className="glass-btn px-3 py-1.5 text-[12px] font-medium"
                >
                  Kapat
                </button>
                {editMode && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="glass-primary flex items-center gap-1 px-3.5 py-1.5 text-[12px] font-semibold"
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
