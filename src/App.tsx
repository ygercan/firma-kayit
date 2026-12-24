import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpCircle,
  Building2,
  Database,
  Download,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  Trash2,
  X,
} from "lucide-react";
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

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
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
    if (id === selectedId) return;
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
      await loadListAndStats(query);
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F10" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s")) {
        if (firm && editMode) {
          e.preventDefault();
          handleSave();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editMode, firm, handleSave]);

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
    await loadListAndStats("");
    showToast("ok", `Sunucu güncellendi: ${cleaned}`);
  };

  return (
    <div className="flex h-screen flex-col bg-slate-100 text-slate-900">
      {/* Üst Başlık Çubuğu */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-slate-300 bg-white px-3.5 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-700 text-white">
            <Database className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <h1 className="text-[14px] font-bold text-slate-800">
              Firma Kayıt Sistemi
            </h1>
            <span className="hidden sm:inline text-[11px] text-slate-400">
              v0.8.2 • Ofis İçi
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {availableUpdate ? (
            <button
              type="button"
              onClick={handleInstallUpdate}
              disabled={installingUpdate}
              className="flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700 shadow-sm disabled:opacity-70"
            >
              <ArrowUpCircle className="h-3.5 w-3.5" />
              {installingUpdate
                ? updateProgress !== null
                  ? `İndiriliyor %${updateProgress}`
                  : "Güncelleniyor..."
                : `v${availableUpdate.version} Güncelle`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => runUpdateCheck(false)}
              disabled={checkingUpdate}
              className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[12px] hover:bg-slate-50 disabled:opacity-60"
              title="Güncellemeleri Kontrol Et"
            >
              <ArrowUpCircle className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden md:inline">
                {checkingUpdate ? "Kontrol..." : "Güncelleme"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadListAndStats(query)}
            className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[12px] hover:bg-slate-50"
            title="Listeyi Yenile"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <a
            href={api.backupUrl()}
            className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[12px] hover:bg-slate-50"
            title="Veritabanı Yedeği İndir"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Yedek</span>
          </a>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[12px] hover:bg-slate-100"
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
            <span className="hidden sm:inline">
              {liveSync ? "Canlı" : "Sunucu"}
            </span>
          </button>
        </div>
      </header>

      {/* Ana İki Bölmeli Ekran */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* SOL PANEL: Firma Listesi */}
        <aside className="flex w-72 lg:w-80 xl:w-[340px] shrink-0 flex-col border-r border-slate-300 bg-white">
          <div className="border-b border-slate-200 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[12px] font-bold uppercase tracking-wide text-slate-600">
                  Firmalar
                </h2>
                <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  {filteredFirms.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNewFirmOpen(true)}
                className="flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                Yeni Firma
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                className="w-full rounded border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-2.5 text-[12px] outline-none focus:border-blue-600 focus:bg-white"
                placeholder="Firma, VKN veya TCKN ara..."
                value={query}
                onChange={(e) => handleSearch(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-1 rounded bg-slate-100 p-0.5 text-[11px]">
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
                  className={`rounded py-0.5 font-medium transition ${
                    statusFilter === key
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredFirms.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-slate-400">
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
                    className={`w-full text-left px-3 py-2.5 transition border-l-4 ${
                      isSel
                        ? "border-l-blue-700 bg-blue-50/90"
                        : "border-l-transparent hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[12px] font-semibold leading-snug break-words ${
                          isSel ? "text-blue-900" : "text-slate-800"
                        }`}
                      >
                        {f.tanitici_ad}
                      </span>
                      {!f.aktif && (
                        <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          Pasif
                        </span>
                      )}
                    </div>
                    {(f.unvan_ad || f.unvan_soyad) && (
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                        {f.unvan_ad} {f.unvan_soyad}
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      {(f.vkn || f.tckn) && (
                        <span className="font-mono text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                          {f.vkn || f.tckn}
                        </span>
                      )}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                        {f.defter_turu === "İşletme Defteri" ? "İşletme" : "Bilanço"}
                      </span>
                      {f.e_defter && (
                        <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-emerald-700 font-medium">
                          E-Defter
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* SAĞ PANEL: Seçili Firma Bilgileri */}
        <section className="flex flex-1 min-w-0 flex-col bg-slate-100">
          {!firm ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-slate-200 shadow-sm text-slate-400 mb-3">
                <Building2 className="h-7 w-7" />
              </div>
              <h2 className="text-[15px] font-semibold text-slate-700">
                Bir firma seçin
              </h2>
              <p className="mt-1 max-w-sm text-[12px] text-slate-500">
                Bilgilerini görüntülemek veya düzenlemek için soldaki listeden bir firmaya
                tıklayın ya da yeni bir firma kaydı oluşturun.
              </p>
              <button
                type="button"
                onClick={() => setNewFirmOpen(true)}
                className="mt-4 flex items-center gap-1.5 rounded bg-blue-700 px-4 py-2 text-[12px] font-semibold text-white hover:bg-blue-800 shadow-sm"
              >
                <Plus className="h-4 w-4" />
                Yeni Firma Oluştur
              </button>
            </div>
          ) : (
            <>
              {/* Firma Üst Kartı */}
              <div className="shrink-0 border-b border-slate-300 bg-white px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-[15px] font-bold text-slate-900">
                        {firm.tanitici_ad}
                      </h2>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          firm.aktif
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {firm.aktif ? "Aktif" : "Pasif"}
                      </span>
                      {!editMode ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          <Lock className="h-2.5 w-2.5" />
                          Salt Okunur
                        </span>
                      ) : dirty ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Kaydedilmedi
                        </span>
                      ) : (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                          Düzeltme Modu
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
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
                        className="flex items-center gap-1 rounded bg-amber-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-amber-700 transition"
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
                          className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Vazgeç
                        </button>
                        <button
                          type="button"
                          onClick={handleSave}
                          disabled={saving}
                          className={`flex items-center gap-1 rounded px-3 py-1.5 text-[12px] font-semibold text-white transition ${
                            dirty
                              ? "bg-blue-700 hover:bg-blue-800 ring-2 ring-blue-300"
                              : "bg-blue-600 hover:bg-blue-700"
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
                      className="flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Sil
                    </button>
                  </div>
                </div>

                {/* Şube Şeridi */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-semibold text-slate-500 mr-1">Şubeler:</span>
                  {firm.branches.map((b) => (
                    <span
                      key={b.id}
                      className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-900"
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
                          className="rounded bg-blue-700 px-2 py-0.5 text-white hover:bg-blue-800"
                        >
                          Ekle
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingBranch(false)}
                          className="rounded border border-slate-300 px-1.5 py-0.5 text-slate-600"
                        >
                          ×
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingBranch(true)}
                        className="rounded border border-dashed border-slate-300 px-2 py-0.5 text-slate-500 hover:border-blue-500 hover:text-blue-700"
                      >
                        + Şube
                      </button>
                    ))}
                </div>
              </div>

              {remoteConflict && (
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-1.5 text-[12px] text-amber-900">
                  <span>
                    Bu firma başka bir kullanıcı tarafından güncellendi. Kaydetmeden önce yenilemeniz önerilir.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRemoteConflict(false);
                      refreshCurrentFirm();
                    }}
                    className="rounded bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                  >
                    Yenile
                  </button>
                </div>
              )}

              {/* Sekme Çubuğu */}
              <nav className="flex shrink-0 overflow-x-auto border-b border-slate-300 bg-slate-200/80 px-3 pt-1.5 gap-1">
                {TABS.map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`whitespace-nowrap rounded-t border px-3 py-1.5 text-[12px] transition ${
                        active
                          ? "border-slate-300 border-b-slate-100 bg-slate-100 font-semibold text-blue-800 -mb-px"
                          : "border-transparent text-slate-600 hover:bg-slate-100/70 hover:text-slate-900"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </nav>

              {/* Sekme İçeriği */}
              <main className="flex-1 overflow-y-auto p-3">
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

      {/* Alt Durum Çubuğu */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-300 bg-white px-3.5 py-1 text-[11px] text-slate-700">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Toplam: <strong>{stats.toplam_defter}</strong>
          </span>
          <span>
            Aktif: <strong>{stats.aktif_firma}</strong>
          </span>
          <span>
            Genel Muhasebe: <strong>{stats.genel_muhasebe}</strong>
          </span>
          <span>
            E-Defter: <strong>{stats.e_defter}</strong>
          </span>
          <span>
            İşletme: <strong>{stats.isletme}</strong>
          </span>
          <span>
            Serbest Meslek: <strong>{stats.serbest_meslek}</strong>
          </span>
        </div>
        <span className="text-slate-500 font-mono">{getServerUrl()}</span>
      </footer>

      {/* Yeni Firma Popup Modal */}
      <NewFirmModal
        open={newFirmOpen}
        onClose={() => setNewFirmOpen(false)}
        onCreate={handleCreateFromModal}
      />

      {/* Toast Bildirim */}
      {toast && (
        <div
          className={`fixed bottom-10 right-4 z-50 rounded-md px-3.5 py-2 text-[12px] font-medium text-white shadow-lg ${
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
