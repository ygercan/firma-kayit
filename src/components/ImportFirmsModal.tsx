import React, { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import { createEmptyFirm, type FirmDetail, type FirmListItem } from "../types/firm";

interface ImportFirmsModalProps {
  open: boolean;
  existingFirms: FirmListItem[];
  onClose: () => void;
  onImported: (insertedCount: number) => void;
}

type RowStatus = "valid" | "duplicate" | "error";

interface ParsedRow {
  rowNo: number;
  status: RowStatus;
  reason?: string;
  firm: FirmDetail;
}

const TEMPLATE_HEADERS = [
  "Tanıtıcı Ad",
  "Ünvan / Ad",
  "Soyad",
  "VKN",
  "TCKN",
  "Şube Adı",
  "Mükellefiyet Türü",
  "Defter Türü",
  "E-Defter",
  "Vergi Dairesi",
  "Telefon",
  "E-Posta",
  "Adres",
  "NACE Kodu",
  "Faaliyet Adı",
  "Ticaret Sicil No",
  "MERSİS No",
];

function normalizeHeader(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/İ/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]/g, "");
}

function asBool(raw: string): boolean {
  const n = normalizeHeader(raw);
  return n === "1" || n === "e" || n === "evet" || n === "true" || n === "var";
}

function mapRowToFirm(obj: Record<string, string>): FirmDetail {
  const firm = createEmptyFirm();
  const get = (...aliases: string[]): string => {
    for (const a of aliases) {
      const val = obj[a];
      if (val !== undefined && val !== "") return val.trim();
    }
    return "";
  };

  firm.tanitici_ad = get(
    "taniticiad",
    "taniticiadi",
    "firmaadi",
    "firma",
    "unvan",
    "mukellef",
    "mukellefadi",
    "kisaad"
  );
  firm.unvan_ad = get("unvanad", "unvani", "ticariunvan", "ad", "unvan", "tamunvan");
  firm.unvan_soyad = get("soyad", "unvansoyad", "soyadi");
  if (!firm.tanitici_ad && firm.unvan_ad) {
    firm.tanitici_ad = [firm.unvan_ad, firm.unvan_soyad].filter(Boolean).join(" ");
  }

  firm.vkn = get("vkn", "vergino", "vergikimlikno", "vergikimliknumarasi", "verginumarasi").replace(
    /\D/g,
    ""
  );
  firm.tckn = get("tckn", "tc", "tckimlikno", "tckimliknumarasi", "kimlikno").replace(/\D/g, "");
  firm.sube_adi = get("subeadi", "sube", "merkezsube") || "MERKEZ";
  firm.mukellefiyet_turu =
    get("mukellefiyetturu", "mukellefiyet", "sirketturu", "tur") || "Anonim Şirket";
  firm.defter_turu = get("defterturu", "defter", "deftertipi") || "Genel Muhasebe";

  const eDefterRaw = get("edefter", "edeftermi");
  if (eDefterRaw) firm.e_defter = asBool(eDefterRaw);

  const serbestRaw = get("serbestmeslek", "smm");
  if (serbestRaw) firm.serbest_meslek = asBool(serbestRaw);

  const aktifRaw = get("aktif", "durum");
  if (aktifRaw) {
    const norm = normalizeHeader(aktifRaw);
    firm.aktif = !(norm === "0" || norm === "h" || norm === "hayir" || norm === "false" || norm === "pasif");
  }

  const vergiDairesi = get("vergidairesi", "vd", "vergidairesiadi");
  const vdKodu = get("vdkodu", "vergidairesikodu");
  const tel = get("telefon", "tel", "cep", "cep1", "telefonno", "gsm");
  const eposta = get("eposta", "email", "mail");
  const adres = get("adres", "isadresi", "isyeriadresi");
  const kep = get("kep", "kepadresi");

  if (vergiDairesi) firm.firma_bilgileri.vergi_dairesi = vergiDairesi;
  if (vdKodu) firm.firma_bilgileri.vd_kodu = vdKodu;
  if (tel) firm.firma_bilgileri.cep1 = tel;
  if (eposta) firm.firma_bilgileri.eposta = eposta;
  if (adres) firm.firma_bilgileri.adres = adres;
  if (kep) firm.firma_bilgileri.kep = kep;

  const nace = get("nace", "nacekodu", "faaliyetkodu");
  const faaliyetAdi = get("faaliyetadi", "faaliyetkonusu", "faaliyet", "istigalkonusu");
  const ticSicilNo = get("ticaretsicilno", "ticsicilno", "sicilno");
  const mersisNo = get("mersisno", "mersis");
  const kurulusTarihi = get("kurulustarihi", "isbaslamatarihi", "acilis");

  if (nace) firm.faaliyet_bilgileri.nace_kodu = nace;
  if (faaliyetAdi) firm.faaliyet_bilgileri.faaliyet_adi = faaliyetAdi;
  if (ticSicilNo) firm.faaliyet_bilgileri.tic_sicil_no = ticSicilNo;
  if (mersisNo) firm.faaliyet_bilgileri.mersis_no = mersisNo;
  if (kurulusTarihi) firm.faaliyet_bilgileri.kurulus_tarihi = kurulusTarihi;

  return firm;
}

