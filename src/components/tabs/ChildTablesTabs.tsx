import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { CopyButton } from "../CopyButton";
import type { FirmDetail } from "../../types/firm";
import { api } from "../../lib/api";

interface TabProps {
  firm: FirmDetail;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onCopied?: (msg: string) => void;
}

export const TaseronTab: React.FC<TabProps> = ({ firm, onRefresh, onError }) => {
  const [form, setForm] = useState({
    unvan: "",
    vkn_tckn: "",
    kurum_tipi: "Taşeron",
    sozlesme_tarihi: "",
    aciklama: "",
  });

  if (!firm.id) {
    return (
      <div className="section-card text-slate-500 text-center py-8">
        Taşeron / kurum kaydı eklemek için önce firmayı kaydedin.
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.unvan.trim()) return;
    try {
      await api.addSubcontractor(firm.id, form);
      setForm({ unvan: "", vkn_tckn: "", kurum_tipi: "Taşeron", sozlesme_tarihi: "", aciklama: "" });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-[12px]">
        <span>
          <span className="text-slate-500">Ana Firma:</span>{" "}
          <strong className="text-blue-900">
            {firm.unvan_ad || firm.unvan_soyad
              ? `${firm.unvan_ad} ${firm.unvan_soyad}`.trim()
              : firm.tanitici_ad}
          </strong>
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
          {firm.subcontractors.length} taşeron / kurum
        </span>
      </div>

      <form onSubmit={handleAdd} className="section-card grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-3">
          <label className="field-label">Kurum / Taşeron Unvanı *</label>
          <input
            className="field-input"
            value={form.unvan}
            onChange={(e) => setForm({ ...form, unvan: e.target.value })}
          />
        </div>
        <div className="md:col-span-2">
          <label className="field-label">VKN / TCKN</label>
          <input
            className="field-input font-mono"
            value={form.vkn_tckn}
            onChange={(e) => setForm({ ...form, vkn_tckn: e.target.value })}
          />
        </div>
        <div className="md:col-span-2">
          <label className="field-label">Tip</label>
          <select
            className="field-input"
            value={form.kurum_tipi}
            onChange={(e) => setForm({ ...form, kurum_tipi: e.target.value })}
          >
            <option>Taşeron</option>
            <option>Alt İşveren</option>
            <option>Kurum</option>
            <option>İş Ortağı</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="field-label">Sözleşme Tarihi</label>
          <input
            type="date"
            className="field-input"
            value={form.sozlesme_tarihi}
            onChange={(e) => setForm({ ...form, sozlesme_tarihi: e.target.value })}
          />
        </div>
        <div className="md:col-span-2">
          <label className="field-label">Açıklama</label>
          <input
            className="field-input"
            value={form.aciklama}
            onChange={(e) => setForm({ ...form, aciklama: e.target.value })}
          />
        </div>
        <div className="md:col-span-1">
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-1 rounded bg-blue-700 hover:bg-blue-800 text-white px-2 py-1 text-[12px] font-medium"
          >
            <Plus className="w-3.5 h-3.5" /> Ekle
          </button>
        </div>
      </form>

      <div className="section-card p-0 overflow-hidden">
        <table className="w-full text-left border-collapse text-[12px]">
          <thead className="bg-slate-100 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-3 py-2 font-semibold">Unvan</th>
              <th className="px-3 py-2 font-semibold">VKN / TCKN</th>
              <th className="px-3 py-2 font-semibold">Tip</th>
              <th className="px-3 py-2 font-semibold">Sözleşme Tarihi</th>
              <th className="px-3 py-2 font-semibold">Açıklama</th>
              <th className="px-3 py-2 w-12"></th>
            </tr>
          </thead>
          <tbody>
            {firm.subcontractors.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                  Kayıtlı taşeron / kurum bulunmuyor.
                </td>
              </tr>
            )}
            {firm.subcontractors.map((s) => (
              <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-1.5 font-medium">{s.unvan}</td>
                <td className="px-3 py-1.5 font-mono">{s.vkn_tckn}</td>
                <td className="px-3 py-1.5">{s.kurum_tipi}</td>
                <td className="px-3 py-1.5">{s.sozlesme_tarihi}</td>
                <td className="px-3 py-1.5 text-slate-600">{s.aciklama}</td>
                <td className="px-3 py-1.5 text-right">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteSubcontractor(firm.id, s.id);
                      await onRefresh();
                    }}
                    className="text-red-500 hover:text-red-700"
                    title="Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const BankaHesaplariTab: React.FC<TabProps> = ({ firm, onRefresh, onError, onCopied }) => {
  const [form, setForm] = useState({
    banka_adi: "",
    sube_adi: "",
    iban: "",
    hesap_no: "",
    para_birimi: "TRY",
    aciklama: "",
  });

  if (!firm.id) {
    return (
      <div className="section-card text-slate-500 text-center py-8">
        Banka hesabı eklemek için önce firmayı kaydedin.
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.banka_adi.trim() || !form.iban.trim()) return;
    try {
      await api.addBankAccount(firm.id, form);
      setForm({ banka_adi: "", sube_adi: "", iban: "", hesap_no: "", para_birimi: "TRY", aciklama: "" });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    }
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleAdd} className="section-card grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
        <div className="md:col-span-2">
          <label className="field-label">Banka Adı *</label>
          <input
            className="field-input"
            value={form.banka_adi}
            onChange={(e) => setForm({ ...form, banka_adi: e.target.value })}
          />
        </div>
        <div className="md:col-span-2">
          <label className="field-label">Şube</label>
          <input
            className="field-input"
            value={form.sube_adi}
            onChange={(e) => setForm({ ...form, sube_adi: e.target.value })}
          />
        </div>
        <div className="md:col-span-3">
          <label className="field-label">IBAN *</label>
          <input
            className="field-input font-mono"
            placeholder="TR..."
            value={form.iban}
            onChange={(e) => setForm({ ...form, iban: e.target.value })}
          />
        </div>
        <div className="md:col-span-2">
          <label className="field-label">Hesap No</label>
          <input
            className="field-input font-mono"
            value={form.hesap_no}
            onChange={(e) => setForm({ ...form, hesap_no: e.target.value })}
          />
        </div>
        <div className="md:col-span-1">
          <label className="field-label">Döviz</label>
          <select
            className="field-input"
            value={form.para_birimi}
            onChange={(e) => setForm({ ...form, para_birimi: e.target.value })}
          >
            <option>TRY</option>
            <option>USD</option>
            <option>EUR</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-1 rounded bg-blue-700 hover:bg-blue-800 text-white px-2 py-1 text-[12px] font-medium"
          >
            <Plus className="w-3.5 h-3.5" /> Hesap Ekle
          </button>
        </div>
      </form>

      <div className="section-card p-0 overflow-hidden">
        <table className="w-full text-left border-collapse text-[12px]">
          <thead className="bg-slate-100 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-3 py-2 font-semibold">Banka</th>
              <th className="px-3 py-2 font-semibold">Şube</th>
              <th className="px-3 py-2 font-semibold">IBAN</th>
              <th className="px-3 py-2 font-semibold">Hesap No</th>
              <th className="px-3 py-2 font-semibold">Döviz</th>
              <th className="px-3 py-2 w-12"></th>
            </tr>
          </thead>
          <tbody>
            {firm.bank_accounts.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                  Kayıtlı banka hesabı bulunmuyor.
                </td>
              </tr>
            )}
            {firm.bank_accounts.map((b) => (
              <tr key={b.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-1.5 font-medium">{b.banka_adi}</td>
                <td className="px-3 py-1.5">{b.sube_adi}</td>
                <td className="px-3 py-1.5 font-mono">
                  <div className="inline-flex items-center gap-1">
                    <span>{b.iban}</span>
                    <CopyButton value={b.iban} label="IBAN" onCopied={onCopied} />
                  </div>
                </td>
                <td className="px-3 py-1.5 font-mono">{b.hesap_no}</td>
                <td className="px-3 py-1.5">{b.para_birimi}</td>
                <td className="px-3 py-1.5 text-right">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteBankAccount(firm.id, b.id);
                      await onRefresh();
                    }}
                    className="text-red-500 hover:text-red-700"
                    title="Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const NotlarTab: React.FC<TabProps> = ({ firm, onRefresh, onError }) => {
  const [form, setForm] = useState({ baslik: "", icerik: "", olusturan: "" });

  if (!firm.id) {
    return (
      <div className="section-card text-slate-500 text-center py-8">
        Not eklemek için önce firmayı kaydedin.
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.baslik.trim() || !form.icerik.trim()) return;
    try {
      await api.addNote(firm.id, form);
      setForm({ baslik: "", icerik: "", olusturan: form.olusturan });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      <form onSubmit={handleAdd} className="lg:col-span-4 section-card space-y-2 h-fit">
        <div className="section-title">Yeni Not Ekle</div>
        <div>
          <label className="field-label">Başlık *</label>
          <input
            className="field-input"
            value={form.baslik}
            onChange={(e) => setForm({ ...form, baslik: e.target.value })}
          />
        </div>
        <div>
          <label className="field-label">Ekleyen</label>
          <input
            className="field-input"
            placeholder="Örn: Ahmet"
            value={form.olusturan}
            onChange={(e) => setForm({ ...form, olusturan: e.target.value })}
          />
        </div>
        <div>
          <label className="field-label">Not İçeriği *</label>
          <textarea
            rows={4}
            className="field-input"
            value={form.icerik}
            onChange={(e) => setForm({ ...form, icerik: e.target.value })}
          />
        </div>
        <button
          type="submit"
          className="w-full flex items-center justify-center gap-1 rounded bg-blue-700 hover:bg-blue-800 text-white px-3 py-1.5 text-[12px] font-medium"
        >
          <Plus className="w-3.5 h-3.5" /> Notu Kaydet
        </button>
      </form>

      <div className="lg:col-span-8 space-y-2">
        {firm.notes.length === 0 && (
          <div className="section-card text-center py-8 text-slate-400">
            Bu firma için henüz not eklenmemiş.
          </div>
        )}
        {firm.notes.map((n) => (
          <div key={n.id} className="section-card">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-semibold text-slate-800 text-[13px]">{n.baslik}</h4>
                <p className="text-[11px] text-slate-500">
                  {n.olusturan || "Ofis Kullanıcısı"} •{" "}
                  {new Date(n.created_at).toLocaleString("tr-TR")}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await api.deleteNote(firm.id, n.id);
                  await onRefresh();
                }}
                className="text-red-500 hover:text-red-700"
                title="Sil"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[12px] text-slate-700">{n.icerik}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
