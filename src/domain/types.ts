export type WalletType =
  | "bank"
  | "cash"
  | "credit_card"
  | "savings"
  | "street_gold"
  | "usd";

export type TransactionType =
  | "expense"
  | "income"
  | "transfer"
  | "savings_deposit"
  | "asset_trade";

export type ExpenseCategory =
  | "Food & Dining"
  | "Housing & Bills"
  | "Transport"
  | "Shopping"
  | "Health"
  | "Other";

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  currency: "VND" | "USD" | "CHI";
  initialBalance: number;
  costBasisVnd?: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // Always positive in wallet's native unit (VND for VND/credit/savings, CHI for gold, USD for usd)
  vndAmount: number; // Equivalent VND value at time of transaction
  walletId: string;
  targetWalletId?: string;
  category?: ExpenseCategory;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
}

export interface SavingsGoal {
  id: string;
  nameEn: string;
  nameVi: string;
  saved: number;
  target: number;
  unit: "VND" | "CHI";
  targetDate?: string; // YYYY-MM-DD
  createdAt: number;
}

export type CardRecordKind = "spend" | "refund" | "cancelled";

export interface CardEmailRecord {
  id: string;
  bank: "Cake" | "VPBank";
  cardLabel: string;
  dateTime: string;
  dateIso: string; // YYYY-MM-DD
  merchant: string;
  category: ExpenseCategory;
  channel: "ECOM" | "POS" | "Credit";
  amount: number;
  kind?: CardRecordKind;
  messageId?: string;
  logged: boolean;
}

export interface DailySummary {
  id: string;
  date: string; // YYYY-MM-DD
  spentToday: number;
  savedToday: number;
  incomeToday: number;
  liquidReconciled?: number;
  note: string;
  verdictEn: string;
  verdictVi: string;
  createdAt: number;
}

export interface CustomTip {
  id: string;
  titleEn: string;
  titleVi: string;
  yieldText: string;
  timeText: string;
  stepsEn: string[];
  stepsVi: string[];
  createdAt: number;
}

export interface MarketRates {
  streetBuyChi: number;
  streetSellChi: number;
  usdMarket: number;
  usdStreet: number;
  usdUpdatedAt: number;
  usdSource: "live" | "cached";
  goldHistory: Array<{ day: string; street: number }>;
  usdHistory: Array<{ day: string; market: number; street: number }>;
}

export interface UserPreferences {
  lang: "en" | "vi";
  theme: "dark" | "light";
  hideBalance: boolean;
  nwUnit: "VND" | "USD" | "CHI";
  goldUnit: "CHI" | "LUONG";
  usdMode: "MARKET" | "STREET";
  streetBuyChi: number;
  streetSellChi: number;
  usdStreet: number;
  monthlyBudget: number;
  monthlySavingsTarget: number;
  gmailClientId: string;
  customGoldFeedUrl: string;
  onboardingDone: boolean;
  tipStreak: number;
  savedTipIds: string[];
  lastBackupAt: number | null;
  activeCycleMonth: string;
}
