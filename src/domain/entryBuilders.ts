import type {
  DailySummary,
  ExpenseCategory,
  SavingsGoal,
  Transaction,
  TransactionType,
  UserPreferences,
  Wallet,
} from "./types";

export interface EntryInputPayload {
  type: TransactionType;
  amountVnd: number;
  walletId: string;
  targetWalletId?: string;
  category?: ExpenseCategory;
  note: string;
  date: string;
}

export function buildEntryTransaction(
  payload: EntryInputPayload,
  streetBuyChi: number,
  now: number = Date.now(),
  existing?: Transaction
): Transaction {
  const amount =
    payload.type === "asset_trade"
      ? Number((payload.amountVnd / Math.max(1, streetBuyChi)).toFixed(3))
      : payload.amountVnd;

  return {
    id: existing?.id ?? `tx-${now}`,
    type: payload.type,
    amount,
    vndAmount: payload.amountVnd,
    walletId: payload.walletId,
    targetWalletId: payload.targetWalletId,
    category: payload.category,
    note: payload.note,
    date: payload.date,
    createdAt: existing?.createdAt ?? now,
  };
}

export interface SumUpInputPayload {
  food: number;
  transport: number;
  other: number;
  otherCategory: ExpenseCategory;
  walletId: string;
  savedToday: number;
  incomeToday: number;
  liquidReconciled: number;
  note: string;
  verdictEn: string;
  verdictVi: string;
}

export function buildSumUpPayload(
  p: SumUpInputPayload,
  todayIso: string,
  now: number = Date.now()
): { transactions: Transaction[]; summary: DailySummary } {
  const walletId = p.walletId || "acb";
  const txns: Transaction[] = [];

  if (p.food > 0) {
    txns.push({
      id: `su-food-${now}`,
      type: "expense",
      amount: p.food,
      vndAmount: p.food,
      walletId,
      category: "Food & Dining",
      note: p.note || "Daily Check-in: Food",
      date: todayIso,
      createdAt: now,
    });
  }
  if (p.transport > 0) {
    txns.push({
      id: `su-tr-${now}`,
      type: "expense",
      amount: p.transport,
      vndAmount: p.transport,
      walletId,
      category: "Transport",
      note: p.note || "Daily Check-in: Transport",
      date: todayIso,
      createdAt: now + 1,
    });
  }
  if (p.other > 0) {
    txns.push({
      id: `su-oth-${now}`,
      type: "expense",
      amount: p.other,
      vndAmount: p.other,
      walletId,
      category: p.otherCategory || "Shopping",
      note: p.note || "Daily Check-in: Other",
      date: todayIso,
      createdAt: now + 2,
    });
  }
  if (p.savedToday > 0) {
    txns.push({
      id: `su-save-${now}`,
      type: "savings_deposit",
      amount: p.savedToday,
      vndAmount: p.savedToday,
      walletId,
      targetWalletId: "savings",
      note: "Daily Check-in: Saved",
      date: todayIso,
      createdAt: now + 3,
    });
  }
  if (p.incomeToday > 0) {
    txns.push({
      id: `su-inc-${now}`,
      type: "income",
      amount: p.incomeToday,
      vndAmount: p.incomeToday,
      walletId,
      note: "Daily Check-in: Income",
      date: todayIso,
      createdAt: now + 4,
    });
  }

  const summary: DailySummary = {
    id: `su-${todayIso}`,
    date: todayIso,
    spentToday: p.food + p.transport + p.other,
    savedToday: p.savedToday,
    incomeToday: p.incomeToday,
    liquidReconciled: p.liquidReconciled,
    note: p.note,
    verdictEn: p.verdictEn,
    verdictVi: p.verdictVi,
    createdAt: now,
  };

  return { transactions: txns, summary };
}

export interface OnboardingSetupInput {
  acbBalance: number;
  cakeDebt: number;
  vpbankDebt: number;
  cashBalance: number;
  savingsBalance: number;
  streetGoldChi: number;
  streetGoldCostVnd: number;
  usdHeld: number;
  streetBuyChi: number;
  monthlyBudget: number;
  monthlySavingsTarget: number;
  goldGoalChi: number;
}

export function buildOnboardingPayload(
  d: OnboardingSetupInput,
  currentStreetSellChi: number,
  now: number = Date.now()
): {
  wallets: Wallet[];
  prefUpdates: Partial<UserPreferences>;
  starterGoals: SavingsGoal[];
} {
  const starterGoals: SavingsGoal[] = [
    {
      id: "g-emergency",
      nameEn: "Emergency Fund",
      nameVi: "Quỹ dự phòng",
      saved: d.savingsBalance,
      target: Math.max(
        d.savingsBalance + d.monthlySavingsTarget * 3,
        d.monthlySavingsTarget * 6,
        30_000_000
      ),
      unit: "VND",
      createdAt: now,
    },
  ];
  if (d.goldGoalChi > 0 || d.streetGoldChi > 0) {
    starterGoals.push({
      id: "g-gold",
      nameEn: "Gold Accumulation",
      nameVi: "Tích lũy Vàng",
      saved: d.streetGoldChi,
      target: Math.max(d.goldGoalChi, d.streetGoldChi, 1),
      unit: "CHI",
      createdAt: now + 1,
    });
  }

  return {
    wallets: [
      { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: d.acbBalance },
      { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: d.cakeDebt },
      { id: "vpbank", name: "VPBank Credit", type: "credit_card", currency: "VND", initialBalance: d.vpbankDebt },
      { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: d.cashBalance },
      { id: "savings", name: "Emergency Fund", type: "savings", currency: "VND", initialBalance: d.savingsBalance },
      {
        id: "street_gold",
        name: "Street Gold",
        type: "street_gold",
        currency: "CHI",
        initialBalance: d.streetGoldChi,
        costBasisVnd: d.streetGoldCostVnd,
      },
      { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: d.usdHeld },
    ],
    prefUpdates: {
      streetBuyChi: d.streetBuyChi,
      ...(d.streetBuyChi >= currentStreetSellChi
        ? { streetSellChi: d.streetBuyChi + 370_000 }
        : {}),
      monthlyBudget: d.monthlyBudget,
      monthlySavingsTarget: d.monthlySavingsTarget,
      onboardingDone: true,
    },
    starterGoals,
  };
}
