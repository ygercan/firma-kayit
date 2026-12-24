import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpCircle,
  Building2,
  Database,
  Download,
  Lock,
  Minus,
  Moon,
  PanelLeft,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  Square,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Update } from "@tauri-apps/plugin-updater";
import { api, getServerUrl, setServerUrl } from "./lib/api";
import { checkForAppUpdate, installAndRelaunch, isTauriRuntime } from "./lib/updater";
import {
  createEmptyFirm,
  type FirmDetail,
  type FirmListItem,
  type Stats,
} from "./types/firm";
import { NewFirmModal } from "./components/NewFirmModal";
import { ServerSettingsModal } from "./components/ServerSettingsModal";
import { FirmaBilgileriTab } from "./components/tabs/FirmaBilgileriTab";
import { FaaliyetBilgileriTab } from "./components/tabs/FaaliyetBilgileriTab";
import { SgkIskurTab } from "./components/tabs/SgkIskurTab";
import {
  BankaHesaplariTab,
  NotlarTab,
  TaseronTab,
} from "./components/tabs/ChildTablesTabs";
import { HizliGirisTab } from "./components/tabs/HizliGirisTab";

type TabId =
  | "firma"
  | "faaliyet"
  | "taseron"
  | "sgk"
  | "banka"
  | "notlar"
  | "hizli_giris";

type StatusFilter = "all" | "active" | "passive";
type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "firma_kayit_theme";

const TABS: { id: TabId; label: string }[] = [
  { id: "firma", label: "Firma Bilgileri" },
  { id: "faaliyet", label: "Faaliyet" },
  { id: "taseron", label: "Taşeron / Kurumlar" },
  { id: "sgk", label: "SGK Bilgileri" },
  { id: "banka", label: "Banka Hesapları" },
  { id: "notlar", label: "Notlar" },
  { id: "hizli_giris", label: "Hızlı Giriş" },
];

