import { neon } from "@neondatabase/serverless";
import type {
  CardEmailRecord,
  CardRecordKind,
  CustomTip,
  DailySummary,
  ExpenseCategory,
  SavingsGoal,
  Transaction,
  TransactionType,
  UserPreferences,
  Wallet,
  WalletType,
} from "../../src/domain/types.js";

export interface CloudSnapshot {
  wallets: Wallet[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  cardRecords: CardEmailRecord[];
  dailySummaries: DailySummary[];
  customTips: CustomTip[];
  preferences: Partial<UserPreferences>;
}

export function getSql() {
  const url = (process.env.DATABASE_URL || "").trim();
  if (!url) {
    throw new Error("Server missing DATABASE_URL environment variable");
  }
  return neon(url);
}

let schemaReadyPromise: Promise<void> | null = null;

export async function ensureSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS wallets (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          currency TEXT NOT NULL,
          initial_balance DOUBLE PRECISION NOT NULL DEFAULT 0,
          cost_basis_vnd DOUBLE PRECISION
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          amount DOUBLE PRECISION NOT NULL,
          vnd_amount DOUBLE PRECISION NOT NULL,
          wallet_id TEXT NOT NULL,
          target_wallet_id TEXT,
          category TEXT,
          note TEXT NOT NULL,
          date TEXT NOT NULL,
          created_at BIGINT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS savings_goals (
          id TEXT PRIMARY KEY,
          name_en TEXT NOT NULL,
          name_vi TEXT NOT NULL,
          saved DOUBLE PRECISION NOT NULL DEFAULT 0,
          target DOUBLE PRECISION NOT NULL,
          unit TEXT NOT NULL,
          target_date TEXT,
          created_at BIGINT NOT NULL
        )
      `;
      await sql`
        ALTER TABLE savings_goals
        ADD COLUMN IF NOT EXISTS target_date TEXT
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS card_records (
          id TEXT PRIMARY KEY,
          bank TEXT NOT NULL,
          card_label TEXT NOT NULL,
          date_time TEXT NOT NULL,
          date_iso TEXT NOT NULL,
          merchant TEXT NOT NULL,
          category TEXT NOT NULL,
          channel TEXT NOT NULL,
          amount DOUBLE PRECISION NOT NULL,
          kind TEXT NOT NULL DEFAULT 'spend',
          message_id TEXT,
          logged BOOLEAN NOT NULL DEFAULT FALSE
        )
      `;
      await sql`
        ALTER TABLE card_records
        ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'spend'
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS daily_summaries (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL,
          spent_today DOUBLE PRECISION NOT NULL,
          saved_today DOUBLE PRECISION NOT NULL,
          income_today DOUBLE PRECISION NOT NULL,
          liquid_reconciled DOUBLE PRECISION,
          note TEXT NOT NULL DEFAULT '',
          verdict_en TEXT NOT NULL,
          verdict_vi TEXT NOT NULL,
          created_at BIGINT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS custom_tips (
          id TEXT PRIMARY KEY,
          title_en TEXT NOT NULL,
          title_vi TEXT NOT NULL,
          yield_text TEXT NOT NULL,
          time_text TEXT NOT NULL,
          steps_en JSONB NOT NULL,
          steps_vi JSONB NOT NULL,
          created_at BIGINT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS preferences (
          key TEXT PRIMARY KEY,
          value JSONB NOT NULL
        )
      `;
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
}

export const DEFAULT_WALLETS: Wallet[] = [
  { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: 0 },
  { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: 0 },
  { id: "vpbank", name: "VPBank Credit", type: "credit_card", currency: "VND", initialBalance: 0 },
  { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: 0 },
  { id: "savings", name: "Emergency Fund", type: "savings", currency: "VND", initialBalance: 0 },
  {
    id: "street_gold",
    name: "Street Gold",
    type: "street_gold",
    currency: "CHI",
    initialBalance: 0,
    costBasisVnd: 0,
  },
  { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: 0 },
];

export async function seedDefaultWalletsIfEmpty(): Promise<void> {
  const sql = getSql();
  const rows = (await sql`SELECT COUNT(*)::int AS cnt FROM wallets`) as Array<{ cnt: number }>;
  if ((rows[0]?.cnt ?? 0) > 0) return;

  await sql.transaction(
    DEFAULT_WALLETS.map(
      (w) => sql`
        INSERT INTO wallets (id, name, type, currency, initial_balance, cost_basis_vnd)
        VALUES (${w.id}, ${w.name}, ${w.type}, ${w.currency}, ${w.initialBalance}, ${w.costBasisVnd ?? null})
        ON CONFLICT (id) DO NOTHING
      `
    )
  );
}

export async function loadFullSnapshot(): Promise<CloudSnapshot> {
  const sql = getSql();
  const [walletRows, txnRows, goalRows, cardRows, summaryRows, tipRows, prefRows] =
    await Promise.all([
      sql`SELECT id, name, type, currency, initial_balance, cost_basis_vnd FROM wallets`,
      sql`
        SELECT id, type, amount, vnd_amount, wallet_id, target_wallet_id, category, note, date, created_at
        FROM transactions
        ORDER BY created_at DESC
      `,
      sql`
        SELECT id, name_en, name_vi, saved, target, unit, target_date, created_at
        FROM savings_goals
        ORDER BY created_at ASC
      `,
      sql`
        SELECT id, bank, card_label, date_time, date_iso, merchant, category, channel, amount, kind, message_id, logged
        FROM card_records
      `,
      sql`
        SELECT id, date, spent_today, saved_today, income_today, liquid_reconciled, note, verdict_en, verdict_vi, created_at
        FROM daily_summaries
        ORDER BY created_at DESC
      `,
      sql`
        SELECT id, title_en, title_vi, yield_text, time_text, steps_en, steps_vi, created_at
        FROM custom_tips
        ORDER BY created_at ASC
      `,
      sql`SELECT key, value FROM preferences`,
    ]);

  const wallets: Wallet[] = (walletRows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    type: String(r.type) as WalletType,
    currency: String(r.currency) as Wallet["currency"],
    initialBalance: Number(r.initial_balance),
    costBasisVnd: r.cost_basis_vnd == null ? undefined : Number(r.cost_basis_vnd),
  }));

  const transactions: Transaction[] = (txnRows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    type: String(r.type) as TransactionType,
    amount: Number(r.amount),
    vndAmount: Number(r.vnd_amount),
    walletId: String(r.wallet_id),
    targetWalletId: r.target_wallet_id == null ? undefined : String(r.target_wallet_id),
    category: r.category == null ? undefined : (String(r.category) as ExpenseCategory),
    note: String(r.note),
    date: String(r.date),
    createdAt: Number(r.created_at),
  }));

  const savingsGoals: SavingsGoal[] = (goalRows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    nameEn: String(r.name_en),
    nameVi: String(r.name_vi),
    saved: Number(r.saved),
    target: Number(r.target),
    unit: String(r.unit) as SavingsGoal["unit"],
    targetDate: r.target_date == null ? undefined : String(r.target_date),
    createdAt: Number(r.created_at),
  }));

  const cardRecords: CardEmailRecord[] = (cardRows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    bank: String(r.bank) as CardEmailRecord["bank"],
    cardLabel: String(r.card_label),
    dateTime: String(r.date_time),
    dateIso: String(r.date_iso),
    merchant: String(r.merchant),
    category: String(r.category) as ExpenseCategory,
    channel: String(r.channel) as CardEmailRecord["channel"],
    amount: Number(r.amount),
    kind:
      r.kind === "refund" || r.kind === "cancelled"
        ? (r.kind as CardRecordKind)
        : "spend",
    messageId: r.message_id == null ? undefined : String(r.message_id),
    logged: Boolean(r.logged),
  }));

  const dailySummaries: DailySummary[] = (summaryRows as Array<Record<string, unknown>>).map(
    (r) => ({
      id: String(r.id),
      date: String(r.date),
      spentToday: Number(r.spent_today),
      savedToday: Number(r.saved_today),
      incomeToday: Number(r.income_today),
      liquidReconciled: r.liquid_reconciled == null ? undefined : Number(r.liquid_reconciled),
      note: String(r.note ?? ""),
      verdictEn: String(r.verdict_en),
      verdictVi: String(r.verdict_vi),
      createdAt: Number(r.created_at),
    })
  );

  const customTips: CustomTip[] = (tipRows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    titleEn: String(r.title_en),
    titleVi: String(r.title_vi),
    yieldText: String(r.yield_text),
    timeText: String(r.time_text),
    stepsEn: Array.isArray(r.steps_en) ? r.steps_en.map(String) : [],
    stepsVi: Array.isArray(r.steps_vi) ? r.steps_vi.map(String) : [],
    createdAt: Number(r.created_at),
  }));

  const preferences: Partial<UserPreferences> = {};
  for (const row of prefRows as Array<{ key: string; value: unknown }>) {
    (preferences as Record<string, unknown>)[row.key] = row.value;
  }

  return {
    wallets,
    transactions,
    savingsGoals,
    cardRecords,
    dailySummaries,
    customTips,
    preferences,
  };
}
