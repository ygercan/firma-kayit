import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpCircle,
  Bell,
  Building2,
  Database,
  Download,
  FileSpreadsheet,
  Lock,
  Minus,
  Moon,
  PanelLeft,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Server,
  Square,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Update } from "@tauri-apps/plugin-updater";
import { api, getServerUrl, setServerUrl } from "./lib/api";
import { checkForAppUpdate, installAndRelaunch, isTauriRuntime } from "./lib/updater";
import {
  createEmptyFirm,
  type ExpiringOfficial,
  type FirmDetail,
  type FirmListItem,
} from "./types/firm";
import { CopyButton } from "./components/CopyButton";
import { FirmPrintModal } from "./components/FirmPrintModal";
import { ImportFirmsModal } from "./components/ImportFirmsModal";
import { NewFirmModal } from "./components/NewFirmModal";
import { ServerSettingsModal } from "./components/ServerSettingsModal";
import { FirmaBilgileriTab } from "./components/tabs/FirmaBilgileriTab";
import { FaaliyetBilgileriTab } from "./components/tabs/FaaliyetBilgileriTab";
import { OrtakYetkililerTab } from "./components/tabs/OrtakYetkililerTab";
import { SgkIskurTab } from "./components/tabs/SgkIskurTab";
import {
  BankaHesaplariTab,
  NotlarTab,
  TaseronTab,
} from "./components/tabs/ChildTablesTabs";
import { HizliGirisTab } from "./components/tabs/HizliGirisTab";

type TabId =
  | "genel"
  | "ortak_yetkili"
  | "sgk_taseron"
  | "hizli_giris"
  | "finans_notlar";

type StatusFilter = "all" | "active" | "passive";
type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "firma_kayit_theme";

const TABS: { id: TabId; label: string }[] = [
  { id: "genel", label: "Genel" },
  { id: "ortak_yetkili", label: "Ortak / Yetkililer" },
  { id: "sgk_taseron", label: "SGK & Taşeron" },
  { id: "hizli_giris", label: "Hızlı Giriş" },
  { id: "finans_notlar", label: "Finans & Notlar" },
];