export default function App() {
  const [firms, setFirms] = useState<FirmListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [firm, setFirm] = useState<FirmDetail | null>(null);
  const [stats, setStats] = useState<Stats>({
    toplam_defter: 0,
    genel_muhasebe: 0,
    e_defter: 0,
    isletme: 0,
    serbest_meslek: 0,
    aktif_firma: 0,
  });
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [activeTab, setActiveTab] = useState<TabId>("firma");
  const [dirty, setDirty] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newFirmOpen, setNewFirmOpen] = useState(false);
  const [serverUrl, setServerUrlState] = useState(getServerUrl());
  const [liveSync, setLiveSync] = useState(false);
  const [remoteConflict, setRemoteConflict] = useState(false);
  const [newBranch, setNewBranch] = useState({ kod: "", ad: "" });
  const [addingBranch, setAddingBranch] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPinned, setDrawerPinned] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const handleWinAction = async (action: "min" | "max" | "close") => {
    if (!isTauriRuntime()) return;
    try {
      const win = getCurrentWindow();
      if (action === "min") await win.minimize();
      else if (action === "max") await win.toggleMaximize();
      else await win.close();
    } catch {
      // ignore outside native window
    }
  };

  const runUpdateCheck = useCallback(
    async (silent = false) => {
      if (!isTauriRuntime()) {
        if (!silent) showToast("ok", "Güncelleme kontrolü masaüstü uygulamasında çalışır.");
        return;
      }
      setCheckingUpdate(true);
      try {
        const upd = await checkForAppUpdate();
        setAvailableUpdate(upd);
        if (upd) {
          showToast("ok", `Yeni sürüm mevcut: v${upd.version}`);
        } else if (!silent) {
          showToast("ok", "Uygulamanız güncel.");
        }
      } catch (err: any) {
        if (!silent) {
          showToast("err", `Güncelleme kontrolü başarısız: ${err.message}`);
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    [showToast]
  );

  const handleInstallUpdate = async () => {
    if (!availableUpdate) return;
    if (
      dirty &&
      !window.confirm("Kaydedilmemiş değişiklikler var. Güncelleme kurulsun mu?")
    ) {
      return;
    }

    try {
      const h = await api.health();
      if (h?.version && h.version !== availableUpdate.version) {
        const updateSrv = window.confirm(
          `Sunucu sürümü v${h.version}. İstemci v${availableUpdate.version} sürümüne güncellenirken sunucu da güncellensin mi?\n\n(Tüm ofis bağlantıları 3–5 saniye kopacaktır.)`
        );
        if (updateSrv) {
          try {
            const res = await api.applyServerUpdate();
            showToast("ok", res.message || "Sunucu güncellemesi başlatıldı.");
          } catch (srvErr: any) {
            showToast("err", `Sunucu güncellemesi tetiklenemedi: ${srvErr.message}`);
          }
        }
      }
    } catch {
      // ignore if server is unreachable while updating client
    }

    setInstallingUpdate(true);
    setUpdateProgress(0);
    try {
      await installAndRelaunch(availableUpdate, (pct) => setUpdateProgress(pct));
    } catch (err: any) {
      setInstallingUpdate(false);
      setUpdateProgress(null);
      showToast("err", `Güncelleme yüklenemedi: ${err.message}`);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      runUpdateCheck(true);
    }, 2500);
    return () => window.clearTimeout(t);
  }, [runUpdateCheck]);

  const loadListAndStats = useCallback(
    async (search = query) => {
      try {
        const [list, st] = await Promise.all([
          api.listFirms(search),
          api.stats(),
        ]);
        setFirms(list);
        setStats(st);
        setConnected(true);
      } catch (err: any) {
        setConnected(false);
        showToast("err", `Sunucuya bağlanılamadı: ${err.message}`);
      }
    },
    [query, showToast]
  );

  useEffect(() => {
    loadListAndStats("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const es = new EventSource(`${serverUrl}/api/events`);
    es.onopen = () => {
      setLiveSync(true);
      setConnected(true);
    };
    es.onerror = () => {
      setLiveSync(false);
    };
    es.onmessage = (e) => {
      try {
        const evt = JSON.parse(e.data);
        if (evt?.type === "firms_changed") {
          loadListAndStats(query);
          if (evt.firm_id && evt.firm_id === selectedId) {
            if (evt.action === "delete") {
              setSelectedId("");
              setFirm(null);
              setDirty(false);
              setRemoteConflict(false);
              showToast("err", "Açık olan firma başka bir kullanıcı tarafından silindi.");
            } else if (dirty) {
              setRemoteConflict(true);
            } else {
              api
                .getFirm(evt.firm_id)
                .then((detail) => {
                  setFirm(detail);
                  setRemoteConflict(false);
                })
                .catch(() => {});
            }
          }
        }
      } catch {
        // ignore ping/parse errors
      }
    };
    return () => {
      es.close();
      setLiveSync(false);
    };
  }, [serverUrl, query, selectedId, dirty, loadListAndStats, showToast]);

  const filteredFirms = useMemo(() => {
    if (statusFilter === "active") return firms.filter((f) => f.aktif);
    if (statusFilter === "passive") return firms.filter((f) => !f.aktif);
    return firms;
  }, [firms, statusFilter]);

  const handleSearch = (val: string) => {
    setQuery(val);
    api
      .listFirms(val)
      .then((list) => {
        setFirms(list);
        setConnected(true);
      })
      .catch(() => setConnected(false));
  };

  const selectFirm = async (id: string) => {
    if (id === selectedId) {
      if (!drawerPinned) setDrawerOpen(false);
      return;
    }
    if (
      dirty &&
      !window.confirm("Kaydedilmemiş değişiklikler var. Yine de başka firmaya geçilsin mi?")
    ) {
      return;
    }
    try {
      const detail = await api.getFirm(id);
      setSelectedId(detail.id);
      setFirm(detail);
      setDirty(false);
      setEditMode(false);
      setAddingBranch(false);
      if (!drawerPinned) setDrawerOpen(false);
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  const refreshCurrentFirm = async () => {
    if (!firm?.id) return;
    const detail = await api.getFirm(firm.id);
    setFirm(detail);
    setDirty(false);
    await loadListAndStats(query);
  };

  const handleCancelEdit = async () => {
    setAddingBranch(false);
    if (dirty && firm?.id) {
      await refreshCurrentFirm();
    }
    setDirty(false);
    setEditMode(false);
  };

  const handleCreateFromModal = async (payload: FirmDetail) => {
    const created = await api.createFirm(payload);
    await loadListAndStats(query);
    setSelectedId(created.id);
    setFirm(created);
    setActiveTab("firma");
    setDirty(false);
    setEditMode(false);
    if (!drawerPinned) setDrawerOpen(false);
    showToast("ok", `Yeni firma oluşturuldu: ${created.tanitici_ad}`);
  };

  const handleSave = useCallback(async () => {
    if (!firm || !editMode) return;
    const nextTanitici =
      firm.tanitici_ad.trim() || `${firm.unvan_ad} ${firm.unvan_soyad}`.trim();
    if (!nextTanitici) {
      showToast("err", "Firma unvanı zorunludur.");
      setActiveTab("firma");
      return;
    }
    setSaving(true);
    try {
      const payload = { ...firm, tanitici_ad: nextTanitici };
      const saved = await api.updateFirm(firm.id, payload);
      setFirm(saved);
      setSelectedId(saved.id);
      setDirty(false);
      setEditMode(false);
      setAddingBranch(false);
      await loadListAndStats(query);
      showToast("ok", `Kaydedildi (v${saved.version}): ${saved.tanitici_ad}`);
    } catch (err: any) {
      showToast("err", err.message);
    } finally {
      setSaving(false);
    }
  }, [editMode, firm, loadListAndStats, query, showToast]);

  const handleDelete = async () => {
    if (!firm?.id) return;
    if (!window.confirm(`"${firm.tanitici_ad}" kaydı silinecek. Emin misiniz?`)) {
      return;
    }
    try {
      await api.deleteFirm(firm.id);
      showToast("ok", "Firma silindi.");
      setSelectedId("");
      setFirm(null);
      setDirty(false);
      setEditMode(false);
      setDrawerOpen(true);
      await loadListAndStats(query);
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDrawerOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape" && drawerOpen && !drawerPinned && !newFirmOpen && !settingsOpen) {
        setDrawerOpen(false);
        return;
      }
      if (e.key === "F10" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s")) {
        if (firm && editMode) {
          e.preventDefault();
          handleSave();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, drawerPinned, editMode, firm, handleSave, newFirmOpen, settingsOpen]);

  const updateFirm = (updater: (prev: FirmDetail) => FirmDetail) => {
    setFirm((prev) => updater(prev ?? createEmptyFirm()));
    setDirty(true);
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firm?.id || !newBranch.kod.trim() || !newBranch.ad.trim()) return;
    try {
      await api.addBranch(firm.id, {
        kod: newBranch.kod,
        ad: newBranch.ad,
        unvan: "",
        adres: "",
      });
      setNewBranch({ kod: "", ad: "" });
      setAddingBranch(false);
      await refreshCurrentFirm();
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  const saveServerConfig = async (nextUrl: string) => {
    const cleaned = setServerUrl(nextUrl);
    setServerUrlState(cleaned);
    setSettingsOpen(false);
    setSelectedId("");
    setFirm(null);
    setDirty(false);
    setRemoteConflict(false);
    setDrawerOpen(true);
    await loadListAndStats("");
    showToast("ok", `Sunucu güncellendi: ${cleaned}`);
  };

  const firmListContent = (
    <div className="flex h-full flex-col">
      <div className="border-b p-3 space-y-2.5" style={{ borderColor: "var(--lg-border-subtle)" }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--lg-text-muted)" }}>
              Firmalar
            </h2>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                background: "var(--lg-accent-soft)",
                color: "var(--lg-accent)",
              }}
            >
              {filteredFirms.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDrawerPinned((p) => !p)}
              className={`glass-btn p-1.5 ${drawerPinned ? "text-blue-600" : ""}`}
              title={drawerPinned ? "Sabitlemeyi Kaldır" : "Çekmeceyi Sabitle"}
            >
              {drawerPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setNewFirmOpen(true)}
              className="glass-primary flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Yeni
            </button>
            {!drawerPinned && (
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="glass-btn p-1.5"
                title="Kapat (Esc)"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: "var(--lg-text-soft)" }}
          />
          <input
            className="field-input py-1.5 pl-8 pr-2.5"
            placeholder="Firma, VKN veya TCKN ara... (Ctrl+K)"
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
          />
        </div>

        <div className="glass-dock w-full grid grid-cols-3 text-[11px]">
          {(
            [
              ["all", "Tümü"],
              ["active", "Aktif"],
              ["passive", "Pasif"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-full py-1 font-medium transition ${
                statusFilter === key ? "glass-pill-active" : ""
              }`}
              style={statusFilter === key ? undefined : { color: "var(--lg-text-muted)" }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {filteredFirms.length === 0 ? (
          <div className="p-6 text-center text-[12px]" style={{ color: "var(--lg-text-soft)" }}>
            {query ? "Aramanıza uygun firma bulunamadı." : "Henüz kayıtlı firma yok."}
          </div>
        ) : (
          filteredFirms.map((f) => {
            const isSel = f.id === selectedId;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => selectFirm(f.id)}
                className="w-full text-left px-3 py-2.5 rounded-xl transition border"
                style={{
                  background: isSel ? "var(--lg-accent-soft)" : "var(--lg-surface-soft)",
                  borderColor: isSel ? "var(--lg-accent-border)" : "var(--lg-border-subtle)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="text-[12px] font-semibold leading-snug break-words"
                    style={{ color: isSel ? "var(--lg-accent)" : "var(--lg-text)" }}
                  >
                    {f.tanitici_ad}
                  </span>
                  {!f.aktif && (
                    <span
                      className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        background: "var(--lg-surface-hover)",
                        color: "var(--lg-text-soft)",
                      }}
                    >
                      Pasif
                    </span>
                  )}
                </div>
                {(f.unvan_ad || f.unvan_soyad) && (
                  <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--lg-text-soft)" }}>
                    {f.unvan_ad} {f.unvan_soyad}
                  </div>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                  {(f.vkn || f.tckn) && (
                    <span
                      className="font-mono px-1.5 py-0.5 rounded-md"
                      style={{
                        background: "var(--lg-surface-hover)",
                        color: "var(--lg-text-muted)",
                      }}
                    >
                      {f.vkn || f.tckn}
                    </span>
                  )}
                  <span
                    className="rounded-md px-1.5 py-0.5"
                    style={{
                      background: "var(--lg-surface-hover)",
                      color: "var(--lg-text-muted)",
                    }}
                  >
                    {f.defter_turu === "İşletme Defteri" ? "İşletme" : "Bilanço"}
                  </span>
                  {f.e_defter && (
                    <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300 font-medium">
                      E-Defter
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="glass-shell flex h-screen flex-col overflow-hidden">
      {/* Çerçevesiz Liquid Glass Üst Başlık & Araç Çubuğu */}
      <header
        className="glass-bar flex h-12 shrink-0 items-center justify-between gap-2 px-3 select-none"
        data-tauri-drag-region
      >
        <div className="flex items-center gap-2 min-w-0" data-tauri-drag-region>
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="glass-btn flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-semibold"
            title="Firmalar Çekmecesini Aç / Kapat (Ctrl+K)"
          >
            <PanelLeft className="h-3.5 w-3.5" style={{ color: "var(--lg-accent)" }} />
            <span className="hidden sm:inline">Firmalar</span>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                background: "var(--lg-accent-soft)",
                color: "var(--lg-accent)",
              }}
            >
              {firms.length}
            </span>
          </button>

          <div className="flex items-center gap-2 ml-1 min-w-0" data-tauri-drag-region>
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
              style={{
                background: "var(--lg-accent)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.35)",
              }}
              data-tauri-drag-region
            >
              <Database className="h-4 w-4" />
            </div>
            <div className="flex items-baseline gap-2 min-w-0" data-tauri-drag-region>
              <h1 className="truncate text-[13.5px] font-bold" data-tauri-drag-region>
                Firma Kayıt Sistemi
              </h1>
              <span
                className="hidden md:inline text-[11px]"
                style={{ color: "var(--lg-text-soft)" }}
                data-tauri-drag-region
              >
                v0.9.0 • Ofis İçi
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {availableUpdate ? (
            <button
              type="button"
              onClick={handleInstallUpdate}
              disabled={installingUpdate}
              className="flex items-center gap-1 rounded-[10px] bg-emerald-600 px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-emerald-700 shadow-sm disabled:opacity-70"
            >
              <ArrowUpCircle className="h-3.5 w-3.5" />
              {installingUpdate
                ? updateProgress !== null
                  ? `%${updateProgress}`
                  : "..."
                : `v${availableUpdate.version}`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => runUpdateCheck(false)}
              disabled={checkingUpdate}
              className="glass-btn flex items-center gap-1 px-2 py-1.5 text-[11.5px]"
              title="Güncellemeleri Kontrol Et"
            >
              <ArrowUpCircle className="h-3.5 w-3.5" style={{ color: "var(--lg-text-soft)" }} />
              <span className="hidden lg:inline">
                {checkingUpdate ? "Kontrol..." : "Güncelleme"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => loadListAndStats(query)}
            className="glass-btn p-1.5"
            title="Listeyi Yenile"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                const res = await fetch(api.backupUrl());
                if (!res.ok) throw new Error(`Sunucu hatası (${res.status})`);
                const blob = await res.blob();
                const cd = res.headers.get("content-disposition") || "";
                const match = cd.match(/filename="([^"]+)"/i);
                const filename = match?.[1] || `firma-kayit-yedek-${new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "")}.db`;
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                showToast("ok", `Yedek indirildi: ${filename}`);
              } catch (err: any) {
                showToast("err", `Yedek alınamadı: ${err.message || err}`);
              }
            }}
            className="glass-btn flex items-center gap-1 px-2 py-1.5 text-[11.5px]"
            title="Veritabanı Yedeği İndir"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Yedek</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="glass-btn flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px]"
            title={
              liveSync
                ? "Sunucu bağlı (Canlı Senkron Aktif)"
                : "Sunucu Bağlantı ve Teşhis"
            }
          >
            <Server className="h-3.5 w-3.5" />
            <span
              className={`h-2 w-2 rounded-full ${
                connected === true
                  ? liveSync
                    ? "bg-emerald-500"
                    : "bg-sky-500"
                  : connected === false
                  ? "bg-red-500"
                  : "bg-amber-400"
              }`}
            />
            <span className="hidden xl:inline">
              {liveSync ? "Canlı" : "Sunucu"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            className="glass-btn p-1.5"
            title={theme === "light" ? "Füme Gece Temasına Geç" : "Buzlu Açık Temaya Geç"}
          >
            {theme === "light" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>

          {isTauriRuntime() && (
            <div
              className="ml-1 flex items-center gap-0.5 pl-1.5 border-l"
              style={{ borderColor: "var(--lg-border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => handleWinAction("min")}
                className="win-ctrl"
                title="Küçült"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleWinAction("max")}
                className="win-ctrl"
                title="Büyüt / Geri Yükle"
              >
                <Square className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => handleWinAction("close")}
                className="win-ctrl win-ctrl-close"
                title="Kapat"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Ana İçerik + Kayan / Sabitlenebilir Firma Çekmecesi */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Sabitlenmiş (Pinned) Çekmece */}
        {drawerOpen && drawerPinned && (
          <aside className="glass-drawer w-80 shrink-0 h-full overflow-hidden">
            {firmListContent}
          </aside>
        )}

        {/* Kayan (Slide-Over) Çekmece */}
        {drawerOpen && !drawerPinned && (
          <div className="absolute inset-0 z-30 flex">
            <aside className="glass-drawer relative z-10 w-80 max-w-[85vw] h-full overflow-hidden">
              {firmListContent}
            </aside>
            <div
              className="glass-backdrop flex-1"
              onClick={() => setDrawerOpen(false)}
            />
          </div>
        )}

        {/* Ana Firma Çalışma Alanı */}
        <section className="flex flex-1 min-w-0 flex-col overflow-hidden">
          {!firm ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="glass-card flex h-16 w-16 items-center justify-center mb-4">
                <Building2 className="h-8 w-8" style={{ color: "var(--lg-accent)" }} />
              </div>
              <h2 className="text-[16px] font-semibold">
                Bir firma seçin
              </h2>
              <p className="mt-1 max-w-sm text-[12px]" style={{ color: "var(--lg-text-soft)" }}>
                Sol üstteki <strong>Firmalar</strong> butonuna veya <strong>Ctrl+K</strong> tuşuna basarak listeden bir firma seçebilir ya da yeni firma oluşturabilirsiniz.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="glass-btn flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
                >
                  <PanelLeft className="h-4 w-4" />
                  Firmalar Listesi
                </button>
                <button
                  type="button"
                  onClick={() => setNewFirmOpen(true)}
                  className="glass-primary flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Yeni Firma
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Firma Üst Kartı */}
              <div className="px-3.5 pt-3 shrink-0">
                <div className="glass-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="truncate text-[15px] font-bold">
                          {firm.tanitici_ad}
                        </h2>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            firm.aktif
                              ? "bg-emerald-500/15 text-emerald-700 border border-emerald-500/25"
                              : "bg-slate-500/15 text-slate-600 border border-slate-500/25"
                          }`}
                        >
                          {firm.aktif ? "Aktif" : "Pasif"}
                        </span>
                        {!editMode ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border"
                            style={{
                              background: "var(--lg-surface-soft)",
                              borderColor: "var(--lg-border-subtle)",
                              color: "var(--lg-text-muted)",
                            }}
                          >
                            <Lock className="h-2.5 w-2.5" />
                            Salt Okunur
                          </span>
                        ) : dirty ? (
                          <span className="rounded-full bg-amber-500/20 border border-amber-500/35 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                            Kaydedilmedi
                          </span>
                        ) : (
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold border"
                            style={{
                              background: "var(--lg-accent-soft)",
                              borderColor: "var(--lg-accent-border)",
                              color: "var(--lg-accent)",
                            }}
                          >
                            Düzeltme Modu
                          </span>
                        )}
                      </div>
                      <div
                        className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px]"
                        style={{ color: "var(--lg-text-soft)" }}
                      >
                        <span>
                          {firm.unvan_ad} {firm.unvan_soyad}
                        </span>
                        {firm.vkn && <span className="font-mono">VKN: {firm.vkn}</span>}
                        {firm.tckn && <span className="font-mono">TCKN: {firm.tckn}</span>}
                        <span>v{firm.version}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!editMode ? (
                        <button
                          type="button"
                          onClick={() => setEditMode(true)}
                          className="flex items-center gap-1 rounded-[10px] bg-amber-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-amber-700 shadow-sm transition"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Düzelt
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            disabled={saving}
                            className="glass-btn px-2.5 py-1.5 text-[12px] font-medium"
                          >
                            Vazgeç
                          </button>
                          <button
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
                            className={`glass-primary flex items-center gap-1 px-3 py-1.5 text-[12px] font-semibold ${
                              dirty ? "ring-2 ring-blue-400/50" : ""
                            }`}
                          >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? "Kaydediliyor..." : "Kaydet (F10)"}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={handleDelete}
                        className="glass-danger flex items-center gap-1 px-2.5 py-1.5 text-[12px] font-medium"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Sil
                      </button>
                    </div>
                  </div>

                  {/* Şube Şeridi */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-semibold mr-1" style={{ color: "var(--lg-text-soft)" }}>
                      Şubeler:
                    </span>
                    {firm.branches.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 border"
                        style={{
                          background: "var(--lg-accent-soft)",
                          borderColor: "var(--lg-accent-border)",
                          color: "var(--lg-text)",
                        }}
                      >
                        {b.kod} - {b.ad}
                        {editMode && firm.branches.length > 1 && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteBranch(firm.id, b.id);
                              await refreshCurrentFirm();
                            }}
                            className="text-red-500 hover:text-red-700"
                            title="Şubeyi Sil"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                    {editMode &&
                      (addingBranch ? (
                        <form
                          onSubmit={handleAddBranch}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            className="field-input w-12 py-0.5 text-[11px]"
                            placeholder="Kod"
                            value={newBranch.kod}
                            onChange={(e) =>
                              setNewBranch({ ...newBranch, kod: e.target.value })
                            }
                          />
                          <input
                            className="field-input w-28 py-0.5 text-[11px]"
                            placeholder="Şube adı"
                            value={newBranch.ad}
                            onChange={(e) =>
                              setNewBranch({ ...newBranch, ad: e.target.value })
                            }
                          />
                          <button
                            type="submit"
                            className="glass-primary px-2 py-0.5 text-[11px]"
                          >
                            Ekle
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingBranch(false)}
                            className="glass-btn px-1.5 py-0.5 text-[11px]"
                          >
                            ×
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAddingBranch(true)}
                          className="glass-btn px-2 py-0.5 text-[11px]"
                        >
                          + Şube
                        </button>
                      ))}
                  </div>
                </div>
              </div>

              {remoteConflict && (
                <div className="mx-3.5 mt-2 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-[12px]">
                  <span>
                    Bu firma başka bir kullanıcı tarafından güncellendi. Kaydetmeden önce yenilemeniz önerilir.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRemoteConflict(false);
                      refreshCurrentFirm();
                    }}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                  >
                    Yenile
                  </button>
                </div>
              )}

              {/* Kapsül Sekme Dok */}
              <nav className="flex shrink-0 overflow-x-auto px-3.5 pt-2.5 pb-1">
                <div className="glass-dock">
                  {TABS.map((t) => {
                    const active = activeTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] transition ${
                          active ? "glass-pill-active" : ""
                        }`}
                        style={active ? undefined : { color: "var(--lg-text-muted)" }}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </nav>

              {/* Sekme İçeriği */}
              <main className="flex-1 overflow-y-auto px-3.5 py-2.5">
                {activeTab === "hizli_giris" ? (
                  <HizliGirisTab
                    firm={firm}
                    editMode={editMode}
                    onSuccess={(m) => showToast("ok", m)}
                    onError={(m) => showToast("err", m)}
                  />
                ) : (
                  <fieldset
                    disabled={!editMode}
                    className="block border-0 p-0 m-0 min-w-0"
                  >
                    {activeTab === "firma" && (
                      <FirmaBilgileriTab firm={firm} onChange={updateFirm} />
                    )}
                    {activeTab === "faaliyet" && (
                      <FaaliyetBilgileriTab firm={firm} onChange={updateFirm} />
                    )}
                    {activeTab === "sgk" && (
                      <SgkIskurTab firm={firm} onChange={updateFirm} />
                    )}
                    {activeTab === "taseron" && (
                      <TaseronTab
                        firm={firm}
                        onRefresh={refreshCurrentFirm}
                        onError={(m) => showToast("err", m)}
                      />
                    )}
                    {activeTab === "banka" && (
                      <BankaHesaplariTab
                        firm={firm}
                        onRefresh={refreshCurrentFirm}
                        onError={(m) => showToast("err", m)}
                      />
                    )}
                    {activeTab === "notlar" && (
                      <NotlarTab
                        firm={firm}
                        onRefresh={refreshCurrentFirm}
                        onError={(m) => showToast("err", m)}
                      />
                    )}
                  </fieldset>
                )}
              </main>
            </>
          )}
        </section>
      </div>

      {/* Yeni Firma Popup Modal */}
      <NewFirmModal
        open={newFirmOpen}
        onClose={() => setNewFirmOpen(false)}
        onCreate={handleCreateFromModal}
      />

      {/* Toast Bildirim */}
      {toast && (
        <div
          className={`fixed bottom-10 right-4 z-50 rounded-xl px-3.5 py-2 text-[12px] font-medium text-white shadow-lg ${
            toast.type === "ok" ? "bg-emerald-700" : "bg-red-700"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Sunucu Ayarları ve Teşhis Modal */}
      <ServerSettingsModal
        open={settingsOpen}
        initialUrl={serverUrl}
        onClose={() => setSettingsOpen(false)}
        onSaveUrl={saveServerConfig}
      />
    </div>
  );
}
