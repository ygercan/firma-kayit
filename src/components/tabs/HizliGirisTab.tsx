import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Copy, ExternalLink, Eye, EyeOff, KeyRound, Save } from "lucide-react";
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

export const HizliGirisTab: React.FC<Props> = ({ firm, editMode = false, onSuccess, onError }) => {
  const [creds, setCreds] = useState<Record<string, PortalCredentialData>>({});
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState<string>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!firm.id) return;
    setLoading(true);
    api
      .listPortals(firm.id)
      .then((list) => {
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
      })
      .catch((err: any) => onError(err.message))
      .finally(() => setLoading(false));
  }, [firm.id, onError]);

  const setField = (portalKey: string, field: keyof PortalCredentialData, val: string) => {
    setCreds((prev) => ({
      ...prev,
      [portalKey]: { ...(prev[portalKey] || emptyCred()), [field]: val },
    }));
  };

  const handleSave = async (portal: PortalDefinition) => {
    if (!firm.id) return;
    setSavingKey(portal.key);
    try {
      const data = creds[portal.key] || emptyCred();
      await api.upsertPortal(firm.id, portal.key, data);
      onSuccess(`${portal.name} bilgileri kaydedildi.`);
    } catch (err: any) {
      onError(err.message);
    } finally {
      setSavingKey("");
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
      <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-[12px] text-blue-900 flex items-center gap-2">
        <KeyRound className="h-4 w-4 shrink-0 text-blue-700" />
        <span>
          <strong>Giriş Yap</strong> tıklandığında ilgili portal ayrı pencerede açılır ve kayıtlı alanlar otomatik doldurulur.
          Güvenlik doğrulama kodunu (CAPTCHA) kendiniz girerek giriş yapabilirsiniz.
        </span>
      </div>

      {loading && (
        <div className="text-[12px] text-slate-500 px-1">Portal bilgileri yükleniyor...</div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {PORTALS.map((portal) => {
          const data = creds[portal.key] || emptyCred();
          const showPwd = !!visible[portal.key];
          const isGib = portal.category === "GİB";

          return (
            <div key={portal.key} className="section-card flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2 mb-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isGib
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-teal-100 text-teal-800"
                        }`}
                      >
                        {portal.category}
                      </span>
                      <h3 className="text-[13px] font-bold text-slate-800">{portal.name}</h3>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{portal.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setVisible((p) => ({ ...p, [portal.key]: !p[portal.key] }))
                    }
                    className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    title={showPwd ? "Şifreleri Gizle" : "Şifreleri Göster"}
                  >
                    {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {portal.fields.kullanici_adi && (
                    <div>
                      <label className="field-label">{portal.fields.kullanici_adi.label}</label>
                      <div className="flex gap-1">
                        <input
                          disabled={!editMode}
                          className="field-input font-mono flex-1 min-w-0"
                          value={data.kullanici_adi}
                          onChange={(e) => setField(portal.key, "kullanici_adi", e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(portal.fields.kullanici_adi!.label, data.kullanici_adi)
                          }
                          className="rounded border border-slate-200 px-1.5 text-slate-500 hover:bg-slate-100"
                          title="Kopyala"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {portal.fields.isyeri_kodu && (
                    <div>
                      <label className="field-label">{portal.fields.isyeri_kodu.label}</label>
                      <div className="flex gap-1">
                        <input
                          disabled={!editMode}
                          className="field-input font-mono flex-1 min-w-0"
                          value={data.isyeri_kodu}
                          onChange={(e) => setField(portal.key, "isyeri_kodu", e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(portal.fields.isyeri_kodu!.label, data.isyeri_kodu)
                          }
                          className="rounded border border-slate-200 px-1.5 text-slate-500 hover:bg-slate-100"
                          title="Kopyala"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {portal.fields.sistem_sifresi && (
                    <div>
                      <label className="field-label">{portal.fields.sistem_sifresi.label}</label>
                      <div className="flex gap-1">
                        <input
                          disabled={!editMode}
                          type={showPwd ? "text" : "password"}
                          className="field-input font-mono flex-1 min-w-0"
                          value={data.sistem_sifresi}
                          onChange={(e) => setField(portal.key, "sistem_sifresi", e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(portal.fields.sistem_sifresi!.label, data.sistem_sifresi)
                          }
                          className="rounded border border-slate-200 px-1.5 text-slate-500 hover:bg-slate-100"
                          title="Kopyala"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {portal.fields.isyeri_sifresi && (
                    <div>
                      <label className="field-label">{portal.fields.isyeri_sifresi.label}</label>
                      <div className="flex gap-1">
                        <input
                          disabled={!editMode}
                          type={showPwd ? "text" : "password"}
                          className="field-input font-mono flex-1 min-w-0"
                          value={data.isyeri_sifresi}
                          onChange={(e) => setField(portal.key, "isyeri_sifresi", e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(portal.fields.isyeri_sifresi!.label, data.isyeri_sifresi)
                          }
                          className="rounded border border-slate-200 px-1.5 text-slate-500 hover:bg-slate-100"
                          title="Kopyala"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="field-label">Ek Not</label>
                    <input
                      disabled={!editMode}
                      className="field-input"
                      placeholder="İsteğe bağlı kısa not..."
                      value={data.ek_not}
                      onChange={(e) => setField(portal.key, "ek_not", e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
                {editMode && (
                  <button
                    type="button"
                    onClick={() => handleSave(portal)}
                    disabled={savingKey === portal.key}
                    className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[12px] font-medium hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingKey === portal.key ? "Kaydediliyor..." : "Kaydet"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenPortal(portal)}
                  className="flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-[12px] font-semibold text-white hover:bg-blue-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Giriş Yap
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
