import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Activity, Radar, Server, X } from "lucide-react";
import { isTauriRuntime } from "../lib/updater";

interface DiscoveredServer {
  ip: string;
  port: number;
  url: string;
  version: string;
  total_firms: number;
}

interface DiagnosticsResult {
  reachable: boolean;
  host: string;
  port: number;
  latency_ms: number;
  detail: string;
}

interface Props {
  open: boolean;
  initialUrl: string;
  onClose: () => void;
  onSaveUrl: (url: string) => void;
}

export const ServerSettingsModal: React.FC<Props> = ({
  open,
  initialUrl,
  onClose,
  onSaveUrl,
}) => {
  const [urlDraft, setUrlDraft] = useState(initialUrl);
  const [scanning, setScanning] = useState(false);
  const [testing, setTesting] = useState(false);
  const [found, setFound] = useState<DiscoveredServer[]>([]);
  const [diag, setDiag] = useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    if (open) {
      setUrlDraft(initialUrl);
      setDiag(null);
      setFound([]);
    }
  }, [open, initialUrl]);

  if (!open) return null;

  const normalize = (u: string) => u.trim().replace(/\/+$/, "");

  const handleDiscover = async () => {
    setScanning(true);
    setFound([]);
    setDiag(null);
    try {
      if (isTauriRuntime()) {
        const list = await invoke<DiscoveredServer[]>("discover_servers");
        setFound(list);
        if (list.length === 0) {
          setDiag({
            ok: false,
            text: "Ağda otomatik yanıt veren sunucu bulunamadı (UDP 8788 kapalı olabilir veya farklı alt ağdasınız). IP adresini elle girip Test Et'e basabilirsiniz.",
          });
        }
      } else {
        setDiag({
          ok: false,
          text: "Otomatik UDP taraması yalnızca masaüstü (Tauri) uygulamasında çalışır.",
        });
      }
    } catch (err: any) {
      setDiag({ ok: false, text: `Tarama hatası: ${err.message || err}` });
    } finally {
      setScanning(false);
    }
  };

  const handleTest = async (target = urlDraft) => {
    const cleaned = normalize(target);
    if (!cleaned) return;
    setTesting(true);
    setDiag(null);
    const t0 = performance.now();
    try {
      let tcpNote = "";
      if (isTauriRuntime()) {
        const tcp = await invoke<DiagnosticsResult>("diagnose_server", {
          url: cleaned,
        });
        if (!tcp.reachable) {
          setDiag({ ok: false, text: tcp.detail });
          return;
        }
        tcpNote = `${tcp.latency_ms} ms`;
      }

      const res = await fetch(`${cleaned}/api/health`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        setDiag({
          ok: false,
          text: `Port açık ancak sunucu hata döndürdü (HTTP ${res.status}).`,
        });
        return;
      }
      const data = await res.json();
      if (data?.service !== "firma-server") {
        setDiag({
          ok: false,
          text: "Port açık fakat yanıt Firma Kayıt Sunucusu'na ait değil.",
        });
        return;
      }
      const ms = tcpNote || `${Math.round(performance.now() - t0)} ms`;
      setDiag({
        ok: true,
        text: `Bağlantı başarılı (${ms} • v${data.version} • ${data.total_firms} firma).`,
      });
    } catch (err: any) {
      setDiag({
        ok: false,
        text: `Sunucuya bağlanılamadı: ${err.message || err}`,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveUrl(normalize(urlDraft) || "http://localhost:8787");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-lg border border-slate-300 bg-white p-4 shadow-xl space-y-3"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-blue-700" />
            <h2 className="text-[13px] font-bold text-slate-800">
              Ofis Sunucu Bağlantı ve Teşhis
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div>
          <label className="field-label">Sunucu Adresi (URL)</label>
          <div className="flex gap-1.5">
            <input
              className="field-input font-mono flex-1"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="http://172.17.70.11:8787"
            />
            <button
              type="button"
              onClick={() => handleTest(urlDraft)}
              disabled={testing}
              className="flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap"
            >
              <Activity className="h-3.5 w-3.5 text-blue-700" />
              {testing ? "Test..." : "Test Et"}
            </button>
          </div>
        </div>

        {diag && (
          <div
            className={`rounded border px-3 py-2 text-[12px] ${
              diag.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {diag.text}
          </div>
        )}

        <div className="rounded border border-slate-200 bg-slate-50 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-600">
              Otomatik Ağ Taraması (UDP 8788)
            </span>
            <button
              type="button"
              onClick={handleDiscover}
              disabled={scanning}
              className="flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-900 disabled:opacity-60"
            >
              <Radar className={`h-3.5 w-3.5 ${scanning ? "animate-spin" : ""}`} />
              {scanning ? "Taranıyor..." : "Ağda Sunucu Ara"}
            </button>
          </div>

          {found.length > 0 && (
            <div className="space-y-1">
              {found.map((s) => (
                <button
                  key={s.url}
                  type="button"
                  onClick={() => {
                    setUrlDraft(s.url);
                    handleTest(s.url);
                  }}
                  className="w-full flex items-center justify-between rounded border border-blue-200 bg-white px-2.5 py-1.5 text-left text-[12px] hover:bg-blue-50"
                >
                  <span className="font-mono font-semibold text-blue-800">
                    {s.url}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    v{s.version} • {s.total_firms} firma
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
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
  );
};