export default function App() {
  const [firms, setFirms] = useState<FirmListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [firm, setFirm] = useState<FirmDetail | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [activeTab, setActiveTab] = useState<TabId>("genel");
  const [dirty, setDirty] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newFirmOpen, setNewFirmOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [serverUrl, setServerUrlState] = useState(getServerUrl());
  const [liveSync, setLiveSync] = useState(false);
  const [remoteConflict, setRemoteConflict] = useState(false);
  const [newBranch, setNewBranch] = useState({ kod: "", ad: "" });
  const [addingBranch, setAddingBranch] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [expiring, setExpiring] = useState<ExpiringOfficial[]>([]);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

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

  const loadExpiringAlerts = useCallback(async (notifyDesktop = false) => {
    try {
      const list = await api.listExpiringOfficials(30);
      setExpiring(list);

      if (notifyDesktop && isTauriRuntime() && list.length > 0) {
        const todayKey = `firma_kayit_notified_${new Date().toISOString().slice(0, 10)}`;
        if (localStorage.getItem(todayKey) !== "1") {
          const top = list[0];
          const dayText =
            top.kalan_gun <= 0
              ? `yetki süresi ${Math.abs(top.kalan_gun)} gün önce dolmuştur!`
              : `${top.kalan_gun} gün içinde yetki süresi dolacaktır.`;
          const body =
            list.length === 1
              ? `${top.ad_soyad} / ${top.firm_name}${top.gorev ? ` / ${top.gorev}` : ""} — ${dayText}`
              : `${top.ad_soyad} / ${top.firm_name} — ${dayText} (+${list.length - 1} yetkili daha)`;
          try {
            await invoke("send_desktop_notification", {
              title: "Yetki Süresi Uyarısı",
              body,
            });
            localStorage.setItem(todayKey, "1");
          } catch {
            // ignore OS notification permission errors
          }
        }
      }
    } catch {
      // ignore transient alert load errors
    }
  }, []);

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
      // ignore if server unreachable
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

  const loadList = useCallback(
    async (search = query) => {
      try {
        const list = await api.listFirms(search);
        setFirms(list);
        setConnected(true);
      } catch (err: any) {
        setConnected(false);
        showToast("err", `Sunucuya bağlanılamadı: ${err.message}`);
      }
    },
    [query, showToast]
  );

  useEffect(() => {
    (async () => {
      try {
        if (isTauriRuntime() && !localStorage.getItem("firma_kayit_server_url")) {
          const setupUrl = await invoke<string | null>("read_setup_server_url");
          if (setupUrl) {
            const cleaned = setServerUrl(setupUrl);
            setServerUrlState(cleaned);
          }
        }
      } catch {
        // ignore if setup config does not exist
      }
      await Promise.all([loadList(""), loadExpiringAlerts(true)]);
    })();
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
          loadList(query);
          loadExpiringAlerts(false);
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
  }, [serverUrl, query, selectedId, dirty, loadList, loadExpiringAlerts, showToast]);

  const filteredFirms = useMemo(() => {
    if (statusFilter === "active") return firms.filter((f) => f.aktif);
    if (statusFilter === "passive") return firms.filter((f) => !f.aktif);
    return firms;
  }, [firms, statusFilter]);

  const expiringFirmIds = useMemo(() => new Set(expiring.map((x) => x.firm_id)), [expiring]);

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

  const selectFirm = async (id: string, targetTab?: TabId) => {
    if (id === selectedId) {
      if (targetTab) setActiveTab(targetTab);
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
      if (targetTab) setActiveTab(targetTab);
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  const refreshCurrentFirm = async () => {
    if (!firm?.id) return;
    const detail = await api.getFirm(firm.id);
    setFirm(detail);
    setDirty(false);
    await Promise.all([loadList(query), loadExpiringAlerts(false)]);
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
    await loadList(query);
    setSelectedId(created.id);
    setFirm(created);
    setActiveTab("genel");
    setDirty(false);
    setEditMode(false);
    showToast("ok", `Yeni firma oluşturuldu: ${created.tanitici_ad}`);
  };

  const handleSave = useCallback(async () => {
    if (!firm || !editMode) return;
    const nextTanitici =
      firm.tanitici_ad.trim() || `${firm.unvan_ad} ${firm.unvan_soyad}`.trim();
    if (!nextTanitici) {
      showToast("err", "Firma unvanı zorunludur.");
      setActiveTab("genel");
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
      await loadList(query);
      showToast("ok", `Kaydedildi (v${saved.version}): ${saved.tanitici_ad}`);
    } catch (err: any) {
      showToast("err", err.message);
    } finally {
      setSaving(false);
    }
  }, [editMode, firm, loadList, query, showToast]);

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
      await Promise.all([loadList(query), loadExpiringAlerts(false)]);
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSidebarVisible(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 30);
        return;
      }
      if (e.key === "Escape" && alertsOpen) {
        setAlertsOpen(false);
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
  }, [alertsOpen, editMode, firm, handleSave]);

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
    await Promise.all([loadList(""), loadExpiringAlerts(true)]);
    showToast("ok", `Sunucu güncellendi: ${cleaned}`);
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await fetch(api.backupUrl());
      if (!res.ok) throw new Error(`Sunucu hatası (${res.status})`);
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const filename =
        match?.[1] ||
        `firma-kayit-yedek-${new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "")}.db`;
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
  };

  return (
    <div className="glass-shell flex h-screen flex-col overflow-hidden">
      {/* Çerçevesiz Üst Başlık & Araç Çubuğu */}
      <header
        className="glass-bar relative z-40 flex h-11 shrink-0 items-center justify-between gap-2 px-3 select-none"
        data-tauri-drag-region
      >
        <div className="flex items-center gap-2 min-w-0" data-tauri-drag-region>
          <button
            type="button"
            onClick={() => setSidebarVisible((v) => !v)}
            className="glass-btn p-1.5"
            title={sidebarVisible ? "Firma Listesini Gizle" : "Firma Listesini Göster"}
          >
            <PanelLeft className="h-3.5 w-3.5" style={{ color: "var(--lg-accent)" }} />
          </button>

          <div
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white"
            style={{ background: "var(--lg-accent)" }}
            data-tauri-drag-region
          >
            <Database className="h-3.5 w-3.5" />
          </div>
          <div className="flex items-baseline gap-2 min-w-0" data-tauri-drag-region>
            <h1 className="truncate text-[13px] font-bold" data-tauri-drag-region>
              Firma Kayıt Sistemi
            </h1>
            <span
              className="hidden md:inline text-[11px]"
              style={{ color: "var(--lg-text-soft)" }}
              data-tauri-drag-region
            >
              v0.10.0
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Yetki Süresi Uyarı Rozeti */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              className="glass-btn relative flex items-center gap-1 px-2 py-1.5 text-[11.5px]"
              title="Yaklaşan Yetki Süresi Uyarıları"
            >
              <Bell
                className="h-3.5 w-3.5"
                style={{ color: expiring.length > 0 ? "#d97706" : "var(--lg-text-soft)" }}
              />
              {expiring.length > 0 && (
                <span className="rounded-full bg-amber-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {expiring.length}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="glass-modal absolute right-0 top-9 z-50 w-80 p-3 space-y-2">
                <div className="flex items-center justify-between border-b pb-1.5" style={{ borderColor: "var(--lg-border-subtle)" }}>
                  <span className="text-[12px] font-bold">Yetki Süresi Uyarıları (30 gün)</span>
                  <button type="button" onClick={() => setAlertsOpen(false)} className="copy-btn">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {expiring.length === 0 ? (
                  <div className="py-4 text-center text-[11.5px]" style={{ color: "var(--lg-text-soft)" }}>
                    30 gün içinde süresi dolacak yetkili yok.
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto divide-y" style={{ borderColor: "var(--lg-border-subtle)" }}>
                    {expiring.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          selectFirm(a.firm_id, "ortak_yetkili");
                        }}
                        className="w-full text-left py-2 px-1.5 rounded-lg hover:bg-black/5 transition"
                      >
                        <div className="text-[12px] font-semibold">
                          {a.ad_soyad}
                          {a.gorev ? ` • ${a.gorev}` : ""}
                        </div>
                        <div className="text-[11px]" style={{ color: "var(--lg-text-soft)" }}>
                          {a.firm_name}
                        </div>
                        <div
                          className={`text-[11px] font-semibold mt-0.5 ${
                            a.kalan_gun <= 0 ? "text-red-600" : "text-amber-700"
                          }`}
                        >
                          {a.kalan_gun <= 0
                            ? `Süresi doldu (${Math.abs(a.kalan_gun)} gün önce)`
                            : `${a.kalan_gun} gün içinde dolacaktır (${a.bitis_tarihi})`}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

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
            onClick={() => {
              loadList(query);
              loadExpiringAlerts(false);
            }}
            className="glass-btn p-1.5"
            title="Listeyi Yenile"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="glass-btn flex items-center gap-1 px-2 py-1.5 text-[11.5px]"
            title="Excel / CSV ile Firma İçe Aktar"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span className="hidden lg:inline">İçe Aktar</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadBackup}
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
            title={liveSync ? "Sunucu bağlı (Canlı Senkron Aktif)" : "Sunucu Bağlantı ve Teşhis"}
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
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            className="glass-btn p-1.5"
            title={theme === "light" ? "Füme Gece Temasına Geç" : "Buzlu Açık Temaya Geç"}
          >
            {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>

          {isTauriRuntime() && (
            <div
              className="ml-1 flex items-center gap-0.5 pl-1.5 border-l"
              style={{ borderColor: "var(--lg-border-subtle)" }}
            >
              <button type="button" onClick={() => handleWinAction("min")} className="win-ctrl" title="Küçült">
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => handleWinAction("max")} className="win-ctrl" title="Büyüt / Geri Yükle">
                <Square className="h-3 w-3" />
              </button>
              <button type="button" onClick={() => handleWinAction("close")} className="win-ctrl win-ctrl-close" title="Kapat">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Eşmerkezli Yuvarlatılmış Ana Çalışma Alanı */}
      <div className="flex flex-1 min-h-0 overflow-hidden p-2.5 gap-2.5">
        {/* SOL SABİT FİRMA LİSTESİ (2 satır ünvan destekli) */}
        {sidebarVisible && (
          <aside className="flex w-[300px] xl:w-[315px] shrink-0 flex-col gap-2.5 px-1 py-1 min-h-0">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: "var(--lg-text-soft)" }}
              />
              <input
                ref={searchInputRef}
                className="field-input py-1.5 pl-8 pr-10 rounded-[11px]"
                placeholder="Firma veya VKN ara..."
                value={query}
                onChange={(e) => handleSearch(e.target.value)}
              />
              <span
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded px-1 py-0.5 text-[10px] font-mono border"
                style={{
                  background: "var(--lg-surface-strong)",
                  borderColor: "var(--lg-border-subtle)",
                  color: "var(--lg-text-soft)",
                }}
              >
                ^K
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="glass-dock grid grid-cols-3 text-[11px] flex-1">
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
              <button
                type="button"
                onClick={() => setNewFirmOpen(true)}
                className="glass-primary flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Yeni
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {filteredFirms.length === 0 ? (
                <div className="p-6 text-center text-[12px]" style={{ color: "var(--lg-text-soft)" }}>
                  {query ? "Aramanıza uygun firma bulunamadı." : "Henüz kayıtlı firma yok."}
                </div>
              ) : (
                filteredFirms.map((f) => {
                  const isSel = f.id === selectedId;
                  const hasAlert = expiringFirmIds.has(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => selectFirm(f.id)}
                      className="w-full text-left px-3 py-2.5 rounded-[13px] transition border"
                      style={{
                        background: isSel ? "var(--lg-surface-strong)" : "transparent",
                        borderColor: isSel ? "var(--lg-border)" : "transparent",
                        boxShadow: isSel ? "var(--lg-shadow-sm)" : "none",
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="clamp-2 text-[12.5px] font-semibold leading-snug"
                          style={{ color: isSel ? "var(--lg-accent)" : "var(--lg-text)" }}
                        >
                          {f.unvan_ad || f.unvan_soyad
                            ? `${f.unvan_ad} ${f.unvan_soyad}`.trim()
                            : f.tanitici_ad}
                        </span>
                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          {hasAlert && (
                            <span
                              className="h-2 w-2 rounded-full bg-amber-500"
                              title="Yetki süresi uyarısı var"
                            />
                          )}
                          {!f.aktif && (
                            <span
                              className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                              style={{
                                background: "var(--lg-surface-hover)",
                                color: "var(--lg-text-soft)",
                              }}
                            >
                              Pasif
                            </span>
                          )}
                        </div>
                      </div>
                      <div
                        className="mt-1 flex items-center gap-2 text-[11px]"
                        style={{ color: "var(--lg-text-soft)" }}
                      >
                        {(f.vkn || f.tckn) && <span className="font-mono">{f.vkn || f.tckn}</span>}
                        {(f.vkn || f.tckn) && <span>•</span>}
                        <span className="truncate">{f.mukellefiyet_turu}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* SAĞ TEK BÜTÜNLEŞİK YUVARLATILMIŞ FİRMA ALANI */}
        <section className="right-section flex flex-1 min-w-0 flex-col overflow-hidden">
          {!firm ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="glass-card flex h-16 w-16 items-center justify-center mb-4">
                <Building2 className="h-8 w-8" style={{ color: "var(--lg-accent)" }} />
              </div>
              <h2 className="text-[16px] font-semibold">Bir firma seçin</h2>
              <p className="mt-1 max-w-sm text-[12px]" style={{ color: "var(--lg-text-soft)" }}>
                Soldaki listeden bir firma seçebilir veya yeni bir firma kaydı oluşturabilirsiniz.
              </p>
              <button
                type="button"
                onClick={() => setNewFirmOpen(true)}
                className="glass-primary mt-4 flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
              >
                <Plus className="h-4 w-4" />
                Yeni Firma Oluştur
              </button>
            </div>
          ) : (
            <>
              {/* Tek Sakin Üst Başlık + 5 Sekme */}
              <div
                className="px-5 pt-4 pb-3 border-b space-y-3 shrink-0"
                style={{ borderColor: "var(--lg-border-subtle)" }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2 className="text-[16.5px] font-bold leading-snug tracking-tight">
                        {firm.unvan_ad || firm.unvan_soyad
                          ? `${firm.unvan_ad} ${firm.unvan_soyad}`.trim()
                          : firm.tanitici_ad}
                      </h2>
                      <CopyButton
                        value={
                          firm.unvan_ad || firm.unvan_soyad
                            ? `${firm.unvan_ad} ${firm.unvan_soyad}`.trim()
                            : firm.tanitici_ad
                        }
                        label="Firma Ünvanı"
                        onCopied={(m) => showToast("ok", m)}
                      />
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          firm.aktif
                            ? "bg-emerald-500/15 text-emerald-700"
                            : "bg-slate-500/15 text-slate-600"
                        }`}
                      >
                        {firm.aktif ? "Aktif" : "Pasif"}
                      </span>
                      {!editMode ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border"
                          style={{
                            background: "var(--lg-surface-soft)",
                            borderColor: "var(--lg-border-subtle)",
                            color: "var(--lg-text-soft)",
                          }}
                        >
                          <Lock className="h-2.5 w-2.5" />
                          Salt Okunur
                        </span>
                      ) : dirty ? (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Kaydedilmedi
                        </span>
                      ) : null}
                    </div>

                    <div
                      className="mt-1 flex flex-wrap items-center gap-2.5 text-[11.5px]"
                      style={{ color: "var(--lg-text-soft)" }}
                    >
                      {firm.vkn && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          VKN: {firm.vkn}
                          <CopyButton value={firm.vkn} label="Vergi No" onCopied={(m) => showToast("ok", m)} />
                        </span>
                      )}
                      {firm.tckn && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          TCKN: {firm.tckn}
                          <CopyButton value={firm.tckn} label="TCKN" onCopied={(m) => showToast("ok", m)} />
                        </span>
                      )}
                      <span>• {firm.mukellefiyet_turu}</span>
                      <span>• v{firm.version}</span>
                      {firm.branches.length > 0 && (
                        <span className="inline-flex items-center gap-1 flex-wrap">
                          • Şubeler:
                          {firm.branches.map((b) => (
                            <span
                              key={b.id}
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.2 border text-[10.5px]"
                              style={{
                                background: "var(--lg-surface-soft)",
                                borderColor: "var(--lg-border-subtle)",
                              }}
                            >
                              {b.kod}-{b.ad}
                              {editMode && firm.branches.length > 1 && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.deleteBranch(firm.id, b.id);
                                    await refreshCurrentFirm();
                                  }}
                                  className="text-red-500"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}
                          {editMode &&
                            (addingBranch ? (
                              <form onSubmit={handleAddBranch} className="inline-flex items-center gap-1">
                                <input
                                  className="field-input w-12 py-0.5 text-[10.5px]"
                                  placeholder="Kod"
                                  value={newBranch.kod}
                                  onChange={(e) => setNewBranch({ ...newBranch, kod: e.target.value })}
                                />
                                <input
                                  className="field-input w-24 py-0.5 text-[10.5px]"
                                  placeholder="Ad"
                                  value={newBranch.ad}
                                  onChange={(e) => setNewBranch({ ...newBranch, ad: e.target.value })}
                                />
                                <button type="submit" className="glass-primary px-1.5 py-0.5 text-[10.5px]">
                                  Ekle
                                </button>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setAddingBranch(true)}
                                className="text-[10.5px] font-medium"
                                style={{ color: "var(--lg-accent)" }}
                              >
                                + Şube
                              </button>
                            ))}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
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
                          {saving ? "Kaydediliyor..." : "Kaydet"}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setPrintOpen(true)}
                      className="glass-btn flex items-center gap-1 px-2.5 py-1.5 text-[12px] font-medium"
                      title="Firma Tanıtıcı Sayfa Çıktısı (A4 / PDF)"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Yazdır
                    </button>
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

                {/* 5 Kapsül Sekme */}
                <div className="overflow-x-auto">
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
                </div>
              </div>

              {remoteConflict && (
                <div className="mx-5 mt-3 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-[12px]">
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

              {/* İçerik Alanı (Tek sakin yüzey, iç içe kutu yok) */}
              <main className="flex-1 overflow-y-auto px-5 py-4">
                {activeTab === "hizli_giris" && (
                  <HizliGirisTab
                    firm={firm}
                    editMode={editMode}
                    onSuccess={(m) => showToast("ok", m)}
                    onError={(m) => showToast("err", m)}
                  />
                )}

                {activeTab === "ortak_yetkili" && (
                  <OrtakYetkililerTab
                    firm={firm}
                    editMode={editMode}
                    onRefresh={refreshCurrentFirm}
                    onSuccess={(m) => showToast("ok", m)}
                    onError={(m) => showToast("err", m)}
                  />
                )}

                {activeTab === "genel" && (
                  <fieldset disabled={!editMode} className="block border-0 p-0 m-0 min-w-0 max-w-[960px]">
                    <FirmaBilgileriTab
                      firm={firm}
                      onChange={updateFirm}
                      onCopied={(m) => showToast("ok", m)}
                    />
                    <FaaliyetBilgileriTab
                      firm={firm}
                      onChange={updateFirm}
                      onCopied={(m) => showToast("ok", m)}
                    />
                  </fieldset>
                )}

                {activeTab === "sgk_taseron" && (
                  <div className="max-w-[960px] space-y-5">
                    <fieldset disabled={!editMode} className="block border-0 p-0 m-0 min-w-0">
                      <SgkIskurTab
                        firm={firm}
                        editMode={editMode}
                        onChange={updateFirm}
                        onCopied={(m) => showToast("ok", m)}
                      />
                    </fieldset>
                    <div className="hairline-group">
                      <TaseronTab
                        firm={firm}
                        onRefresh={refreshCurrentFirm}
                        onError={(m) => showToast("err", m)}
                        onCopied={(m) => showToast("ok", m)}
                      />
                    </div>
                  </div>
                )}

                {activeTab === "finans_notlar" && (
                  <div className="max-w-[960px] space-y-5">
                    <BankaHesaplariTab
                      firm={firm}
                      onRefresh={refreshCurrentFirm}
                      onError={(m) => showToast("err", m)}
                      onCopied={(m) => showToast("ok", m)}
                    />
                    <div className="hairline-group">
                      <NotlarTab
                        firm={firm}
                        onRefresh={refreshCurrentFirm}
                        onError={(m) => showToast("err", m)}
                      />
                    </div>
                  </div>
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
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-3.5 py-2 text-[12px] font-medium text-white shadow-lg ${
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

      {/* Excel / CSV Toplu İçe Aktarım Modal */}
      <ImportFirmsModal
        open={importOpen}
        existingFirms={firms}
        onClose={() => setImportOpen(false)}
        onImported={(count) => {
          loadList(query);
          showToast("ok", `${count} firma başarıyla içe aktarıldı.`);
        }}
      />

      {/* Firma Tanıtıcı Sayfa Çıktısı (A4 / PDF) Modal */}
      <FirmPrintModal
        open={printOpen}
        firm={firm}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
