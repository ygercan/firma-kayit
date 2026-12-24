import React, { useCallback, useEffect, useState } from "react";
import {
  Database,
  Download,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  Trash2,
  X,
} from "lucide-react";
import { api, getServerUrl, setServerUrl } from "./lib/api";
import {
  createEmptyFirm,
  type FirmDetail,
  type FirmListItem,
  type Stats,
} from "./types/firm";
import { FirmaBilgileriTab } from "./components/tabs/FirmaBilgileriTab";
import { ModulBilgileriTab } from "./components/tabs/ModulBilgileriTab";
import { FaaliyetBilgileriTab } from "./components/tabs/FaaliyetBilgileriTab";
import { BeyannameBilgileriTab } from "./components/tabs/BeyannameBilgileriTab";
import { SgkIskurTab } from "./components/tabs/SgkIskurTab";
import {
  BankaHesaplariTab,
  NotlarTab,
  TaseronTab,
} from "./components/tabs/ChildTablesTabs";

type TabId =
  | "firma"
  | "modul"
  | "faaliyet"
  | "taseron"
  | "beyanname"
  | "sgk"
  | "banka"
  | "notlar";

const TABS: { id: TabId; label: string }[] = [
  { id: "firma", label: "Firma Bilgileri (F10)" },
  { id: "modul", label: "Defter / Firma Modül Bilgileri (F10)" },
  { id: "faaliyet", label: "Faaliyet Bilgileri (F10)" },
  { id: "taseron", label: "Taşeron / Kurumlar Bilgileri" },
  { id: "beyanname", label: "Beyanname Bilgileri (F10)" },
  { id: "sgk", label: "SGK ve İşkur Bilgileri (F10)" },
  { id: "banka", label: "Banka Hesap Bilgileri" },
  { id: "notlar", label: "Notlar" },
];