export const ImportFirmsModal: React.FC<ImportFirmsModalProps> = ({
  open,
  existingFirms,
  onClose,
  onImported,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [parseError, setParseError] = useState("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{
    inserted: number;
    skipped: number;
    safety_backup: string;
    warnings: string[];
  } | null>(null);

  const existingVkns = useMemo(() => {
    const s = new Set<string>();
    for (const f of existingFirms) {
      const v = (f.vkn || "").trim();
      if (v) s.add(v);
    }
    return s;
  }, [existingFirms]);

  const existingTckns = useMemo(() => {
    const s = new Set<string>();
    for (const f of existingFirms) {
      const t = (f.tckn || "").trim();
      if (t) s.add(t);
    }
    return s;
  }, [existingFirms]);

  const summary = useMemo(() => {
    let valid = 0;
    let duplicate = 0;
    let error = 0;
    for (const r of rows) {
      if (r.status === "valid") valid += 1;
      else if (r.status === "duplicate") duplicate += 1;
      else error += 1;
    }
    return { valid, duplicate, error };
  }, [rows]);

  if (!open) return null;

  const resetState = () => {
    setFileName("");
    setRows([]);
    setParseError("");
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sampleRow = [
      "ÖRNEK A.Ş.",
      "Örnek Ticaret A.Ş.",
      "",
      "1234567890",
      "",
      "MERKEZ",
      "Anonim Şirket",
      "Genel Muhasebe",
      "Hayır",
      "Çankaya V.D.",
      "0532 000 00 00",
      "info@ornek.com",
      "Ankara",
      "62.01.01",
      "Bilgisayar programlama faaliyetleri",
      "123456",
      "0123456789000012",
    ];
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, sampleRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Firmalar");
    XLSX.writeFile(wb, "Ornek_Firma_Aktarim_Sablonu.xlsx");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError("");
    setResult(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", raw: false });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        setParseError("Dosyada çalışma sayfası bulunamadı.");
        setRows([]);
        return;
      }

      const sheet = workbook.Sheets[firstSheet];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        blankrows: false,
      });

      if (matrix.length < 2) {
        setParseError("Dosyada başlık satırı dışında içe aktarılacak veri bulunamadı.");
        setRows([]);
        return;
      }

      const headerKeys = (matrix[0] || []).map((cell) => normalizeHeader(cell));
      const seenVkns = new Set<string>(existingVkns);
      const seenTckns = new Set<string>(existingTckns);
      const parsed: ParsedRow[] = [];

      for (let i = 1; i < matrix.length; i += 1) {
        const line = matrix[i] || [];
        const obj: Record<string, string> = {};
        let hasAnyValue = false;

        for (let c = 0; c < headerKeys.length; c += 1) {
          const key = headerKeys[c];
          if (!key) continue;
          const val = String(line[c] ?? "").trim();
          if (val) hasAnyValue = true;
          if (!obj[key]) obj[key] = val;
        }
        if (!hasAnyValue) continue;

        const firm = mapRowToFirm(obj);
        const rowNo = i + 1;

        if (!firm.tanitici_ad) {
          parsed.push({
            rowNo,
            status: "error",
            reason: "Tanıtıcı Ad / Ünvan boş",
            firm,
          });
          continue;
        }

        if (firm.vkn && firm.vkn.length !== 10) {
          parsed.push({
            rowNo,
            status: "error",
            reason: `Geçersiz VKN (${firm.vkn.length} hane, 10 olmalı)`,
            firm,
          });
          continue;
        }

        if (firm.tckn && firm.tckn.length !== 11) {
          parsed.push({
            rowNo,
            status: "error",
            reason: `Geçersiz TCKN (${firm.tckn.length} hane, 11 olmalı)`,
            firm,
          });
          continue;
        }

        if (firm.vkn && seenVkns.has(firm.vkn)) {
          parsed.push({
            rowNo,
            status: "duplicate",
            reason: existingVkns.has(firm.vkn)
              ? `VKN ${firm.vkn} sistemde kayıtlı — atlanacak`
              : `VKN ${firm.vkn} dosyada tekrar ediyor — atlanacak`,
            firm,
          });
          continue;
        }

        if (firm.tckn && seenTckns.has(firm.tckn)) {
          parsed.push({
            rowNo,
            status: "duplicate",
            reason: existingTckns.has(firm.tckn)
              ? `TCKN ${firm.tckn} sistemde kayıtlı — atlanacak`
              : `TCKN ${firm.tckn} dosyada tekrar ediyor — atlanacak`,
            firm,
          });
          continue;
        }

        if (firm.vkn) seenVkns.add(firm.vkn);
        if (firm.tckn) seenTckns.add(firm.tckn);

        parsed.push({ rowNo, status: "valid", firm });
      }

      if (parsed.length === 0) {
        setParseError("Dosyada işlenebilir satır bulunamadı.");
      }
      setRows(parsed);
    } catch (err: any) {
      setParseError(`Dosya okunamadı: ${err?.message || err}`);
      setRows([]);
    }
  };

  const handleImport = async () => {
    const validFirms = rows.filter((r) => r.status === "valid").map((r) => r.firm);
    if (validFirms.length === 0) return;

    setImporting(true);
    setParseError("");
    try {
      const res = await api.importFirms(validFirms);
      const clientSkippedWarnings = rows
        .filter((r) => r.status !== "valid")
        .map((r) => `Satır ${r.rowNo}: ${r.reason || "Atlandı"}`);

      setResult({
        inserted: res.inserted,
        skipped: res.skipped + (rows.length - validFirms.length),
        safety_backup: res.safety_backup,
        warnings: [...clientSkippedWarnings, ...res.warnings],
      });
      if (res.inserted > 0) {
        onImported(res.inserted);
      }
    } catch (err: any) {
      setParseError(`İçe aktarım başarısız: ${err?.message || err}`);
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--lg-backdrop)", backdropFilter: "blur(6px)" }}
      onClick={handleClose}
    >
      <div
        className="glass-card w-full max-w-4xl max-h-[88vh] flex flex-col gap-3 p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b pb-2.5" style={{ borderColor: "var(--lg-border-subtle)" }}>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-[14px] font-bold" style={{ color: "var(--lg-text)" }}>
                Excel / CSV ile Firma İçe Aktar
              </h2>
              <p className="text-[11px]" style={{ color: "var(--lg-text-soft)" }}>
                Sadece firma ana kartı aktarılır. Mevcut VKN / TCKN eşleşmeleri atlanır ve uyarı verilir.
              </p>
            </div>
          </div>
          <button type="button" onClick={handleClose} className="glass-btn p-1.5" title="Kapat">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="glass-primary flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold"
              disabled={importing}
            >
              <Upload className="h-3.5 w-3.5" />
              Excel / CSV Dosyası Seç
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="glass-btn flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
            >
              <Download className="h-3.5 w-3.5" />
              Örnek Şablon İndir (.xlsx)
            </button>
          </div>
          {fileName && (
            <span className="text-[11.5px] font-medium truncate max-w-[260px]" style={{ color: "var(--lg-text-muted)" }}>
              Seçili: {fileName}
            </span>
          )}
        </div>

        {parseError && (
          <div className="flex items-center gap-2 rounded-[10px] border border-red-300/60 bg-red-500/10 px-3 py-2 text-[12px] text-red-600">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {result ? (
          <div className="flex-1 overflow-y-auto space-y-3 py-1">
            <div className="flex items-start gap-2.5 rounded-[12px] border border-emerald-400/40 bg-emerald-500/10 p-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-[12.5px]">
                <div className="font-bold text-emerald-700">
                  İçe aktarım tamamlandı: {result.inserted} firma eklendi, {result.skipped} satır atlandı.
                </div>
                <div className="text-[11px] mt-1" style={{ color: "var(--lg-text-muted)" }}>
                  İşlem öncesi güvenlik yedeği: <code>{result.safety_backup}</code>
                </div>
              </div>
            </div>

            {result.warnings.length > 0 && (
              <div className="rounded-[12px] border border-amber-400/40 bg-amber-500/10 p-3 space-y-1">
                <div className="text-[12px] font-semibold text-amber-700 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Uyarılar / Atlanan Satırlar ({result.warnings.length})
                </div>
                <ul className="max-h-56 overflow-y-auto text-[11.5px] space-y-0.5 list-disc pl-5" style={{ color: "var(--lg-text-muted)" }}>
                  {result.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : rows.length > 0 ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700">
                Eklenecek: {summary.valid}
              </span>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-700">
                Mükerrer (Atlanacak): {summary.duplicate}
              </span>
              <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 font-semibold text-red-700">
                Hatalı (Atlanacak): {summary.error}
              </span>
            </div>

            <div className="flex-1 overflow-auto rounded-[10px] border" style={{ borderColor: "var(--lg-border-subtle)" }}>
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead className="sticky top-0" style={{ background: "var(--lg-surface-strong)" }}>
                  <tr className="border-b" style={{ borderColor: "var(--lg-border-subtle)" }}>
                    <th className="px-2.5 py-1.5 font-semibold">Satır</th>
                    <th className="px-2.5 py-1.5 font-semibold">Durum</th>
                    <th className="px-2.5 py-1.5 font-semibold">Tanıtıcı Ad</th>
                    <th className="px-2.5 py-1.5 font-semibold">VKN / TCKN</th>
                    <th className="px-2.5 py-1.5 font-semibold">Mükellefiyet</th>
                    <th className="px-2.5 py-1.5 font-semibold">Not / Uyarı</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.rowNo}
                      className="border-b last:border-b-0"
                      style={{
                        borderColor: "var(--lg-border-subtle)",
                        background:
                          r.status === "duplicate"
                            ? "rgba(245, 158, 11, 0.08)"
                            : r.status === "error"
                            ? "rgba(239, 68, 68, 0.08)"
                            : undefined,
                      }}
                    >
                      <td className="px-2.5 py-1.5 tabular-nums">{r.rowNo}</td>
                      <td className="px-2.5 py-1.5 whitespace-nowrap">
                        {r.status === "valid" ? (
                          <span className="font-semibold text-emerald-700">Yeni</span>
                        ) : r.status === "duplicate" ? (
                          <span className="font-semibold text-amber-700">Atlanacak</span>
                        ) : (
                          <span className="font-semibold text-red-700">Hatalı</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 font-medium">{r.firm.tanitici_ad || "—"}</td>
                      <td className="px-2.5 py-1.5 tabular-nums">
                        {r.firm.vkn || r.firm.tckn || "—"}
                      </td>
                      <td className="px-2.5 py-1.5">{r.firm.mukellefiyet_turu}</td>
                      <td className="px-2.5 py-1.5" style={{ color: "var(--lg-text-muted)" }}>
                        {r.reason || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div
            className="flex-1 flex flex-col items-center justify-center rounded-[12px] border border-dashed py-12 text-center gap-2"
            style={{ borderColor: "var(--lg-border-subtle)", color: "var(--lg-text-soft)" }}
          >
            <FileSpreadsheet className="h-9 w-9 opacity-50" />
            <div className="text-[12.5px] font-medium">
              Örnek şablonu indirin veya mevcut Excel/CSV dosyanızı seçin
            </div>
            <div className="text-[11px] max-w-md">
              Başlıklar esnek eşleşir: <code>Tanıtıcı Ad</code>, <code>Ünvan</code>, <code>VKN</code>,{" "}
              <code>TCKN</code>, <code>Vergi Dairesi</code>, <code>Telefon</code>, <code>Adres</code>,{" "}
              <code>NACE Kodu</code>...
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t pt-2.5" style={{ borderColor: "var(--lg-border-subtle)" }}>
          {result ? (
            <>
              <button type="button" onClick={resetState} className="glass-btn px-3 py-1.5 text-[12px]">
                Yeni Dosya Seç
              </button>
              <button type="button" onClick={handleClose} className="glass-primary px-4 py-1.5 text-[12px] font-semibold">
                Tamam
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={handleClose} disabled={importing} className="glass-btn px-3 py-1.5 text-[12px]">
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={importing || summary.valid === 0}
                className="glass-primary px-4 py-1.5 text-[12px] font-semibold disabled:opacity-50"
              >
                {importing ? "Aktarılıyor..." : `${summary.valid} Firmayı İçe Aktar`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
