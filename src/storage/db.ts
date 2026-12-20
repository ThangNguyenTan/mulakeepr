import Dexie, { type Table } from "dexie";
import type {
  CardEmailRecord,
  CustomTip,
  DailySummary,
  MarketRates,
  SavingsGoal,
  Transaction,
  UserPreferences,
  Wallet,
} from "../domain/types";

export interface PreferenceRow {
  key: string;
  value: unknown;
}

export interface MarketCacheRow {
  key: string;
  payload: MarketRates;
  updatedAt: number;
}

class MulaKeeprDB extends Dexie {
  wallets!: Table<Wallet, string>;
  transactions!: Table<Transaction, string>;
  savingsGoals!: Table<SavingsGoal, string>;
  cardRecords!: Table<CardEmailRecord, string>;
  dailySummaries!: Table<DailySummary, string>;
  customTips!: Table<CustomTip, string>;
  marketCache!: Table<MarketCacheRow, string>;
  preferences!: Table<PreferenceRow, string>;

  constructor() {
    super("MulaKeeprDB");
    this.version(1).stores({
      wallets: "id, type",
      transactions: "id, type, walletId, date, createdAt",
      savingsGoals: "id, createdAt",
      cardRecords: "id, bank, dateIso, logged, messageId",
      dailySummaries: "id, date, createdAt",
      customTips: "id, createdAt",
      marketCache: "key, updatedAt",
      preferences: "key",
    });
  }
}

export const db = new MulaKeeprDB();

const ENV_GMAIL_CLIENT_ID = (import.meta.env.VITE_GMAIL_CLIENT_ID ?? "").trim();

export const DEFAULT_PREFERENCES: UserPreferences = {
  lang: "en",
  theme: "dark",
  hideBalance: false,
  nwUnit: "VND",
  goldUnit: "CHI",
  usdMode: "MARKET",
  streetBuyChi: 13_380_000,
  streetSellChi: 13_750_000,
  usdStreet: 26_420,
  monthlyBudget: 0,
  monthlySavingsTarget: 10_000_000,
  gmailClientId: ENV_GMAIL_CLIENT_ID,
  customGoldFeedUrl: "",
  onboardingDone: false,
  tipStreak: 0,
  savedTipIds: [],
  lastBackupAt: null,
};

export async function getPreferences(): Promise<UserPreferences> {
  const rows = await db.preferences.toArray();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const merged = {
    ...DEFAULT_PREFERENCES,
    ...(Object.fromEntries(map) as Partial<UserPreferences>),
  };
  if (!merged.gmailClientId && ENV_GMAIL_CLIENT_ID) {
    merged.gmailClientId = ENV_GMAIL_CLIENT_ID;
  }
  return merged;
}

export async function setPreference<K extends keyof UserPreferences>(
  key: K,
  value: UserPreferences[K]
): Promise<void> {
  await db.preferences.put({ key, value });
}

export async function seedEmptyDefaultsIfNeeded(): Promise<void> {
  const count = await db.wallets.count();
  if (count > 0) return;

  await db.wallets.bulkPut([
    { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: 0 },
    { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: 0 },
    { id: "vpbank", name: "VPBank Credit", type: "credit_card", currency: "VND", initialBalance: 0 },
    { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: 0 },
    { id: "savings", name: "Emergency Fund", type: "savings", currency: "VND", initialBalance: 0 },
    { id: "street_gold", name: "Street Gold", type: "street_gold", currency: "CHI", initialBalance: 0, costBasisVnd: 0 },
    { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: 0 },
  ]);
}

