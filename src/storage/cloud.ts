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

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("X-Requested-With", "MulaKeepr");
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers,
  });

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
    const res = await fetch("/api/auth/me", {
      credentials: "same-origin",
      headers: { "X-Requested-With": "MulaKeepr" },
    });
    if (!res.ok) return { authenticated: false };
    return (await res.json()) as { authenticated: boolean; user?: AuthUser };
  } catch {
    return { authenticated: false };
  }
}

export async function signInWithGoogleCredential(credential: string): Promise<AuthUser> {
  const res = await apiFetch<{ authenticated: boolean; user: AuthUser }>("/api/auth/google", {
    method: "POST",
    body: JSON.stringify({ credential }),
  });
  return res.user;
}

export async function signOutCloud(): Promise<void> {
  await apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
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