export default function App() {
  const [firms, setFirms] = useState<FirmListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [firm, setFirm] = useState<FirmDetail>(createEmptyFirm());
  const [stats, setStats] = useState<Stats>({
    toplam_defter: 0,
    genel_muhasebe: 0,
    e_defter: 0,
    isletme: 0,
    serbest_meslek: 0,
    aktif_firma: 0,
  });
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<TabId>("firma");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(getServerUrl());
  const [newBranch, setNewBranch] = useState({ kod: "", ad: "" });

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const loadListAndStats = useCallback(
    async (search = query, selectFirstIfEmpty = false) => {
      try {
        const [list, st] = await Promise.all([
          api.listFirms(search),
          api.stats(),
        ]);
        setFirms(list);
        setStats(st);
        setConnected(true);

        if (selectFirstIfEmpty && list.length > 0) {
          const first = await api.getFirm(list[0].id);
          setSelectedId(first.id);
          setFirm(first);
          setDirty(false);
        }
      } catch (err: any) {
        setConnected(false);
        showToast("err", `Sunucuya bağlanılamadı: ${err.message}`);
      }
    },
    [query, showToast]
  );

  useEffect(() => {
    loadListAndStats("", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Yine de geçilsin mi?")) {
      return;
    }
    try {
      const detail = await api.getFirm(id);
      setSelectedId(detail.id);
      setFirm(detail);
      setDirty(false);
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  const refreshCurrentFirm = async () => {
    if (!firm.id) return;
    const detail = await api.getFirm(firm.id);
    setFirm(detail);
    setDirty(false);
    await loadListAndStats(query, false);
  };

  const handleNew = () => {
    if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Yeni firma açılsın mı?")) {
      return;
    }
    setSelectedId("");
    setFirm(createEmptyFirm());
    setActiveTab("firma");
    setDirty(true);
  };

  const handleSave = useCallback(async () => {
    if (!firm.tanitici_ad.trim()) {
      showToast("err", "Firma Tanıtıcı Klasör Adı zorunludur.");
      setActiveTab("firma");
      return;
    }
    setSaving(true);
    try {
      const saved = firm.id
        ? await api.updateFirm(firm.id, firm)
        : await api.createFirm(firm);
      setFirm(saved);
      setSelectedId(saved.id);
      setDirty(false);
      await loadListAndStats(query, false);
      showToast("ok", `Kaydedildi (v${saved.version}): ${saved.tanitici_ad}`);
    } catch (err: any) {
      showToast("err", err.message);
    } finally {
      setSaving(false);
    }
  }, [firm, loadListAndStats, query, showToast]);

  const handleDelete = async () => {
    if (!firm.id) return;
    if (!window.confirm(`"${firm.tanitici_ad}" kaydı silinecek. Emin misiniz?`)) {
      return;
    }
    try {
      await api.deleteFirm(firm.id);
      showToast("ok", "Firma silindi.");
      setSelectedId("");
      setFirm(createEmptyFirm());
      setDirty(false);
      await loadListAndStats(query, true);
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F10" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s")) {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  const updateFirm = (updater: (prev: FirmDetail) => FirmDetail) => {
    setFirm(updater);
    setDirty(true);
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firm.id || !newBranch.kod.trim() || !newBranch.ad.trim()) return;
    try {
      await api.addBranch(firm.id, {
        kod: newBranch.kod,
        ad: newBranch.ad,
        unvan: "",
        adres: "",
      });
      setNewBranch({ kod: "", ad: "" });
      await refreshCurrentFirm();
    } catch (err: any) {
      showToast("err", err.message);
    }
  };

  const saveServerConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = setServerUrl(urlDraft);
    setUrlDraft(cleaned);
    setSettingsOpen(false);
    await loadListAndStats("", true);
    showToast("ok", `Sunucu güncellendi: ${cleaned}`);
  };

  return (
    <div className="flex h-screen flex-col bg-slate-100 text-slate-900 select-none">
      {/* Üst Araç Çubuğu */}
      <header className="flex items-center justify-between gap-3 border-b border-slate-300 bg-white px-3 py-2 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-blue-700 text-white">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-[13px] font-bold leading-tight text-slate-800">
              Firma Kayıt Sistemi
            </h1>
            <p className="text-[10px] text-slate-500">
              Ofis İçi Çoklu Kullanıcı • Tauri + Axum/SQLite
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleNew}
            className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[12px] font-medium hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-700" />
            Yeni Firma
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className={`flex items-center gap-1 rounded px-3 py-1 text-[12px] font-semibold text-white transition ${
              dirty
                ? "bg-blue-700 hover:bg-blue-800 ring-2 ring-blue-300"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Kaydediliyor..." : "Kaydet (F10)"}
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={!firm.id}
            className="flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-[12px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Sil
          </button>
          <button
            type="button"
            onClick={() => loadListAndStats(query, false)}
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
            Yedek
          </a>
          <button
            type="button"
            onClick={() => {
              setUrlDraft(getServerUrl());
              setSettingsOpen(true);
            }}
            className="flex items-center gap-1.5 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[12px] hover:bg-slate-100"
            title="Sunucu Bağlantı Ayarları"
          >
            <Server className="h-3.5 w-3.5" />
            <span
              className={`h-2 w-2 rounded-full ${
                connected === true
                  ? "bg-emerald-500"
                  : connected === false
                  ? "bg-red-500"
                  : "bg-amber-400"
              }`}
            />
            Sunucu
          </button>
        </div>
      </header>

      {/* Üst Liste Paneli (Firma Arama + Merkez/Şube) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-2 border-b border-slate-300 bg-slate-200/70 p-2">
        <div className="lg:col-span-7 flex flex-col rounded border border-slate-300 bg-white overflow-hidden">
          <div className="relative border-b border-slate-200 bg-slate-50">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              className="w-full bg-transparent py-1.5 pl-8 pr-3 text-[12px] outline-none placeholder:text-slate-400"
              placeholder="Firma aramak için yazınız (Ad, VKN, TCKN)..."
              value={query}
              onChange={(e) => handleSearch(e.target.value)}
            />
          </div>
          <div className="max-h-36 overflow-y-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="sticky top-0 bg-slate-700 text-white text-[11px]">
                <tr>
                  <th className="px-2.5 py-1 font-semibold">Firma Tanıtıcı Adları</th>
                  <th className="px-2.5 py-1 font-semibold w-32">Vergi Kimlik No</th>
                  <th className="px-2.5 py-1 font-semibold w-32">T.C. Kimlik No</th>
                </tr>
              </thead>
              <tbody>
                {firms.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-slate-400">
                      Kayıt bulunamadı.
                    </td>
                  </tr>
                )}
                {firms.map((f) => {
                  const isSel = f.id === selectedId;
                  return (
                    <tr
                      key={f.id}
                      onClick={() => selectFirm(f.id)}
                      className={`cursor-pointer border-b border-slate-100 ${
                        isSel
                          ? "bg-amber-100 font-semibold text-slate-900"
                          : "hover:bg-blue-50"
                      }`}
                    >
                      <td className="px-2.5 py-1">
                        {!f.aktif && (
                          <span className="mr-1 rounded bg-slate-200 px-1 text-[10px] text-slate-600">
                            Pasif
                          </span>
                        )}
                        {f.tanitici_ad}
                      </td>
                      <td className="px-2.5 py-1 font-mono">{f.vkn}</td>
                      <td className="px-2.5 py-1 font-mono">{f.tckn}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col rounded border border-slate-300 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-[11px] font-semibold text-slate-700">
              Merkez / Şube Kodu
            </span>
            <span className="text-[10px] text-slate-500">
              {firm.branches.length} kayıt
            </span>
          </div>
          <div className="flex-1 max-h-24 overflow-y-auto">
            {firm.branches.length === 0 ? (
              <div className="px-2.5 py-3 text-[11px] text-slate-400">
                1 - MERKEZ (kaydettiğinizde otomatik eklenir)
              </div>
            ) : (
              firm.branches.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between border-b border-slate-100 bg-sky-50/70 px-2.5 py-1 text-[12px]"
                >
                  <span className="font-medium text-sky-900">
                    {b.kod} - {b.ad}
                  </span>
                  {firm.branches.length > 1 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteBranch(firm.id, b.id);
                        await refreshCurrentFirm();
                      }}
                      className="text-red-500 hover:text-red-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          {firm.id && (
            <form
              onSubmit={handleAddBranch}
              className="flex items-center gap-1 border-t border-slate-200 bg-slate-50 p-1"
            >
              <input
                className="field-input w-14 py-0.5 text-[11px]"
                placeholder="Kod"
                value={newBranch.kod}
                onChange={(e) => setNewBranch({ ...newBranch, kod: e.target.value })}
              />
              <input
                className="field-input flex-1 py-0.5 text-[11px]"
                placeholder="Şube adı ekle..."
                value={newBranch.ad}
                onChange={(e) => setNewBranch({ ...newBranch, ad: e.target.value })}
              />
              <button
                type="submit"
                className="rounded bg-slate-700 px-2 py-0.5 text-[11px] text-white hover:bg-slate-800"
              >
                +
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Sekme Çubuğu */}
      <nav className="flex overflow-x-auto border-b border-slate-300 bg-slate-200 px-2 pt-1.5 gap-1">
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`whitespace-nowrap rounded-t border px-3 py-1.5 text-[12px] transition ${
                active
                  ? "border-slate-300 border-b-white bg-slate-100 font-semibold text-blue-800 -mb-px"
                  : "border-transparent text-slate-600 hover:bg-slate-100/70 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* Ana Form Alanı */}
      <main className="flex-1 overflow-y-auto p-3 select-text">
        {activeTab === "firma" && (
          <FirmaBilgileriTab firm={firm} onChange={updateFirm} />
        )}
        {activeTab === "modul" && (
          <ModulBilgileriTab firm={firm} onChange={updateFirm} />
        )}
        {activeTab === "faaliyet" && (
          <FaaliyetBilgileriTab firm={firm} onChange={updateFirm} />
        )}
        {activeTab === "beyanname" && (
          <BeyannameBilgileriTab firm={firm} onChange={updateFirm} />
        )}
        {activeTab === "sgk" && <SgkIskurTab firm={firm} onChange={updateFirm} />}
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
      </main>

      {/* Alt Durum Çubuğu */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 bg-white px-3 py-1 text-[11px] text-slate-700">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Toplam Defter Sayısı: <strong>{stats.toplam_defter}</strong>
          </span>
          <span>
            Genel Muhasebe: <strong>{stats.genel_muhasebe}</strong>
          </span>
          <span>
            E Defter: <strong>{stats.e_defter}</strong>
          </span>
          <span>
            İşletme: <strong>{stats.isletme}</strong>
          </span>
          <span>
            Serbest Meslek: <strong>{stats.serbest_meslek}</strong>
          </span>
        </div>
        <div className="flex items-center gap-3 text-slate-500">
          {dirty && (
            <span className="font-semibold text-amber-700">• Kaydedilmedi</span>
          )}
          {firm.id && <span>Sürüm: v{firm.version}</span>}
          <span>{getServerUrl()}</span>
        </div>
      </footer>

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

      {/* Sunucu Ayarları Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={saveServerConfig}
            className="w-full max-w-md rounded-lg border border-slate-300 bg-white p-4 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-[13px] font-bold text-slate-800">
                Ofis Sunucu Bağlantı Ayarı
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="field-label">Sunucu Adresi (URL)</label>
              <input
                className="field-input font-mono"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="http://192.168.1.100:8787"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Ana bilgisayarda <code>firma-server</code> çalıştırın; ofisteki
                diğer bilgisayarlardan ana PC'nin IP adresini girin.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded border border-slate-300 px-3 py-1 text-[12px] hover:bg-slate-50"
              >
                İptal
              </button>
              <button
                type="submit"
                className="rounded bg-blue-700 px-3 py-1 text-[12px] font-medium text-white hover:bg-blue-800"
              >
                Kaydet ve Bağlan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