export async function seedDemoData(): Promise<void> {
  const now = Date.now();
  await db.transaction(
    "rw",
    [db.wallets, db.transactions, db.savingsGoals, db.cardRecords, db.preferences],
    async () => {
      await db.wallets.clear();
      await db.transactions.clear();
      await db.savingsGoals.clear();
      await db.cardRecords.clear();

      await db.wallets.bulkPut([
        { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: 47_695_000 },
        { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: 0 },
        { id: "vpbank", name: "VPBank Credit", type: "credit_card", currency: "VND", initialBalance: 0 },
        { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: 2_700_000 },
        { id: "savings", name: "Emergency Fund", type: "savings", currency: "VND", initialBalance: 71_000_000 },
        {
          id: "street_gold",
          name: "Street Gold",
          type: "street_gold",
          currency: "CHI",
          initialBalance: 4.0,
          costBasisVnd: 49_675_000,
        },
        { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: 250 },
      ]);

      await db.transactions.bulkPut([
        {
          id: "demo-1",
          type: "expense",
          amount: 145_000,
          vndAmount: 145_000,
          walletId: "acb",
          category: "Food & Dining",
          note: "Highlands & Lunch",
          date: "2026-12-13",
          createdAt: now - 1000,
        },
        {
          id: "demo-2",
          type: "income",
          amount: 3_500_000,
          vndAmount: 3_500_000,
          walletId: "acb",
          note: "UI Audit Freelance",
          date: "2026-12-12",
          createdAt: now - 2000,
        },
        {
          id: "demo-3",
          type: "asset_trade",
          amount: 0.5,
          vndAmount: 6_875_000,
          walletId: "acb",
          targetWalletId: "street_gold",
          note: "Bought 0.5 chi Street Gold",
          date: "2026-12-11",
          createdAt: now - 3000,
        },
        {
          id: "demo-4",
          type: "savings_deposit",
          amount: 5_000_000,
          vndAmount: 5_000_000,
          walletId: "acb",
          targetWalletId: "savings",
          note: "Emergency Fund Deposit",
          date: "2026-12-10",
          createdAt: now - 4000,
        },
        {
          id: "demo-5",
          type: "expense",
          amount: 1_150_000,
          vndAmount: 1_150_000,
          walletId: "acb",
          category: "Housing & Bills",
          note: "Electricity & Fiber",
          date: "2026-12-08",
          createdAt: now - 5000,
        },
        {
          id: "demo-6",
          type: "transfer",
          amount: 1_500_000,
          vndAmount: 1_500_000,
          walletId: "acb",
          targetWalletId: "cash",
          note: "ATM Cash Withdrawal",
          date: "2026-12-06",
          createdAt: now - 6000,
        },
      ]);

      await db.savingsGoals.bulkPut([
        {
          id: "g-emergency",
          nameEn: "Emergency Fund",
          nameVi: "Quỹ dự phòng",
          saved: 50_000_000,
          target: 60_000_000,
          unit: "VND",
          createdAt: now - 3000,
        },
        {
          id: "g-gold",
          nameEn: "Gold Accumulation",
          nameVi: "Tích lũy Vàng",
          saved: 4.5,
          target: 5.0,
          unit: "CHI",
          createdAt: now - 2000,
        },
        {
          id: "g-trip",
          nameEn: "Da Nang Trip",
          nameVi: "Du lịch Đà Nẵng",
          saved: 6_000_000,
          target: 10_000_000,
          unit: "VND",
          createdAt: now - 1000,
        },
      ]);

      await db.cardRecords.bulkPut([
        {
          id: "demo-rec-1",
          bank: "Cake",
          cardLabel: "Cake · ••8811",
          dateTime: "13/12/2026 07:33",
          dateIso: "2026-12-13",
          merchant: "Shopee VN",
          category: "Shopping",
          channel: "ECOM",
          amount: 1_777_930,
          logged: true,
        },
        {
          id: "demo-rec-2",
          bank: "VPBank",
          cardLabel: "VPBank Credit",
          dateTime: "11/12/2026 10:00",
          dateIso: "2026-12-11",
          merchant: "Grab* Ride",
          category: "Transport",
          channel: "Credit",
          amount: 61_540,
          logged: true,
        },
        {
          id: "demo-rec-3",
          bank: "Cake",
          cardLabel: "Cake · ••8811",
          dateTime: "09/12/2026 19:15",
          dateIso: "2026-12-09",
          merchant: "Highlands Coffee",
          category: "Food & Dining",
          channel: "POS",
          amount: 115_000,
          logged: false,
        },
      ]);

      await setPreference("onboardingDone", true);
      await setPreference("tipStreak", 4);
      await setPreference("monthlyBudget", 15_000_000);
      await setPreference("monthlySavingsTarget", 10_000_000);
    }
  );
}

export async function resetAllData(): Promise<void> {
  await db.transaction(
    "rw",
    [
      db.wallets,
      db.transactions,
      db.savingsGoals,
      db.cardRecords,
      db.dailySummaries,
      db.customTips,
      db.preferences,
    ],
    async () => {
      await db.wallets.clear();
      await db.transactions.clear();
      await db.savingsGoals.clear();
      await db.cardRecords.clear();
      await db.dailySummaries.clear();
      await db.customTips.clear();
      await db.preferences.clear();
    }
  );
  await seedEmptyDefaultsIfNeeded();
}
