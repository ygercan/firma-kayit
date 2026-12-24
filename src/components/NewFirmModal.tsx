import React, { useState } from "react";
import { Building2, X } from "lucide-react";
import { createEmptyFirm, type FirmDetail } from "../types/firm";

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (firm: FirmDetail) => Promise<void>;
}

export const NewFirmModal: React.FC<Props> = ({ open, onClose, onCreate }) => {
  const [form, setForm] = useState({
    tanitici_ad: "",
    unvan_ad: "",
    unvan_soyad: "",
    vkn: "",
    tckn: "",
    mukellefiyet_turu: "Limited Şirket",
    defter_turu: "Genel Muhasebe",
    e_defter: false,
    serbest_meslek: false,
    vergi_dairesi: "",
    vd_kodu: "",
    il: "",
    ilce: "",
    tel_no: "",
    eposta: "",
    adres: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const resetAndClose = () => {
    setError("");
    setForm({
      tanitici_ad: "",
      unvan_ad: "",
      unvan_soyad: "",
      vkn: "",
      tckn: "",
      mukellefiyet_turu: "Limited Şirket",
      defter_turu: "Genel Muhasebe",
      e_defter: false,
      serbest_meslek: false,
      vergi_dairesi: "",
      vd_kodu: "",
      il: "",
      ilce: "",
      tel_no: "",
      eposta: "",
      adres: "",
    });
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.tanitici_ad.trim()) {
      setError("Firma tanıtıcı adı zorunludur.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const payload = createEmptyFirm();
      payload.tanitici_ad = form.tanitici_ad.trim();
      payload.unvan_ad = form.unvan_ad.trim();
      payload.unvan_soyad = form.unvan_soyad.trim();
      payload.vkn = form.vkn.trim();
      payload.tckn = form.tckn.trim();
      payload.mukellefiyet_turu = form.mukellefiyet_turu;
      payload.defter_turu = form.defter_turu;
      payload.e_defter = form.e_defter;
      payload.serbest_meslek = form.serbest_meslek;
      payload.firma_bilgileri = {
        ...payload.firma_bilgileri,
        vergi_dairesi: form.vergi_dairesi.trim(),
        vd_kodu: form.vd_kodu.trim(),
        il: form.il.trim(),
        ilce: form.ilce.trim(),
        tel_no: form.tel_no.trim(),
        eposta: form.eposta.trim(),
        adres: form.adres.trim(),
      };
      payload.modul_bilgileri = {
        ...payload.modul_bilgileri,
        moduller: {
          ...payload.modul_bilgileri.moduller,
          genel_muhasebe: form.defter_turu === "Genel Muhasebe",
          isletme_defteri: form.defter_turu === "İşletme Defteri",
          e_defter: form.e_defter,
        },
      };

      await onCreate(payload);
      resetAndClose();
    } catch (err: any) {
      setError(err.message || "Firma oluşturulamadı.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-lg border border-slate-300 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Başlık */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-blue-700 text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[14px] font-bold text-slate-800">Yeni Firma Oluştur</h2>
              <p className="text-[11px] text-slate-500">
                Temel bilgileri girip kaydedin; detay sekmeleri sağ panelde düzenlenir.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Gövdesi */}
        <div className="p-4 space-y-3 overflow-y-auto">
          {error && (
            <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="field-label">Firma Tanıtıcı Adı *</label>
              <input
                autoFocus
                className="field-input font-medium"
                placeholder="Örn: ACME_TEKNOLOJİ_LTD_ŞTİ"
                value={form.tanitici_ad}
                onChange={(e) => setForm({ ...form, tanitici_ad: e.target.value })}
              />
            </div>

            <div>
              <label className="field-label">Firma Unvanı (Adı)</label>
              <input
                className="field-input"
                value={form.unvan_ad}
                onChange={(e) => setForm({ ...form, unvan_ad: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Firma Unvanı (Soyadı / Tür)</label>
              <input
                className="field-input"
                value={form.unvan_soyad}
                onChange={(e) => setForm({ ...form, unvan_soyad: e.target.value })}
              />
            </div>

            <div>
              <label className="field-label">Vergi Kimlik No (VKN)</label>
              <input
                className="field-input font-mono"
                maxLength={10}
                value={form.vkn}
                onChange={(e) => setForm({ ...form, vkn: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Şahıs ise T.C. Kimlik No</label>
              <input
                className="field-input font-mono"
                maxLength={11}
                value={form.tckn}
                onChange={(e) => setForm({ ...form, tckn: e.target.value })}
              />
            </div>

            <div>
              <label className="field-label">Mükellefiyet Türü</label>
              <select
                className="field-input"
                value={form.mukellefiyet_turu}
                onChange={(e) => setForm({ ...form, mukellefiyet_turu: e.target.value })}
              >
                <option>Anonim Şirket</option>
                <option>Limited Şirket</option>
                <option>Şahıs İşletmesi</option>
                <option>Adi Ortaklık</option>
                <option>İş Ortaklığı</option>
                <option>Kooperatif</option>
                <option>Dernek / Vakıf</option>
              </select>
            </div>
            <div>
              <label className="field-label">Defter Türü</label>
              <select
                className="field-input"
                value={form.defter_turu}
                onChange={(e) => setForm({ ...form, defter_turu: e.target.value })}
              >
                <option>Genel Muhasebe</option>
                <option>İşletme Defteri</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex flex-wrap gap-6 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[12px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.e_defter}
                  onChange={(e) => setForm({ ...form, e_defter: e.target.checked })}
                />
                E-Defter Mükellefi
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.serbest_meslek}
                  onChange={(e) =>
                    setForm({ ...form, serbest_meslek: e.target.checked })
                  }
                />
                Serbest Meslek
              </label>
            </div>

            <div>
              <label className="field-label">Vergi Dairesi</label>
              <input
                className="field-input"
                value={form.vergi_dairesi}
                onChange={(e) => setForm({ ...form, vergi_dairesi: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Vergi Dairesi Kodu</label>
              <input
                className="field-input font-mono"
                value={form.vd_kodu}
                onChange={(e) => setForm({ ...form, vd_kodu: e.target.value })}
              />
            </div>

            <div>
              <label className="field-label">İl</label>
              <input
                className="field-input"
                value={form.il}
                onChange={(e) => setForm({ ...form, il: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">İlçe</label>
              <input
                className="field-input"
                value={form.ilce}
                onChange={(e) => setForm({ ...form, ilce: e.target.value })}
              />
            </div>

            <div>
              <label className="field-label">Telefon</label>
              <input
                className="field-input"
                value={form.tel_no}
                onChange={(e) => setForm({ ...form, tel_no: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">e-Posta</label>
              <input
                type="email"
                className="field-input"
                value={form.eposta}
                onChange={(e) => setForm({ ...form, eposta: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="field-label">Adres</label>
              <input
                className="field-input"
                value={form.adres}
                onChange={(e) => setForm({ ...form, adres: e.target.value })}
              />
            </div>
          </div>
        </div>

        {/* Alt Butonlar */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded border border-slate-300 bg-white px-3.5 py-1.5 text-[12px] font-medium hover:bg-slate-100"
          >
            İptal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded bg-blue-700 px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {submitting ? "Oluşturuluyor..." : "Firmayı Oluştur"}
          </button>
        </div>
      </form>
    </div>
  );
};
