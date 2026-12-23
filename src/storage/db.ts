import Dexie, { type Table } from "dexie";
import { createDefaultWallets, createDemoDataset } from "../domain/seedData";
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
  activeCycleMonth: "",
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

  await db.wallets.bulkPut(createDefaultWallets());
}

export async function seedDemoData(): Promise<void> {
  const demo = createDemoDataset();
  await db.transaction(
    "rw",
    [db.wallets, db.transactions, db.savingsGoals, db.cardRecords, db.preferences],
    async () => {
      await db.wallets.clear();
      await db.transactions.clear();
      await db.savingsGoals.clear();
      await db.cardRecords.clear();

      await db.wallets.bulkPut(demo.wallets);
      await db.transactions.bulkPut(demo.transactions);
      await db.savingsGoals.bulkPut(demo.savingsGoals);
      await db.cardRecords.bulkPut(demo.cardRecords);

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
