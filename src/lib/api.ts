import type {
  BankAccount,
  Branch,
  ExpiringOfficial,
  FirmDetail,
  FirmListItem,
  Note,
  Official,
  Partner,
  PortalCredential,
  Stats,
  Subcontractor,
} from "../types/firm";

const STORAGE_KEY = "firma_kayit_server_url";
const CLIENT_ID_KEY = "firma_kayit_client_id";
export const CLIENT_VERSION = "0.11.0";

function getClientId(): string {
  try {
    let id = localStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `pc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return "client";
  }
}

export function getServerUrl(): string {
  const saved = localStorage.getItem(STORAGE_KEY);
  return (saved || "http://localhost:8787").replace(/\/+$/, "");
}

export function setServerUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, "") || "http://localhost:8787";
  localStorage.setItem(STORAGE_KEY, cleaned);
  return cleaned;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getServerUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Client-Id": getClientId(),
      "X-Client-Version": CLIENT_VERSION,
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let msg = `Sunucu hatası (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore parse errors
    }
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  health: () =>
    request<{ status: string; version: string; total_firms: number; db_path: string }>(
      "/api/health"
    ),
  checkServerUpdate: () =>
    request<{
      current_version: string;
      latest_version: string;
      has_update: boolean;
      asset_name: string;
      download_url: string | null;
      release_url: string;
    }>("/api/update/check"),
  applyServerUpdate: () =>
    request<{
      ok: boolean;
      updated: boolean;
      managed_by_launcher?: boolean;
      latest_version?: string;
      message: string;
    }>("/api/update/apply", { method: "POST" }),
  stats: () => request<Stats>("/api/stats"),
  listFirms: (q = "", activeOnly = false) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (activeOnly) params.set("active_only", "true");
    const qs = params.toString();
    return request<FirmListItem[]>(`/api/firms${qs ? `?${qs}` : ""}`);
  },
  getFirm: (id: string) => request<FirmDetail>(`/api/firms/${id}`),
  createFirm: (firm: FirmDetail) =>
    request<FirmDetail>("/api/firms", {
      method: "POST",
      body: JSON.stringify(firm),
    }),
  importFirms: (firms: FirmDetail[]) =>
    request<{
      inserted: number;
      skipped: number;
      safety_backup: string;
      warnings: string[];
    }>("/api/firms/import", {
      method: "POST",
      body: JSON.stringify({ firms }),
    }),
  updateFirm: (id: string, firm: FirmDetail) =>
    request<FirmDetail>(`/api/firms/${id}`, {
      method: "PUT",
      body: JSON.stringify(firm),
    }),
  deleteFirm: (id: string) =>
    request<void>(`/api/firms/${id}`, { method: "DELETE" }),
  addBranch: (firmId: string, body: Omit<Branch, "id" | "firm_id">) =>
    request<Branch>(`/api/firms/${firmId}/branches`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteBranch: (firmId: string, branchId: string) =>
    request<void>(`/api/firms/${firmId}/branches/${branchId}`, { method: "DELETE" }),
  addBankAccount: (firmId: string, body: Omit<BankAccount, "id" | "firm_id">) =>
    request<BankAccount>(`/api/firms/${firmId}/bank-accounts`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteBankAccount: (firmId: string, bankId: string) =>
    request<void>(`/api/firms/${firmId}/bank-accounts/${bankId}`, { method: "DELETE" }),
  addNote: (firmId: string, body: Omit<Note, "id" | "firm_id" | "created_at">) =>
    request<Note>(`/api/firms/${firmId}/notes`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteNote: (firmId: string, noteId: string) =>
    request<void>(`/api/firms/${firmId}/notes/${noteId}`, { method: "DELETE" }),
  addSubcontractor: (
    firmId: string,
    body: Omit<Subcontractor, "id" | "firm_id">
  ) =>
    request<Subcontractor>(`/api/firms/${firmId}/subcontractors`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteSubcontractor: (firmId: string, subId: string) =>
    request<void>(`/api/firms/${firmId}/subcontractors/${subId}`, {
      method: "DELETE",
    }),
  addOfficial: (firmId: string, body: Omit<Official, "id" | "firm_id">) =>
    request<Official>(`/api/firms/${firmId}/officials`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteOfficial: (firmId: string, officialId: string) =>
    request<void>(`/api/firms/${firmId}/officials/${officialId}`, {
      method: "DELETE",
    }),
  addPartner: (firmId: string, body: Omit<Partner, "id" | "firm_id">) =>
    request<Partner>(`/api/firms/${firmId}/partners`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deletePartner: (firmId: string, partnerId: string) =>
    request<void>(`/api/firms/${firmId}/partners/${partnerId}`, {
      method: "DELETE",
    }),
  listExpiringOfficials: (days = 30) =>
    request<ExpiringOfficial[]>(`/api/officials/expiring?days=${days}`),
  listPortals: (firmId: string) =>
    request<PortalCredential[]>(`/api/firms/${firmId}/portals`),
  upsertPortal: (
    firmId: string,
    portalKey: string,
    body: Omit<PortalCredential, "id" | "firm_id" | "portal_key" | "updated_at">
  ) =>
    request<PortalCredential>(`/api/firms/${firmId}/portals/${portalKey}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deletePortal: (firmId: string, portalKey: string) =>
    request<void>(`/api/firms/${firmId}/portals/${portalKey}`, {
      method: "DELETE",
    }),
  backupUrl: () => `${getServerUrl()}/api/backup`,
};
