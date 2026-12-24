import type {
  CardEmailRecord,
  CardRecordKind,
  CustomTip,
  DailySummary,
  SavingsGoal,
  Transaction,
  UserPreferences,
  Wallet,
} from "../domain/types";
import type { BackupPayload } from "../domain/schemas";

export const IS_CLOUD_MODE =
  (import.meta.env.VITE_CLOUD_MODE ?? "").toLowerCase() === "true";

export interface AuthUser {
  email: string;
  name?: string;
  picture?: string;
}

export interface CloudSnapshot {
  wallets: Wallet[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  cardRecords: CardEmailRecord[];
  dailySummaries: DailySummary[];
  customTips: CustomTip[];
  preferences: Partial<UserPreferences>;
}

export type CloudMutation =
  | { action: "add_transaction"; transaction: Transaction }
  | { action: "update_transaction"; transaction: Transaction }
  | { action: "delete_transaction"; id: string }
  | { action: "put_wallets"; wallets: Wallet[] }
  | { action: "set_preferences"; updates: Partial<UserPreferences> }
  | { action: "put_card_records"; records: CardEmailRecord[] }
  | { action: "update_card_record_kind"; id: string; kind: CardRecordKind }
  | { action: "log_card_record"; recordId: string; transaction: Transaction }
  | { action: "unlog_card_record"; recordId: string; transactionId?: string }
  | {
      action: "apply_statement_import";
      cardRecords: CardEmailRecord[];
      transactions: Transaction[];
      markLoggedIds?: string[];
      deleteCardRecordIds?: string[];
      deleteTransactionIds?: string[];
    }
  | {
      action: "apply_sum_up";
      transactions: Transaction[];
      summary: DailySummary;
    }
  | { action: "put_savings_goals"; goals: SavingsGoal[]; onlyIfEmpty?: boolean }
  | { action: "delete_savings_goal"; id: string }
  | { action: "seed_demo" }
  | { action: "import_backup"; payload: BackupPayload }
  | { action: "reset_all" };

const IFRAME_TOKEN_KEY = "mk_iframe_session";
let memoryToken: string | null = null;

function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== "undefined" && window.self !== window.top;
  } catch {
    return true;
  }
}

function getStoredBearerToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    const raw = window.sessionStorage.getItem(IFRAME_TOKEN_KEY);
    if (raw) {
      memoryToken = raw;
      return raw;
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
  return null;
}

function setStoredBearerToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) {
      window.sessionStorage.setItem(IFRAME_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(IFRAME_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("X-Requested-With", "MulaKeepr");
  const bearer = getStoredBearerToken();
  if (bearer && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${bearer}`);
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers,
  });

  if (res.status === 401) {
    setStoredBearerToken(null);
  }

  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json;
}

export async function fetchSession(): Promise<{
  authenticated: boolean;
  user?: AuthUser;
}> {
  try {
    const headers: Record<string, string> = { "X-Requested-With": "MulaKeepr" };
    const bearer = getStoredBearerToken();
    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    }
    const res = await fetch("/api/auth/me", {
      credentials: "same-origin",
      headers,
    });
    if (res.status === 401) {
      setStoredBearerToken(null);
      return { authenticated: false };
    }
    if (!res.ok) return { authenticated: false };
    return (await res.json()) as { authenticated: boolean; user?: AuthUser };
  } catch {
    return { authenticated: false };
  }
}

export async function signInWithGoogleCredential(credential: string): Promise<AuthUser> {
  const res = await apiFetch<{ authenticated: boolean; user: AuthUser; token?: string }>(
    "/api/auth/google",
    {
      method: "POST",
      body: JSON.stringify({ credential }),
    }
  );
  if (res.token && isEmbeddedFrame()) {
    setStoredBearerToken(res.token);
  }
  return res.user;
}

export async function signOutCloud(): Promise<void> {
  try {
    await apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
  } finally {
    setStoredBearerToken(null);
  }
}

export async function fetchCloudSnapshot(): Promise<CloudSnapshot> {
  return apiFetch<CloudSnapshot>("/api/data");
}

export async function mutateCloudData(mutation: CloudMutation): Promise<{
  ok: boolean;
  added?: number;
  importedCount?: number;
  snapshot: CloudSnapshot;
}> {
  return apiFetch("/api/data", {
    method: "POST",
    body: JSON.stringify(mutation),
  });
}
