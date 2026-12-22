import { guessExpenseCategory } from "./bankEmailParser";
import type {
  ExpenseCategory,
  MarketRates,
  Transaction,
  Wallet,
} from "./types";
import { fmtVnd } from "./format";

const CARD_BILL_PAYMENT_RE =
  /thanh\s*to[aá]n\s*(?:d[uư]\s*n[oợ]|sao\s*k[eê])|tr[aả]\s*n[oợ]\s*th[eẻ]|payment\s*thank\s*you|auto\s*debit|bill\s*payment|n[oộ]p\s*ti[eề]n\s*tr[aả]\s*n[oợ]|chuy[eể]n\s*ti[eề]n\s*thanh\s*to[aá]n\s*th[eẻ]/i;

export function getSpendingPeriodWindow(monthPrefix: string): {
  startIso: string;
  endIso: string;
} {
  const m = monthPrefix.match(/^(\d{4})-(\d{2})/);
  const now = new Date();
  const year = m ? Number(m[1]) : now.getUTCFullYear();
  const month = m ? Number(m[2]) : now.getUTCMonth() + 1;

  const startDate = new Date(Date.UTC(year, month - 2, 20));
  const startYear = startDate.getUTCFullYear();
  const startMonth = String(startDate.getUTCMonth() + 1).padStart(2, "0");

  return {
    startIso: `${startYear}-${startMonth}-20`,
    endIso: `${year}-${String(month).padStart(2, "0")}-19`,
  };
}

export function isDateInSpendingPeriod(
  dateIso: string,
  monthPrefix: string
): boolean {
  const { startIso, endIso } = getSpendingPeriodWindow(monthPrefix);
  return dateIso >= startIso && dateIso <= endIso;
}

export function isRefundTransaction(tx: Transaction): boolean {
  return (
    tx.walletId === "card_refund" ||
    tx.note.startsWith("[Refund]") ||
    tx.note.startsWith("[Cancelled]")
  );
}

export function isSpendingRefundTransaction(tx: Transaction): boolean {
  return isRefundTransaction(tx) && !CARD_BILL_PAYMENT_RE.test(tx.note);
}

export function getEffectiveTransactionCategory(
  tx: Transaction
): ExpenseCategory | undefined {
  if (tx.category) return tx.category;
  if (tx.type === "expense") return "Other";
  if (isSpendingRefundTransaction(tx)) {
    const cleanNote = tx.note.replace(/^\[(?:Refund|Cancelled)\]\s*/i, "");
    return guessExpenseCategory(cleanNote);
  }
  return undefined;
}

export function computeWalletBalance(
  wallet: Wallet,
  transactions: Transaction[]
): number {
  let balance = wallet.initialBalance;

  for (const tx of transactions) {
    if (tx.walletId === wallet.id) {
      if (tx.type === "income") {
        balance += tx.amount;
      } else if (
        tx.type === "expense" ||
        tx.type === "transfer" ||
        tx.type === "savings_deposit"
      ) {
        if (wallet.type === "credit_card") {
          balance += tx.amount; // Credit card balance represents debt owed
        } else {
          balance -= tx.amount;
        }
      } else if (tx.type === "asset_trade") {
        balance -= tx.vndAmount;
      }
    }

    if (tx.targetWalletId === wallet.id) {
      if (tx.type === "transfer") {
        if (wallet.type === "credit_card") {
          balance -= tx.amount; // Paying off credit card reduces debt
        } else {
          balance += tx.amount;
        }
      } else if (tx.type === "savings_deposit" || tx.type === "asset_trade") {
        balance += tx.amount;
      }
    }
  }

  return balance;
}

export interface NetWorthSummary {
  totalVnd: number;
  liquidVnd: number;
  savingsVnd: number;
  goldUsdVnd: number;
  creditDebtVnd: number;
  streetGoldChi: number;
  streetGoldValVnd: number;
  streetGoldCostVnd: number;
  streetGoldPnlVnd: number;
  usdHeld: number;
  usdValVnd: number;
}

export function computeNetWorth(
  wallets: Wallet[],
  transactions: Transaction[],
  rates: Pick<MarketRates, "streetBuyChi" | "usdMarket" | "usdStreet">,
  usdMode: "MARKET" | "STREET"
): NetWorthSummary {
  let liquidVnd = 0;
  let savingsVnd = 0;
  let creditDebtVnd = 0;
  let streetGoldChi = 0;
  let streetGoldCostVnd = 0;
  let usdHeld = 0;

  const activeUsdRate = usdMode === "MARKET" ? rates.usdMarket : rates.usdStreet;

  for (const w of wallets) {
    const bal = computeWalletBalance(w, transactions);
    if (w.type === "bank" || w.type === "cash") {
      liquidVnd += bal;
    } else if (w.type === "savings") {
      savingsVnd += bal;
    } else if (w.type === "credit_card") {
      creditDebtVnd += Math.max(0, bal);
    } else if (w.type === "street_gold") {
      streetGoldChi += Math.max(0, bal);
      streetGoldCostVnd += w.costBasisVnd ?? 0;
    } else if (w.type === "usd") {
      usdHeld += Math.max(0, bal);
    }
  }

  for (const tx of transactions) {
    if (tx.type === "asset_trade") {
      const target = wallets.find((w) => w.id === tx.targetWalletId);
      if (target?.type === "street_gold") {
        streetGoldCostVnd += tx.vndAmount;
      }
    }
  }

  const streetGoldValVnd = streetGoldChi * rates.streetBuyChi;
  const streetGoldPnlVnd = streetGoldValVnd - streetGoldCostVnd;
  const usdValVnd = usdHeld * activeUsdRate;
  const goldUsdVnd = streetGoldValVnd + usdValVnd;
  const totalVnd = liquidVnd + savingsVnd + goldUsdVnd - creditDebtVnd;

  return {
    totalVnd,
    liquidVnd,
    savingsVnd,
    goldUsdVnd,
    creditDebtVnd,
    streetGoldChi,
    streetGoldValVnd,
    streetGoldCostVnd,
    streetGoldPnlVnd,
    usdHeld,
    usdValVnd,
  };
}

export interface MonthlyStats {
  spentMonth: number;
  savedMonth: number;
  incomeMonth: number;
  savingsRatePct: number;
  safeDailyPace: number;
  daysLeft: number;
  periodStartIso: string;
  periodEndIso: string;
}

export function computeMonthlyStats(
  transactions: Transaction[],
  monthPrefix: string, // YYYY-MM
  monthlyBudget: number,
  todayDayOfMonth: number,
  _daysInMonth = 31
): MonthlyStats {
  const { startIso, endIso } = getSpendingPeriodWindow(monthPrefix);
  let spentMonth = 0;
  let savedMonth = 0;
  let incomeMonth = 0;

  for (const tx of transactions) {
    if (tx.date < startIso || tx.date > endIso) continue;
    if (tx.type === "expense") spentMonth += tx.vndAmount;
    else if (isSpendingRefundTransaction(tx)) spentMonth -= tx.vndAmount;
    else if (tx.type === "savings_deposit" || tx.type === "asset_trade") {
      savedMonth += tx.vndAmount;
    } else if (tx.type === "income") {
      incomeMonth += tx.vndAmount;
    }
  }
  spentMonth = Math.max(0, spentMonth);

  const daysLeft = Math.max(1, 19 - todayDayOfMonth + 1);
  // No budget set should never fabricate a spending allowance.
  const safeDailyPace =
    monthlyBudget > 0
      ? Math.max(0, Math.round((monthlyBudget - spentMonth) / daysLeft))
      : 0;
  // Savings rate = share of this cycle's income not spent. Clamped to 0..100
  // so deposits funded from existing savings cannot produce absurd rates.
  const rawSavingsRate =
    incomeMonth > 0 ? Math.round(((incomeMonth - spentMonth) / incomeMonth) * 1000) / 10 : 0;
  const savingsRatePct = Math.max(0, Math.min(100, rawSavingsRate));

  return {
    spentMonth,
    savedMonth,
    incomeMonth,
    savingsRatePct,
    safeDailyPace,
    daysLeft,
    periodStartIso: startIso,
    periodEndIso: endIso,
  };
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  monthPrefix: string
): Array<{ category: ExpenseCategory; amount: number; pct: number }> {
  const map = new Map<ExpenseCategory, number>();

  for (const tx of transactions) {
    if (!isDateInSpendingPeriod(tx.date, monthPrefix)) continue;
    if (tx.type === "expense") {
      const cat = tx.category ?? "Other";
      map.set(cat, (map.get(cat) ?? 0) + tx.vndAmount);
    } else if (isSpendingRefundTransaction(tx)) {
      const cat = getEffectiveTransactionCategory(tx) ?? "Other";
      map.set(cat, (map.get(cat) ?? 0) - tx.vndAmount);
    }
  }

  const netEntries = Array.from(map.entries()).filter(([, amount]) => amount > 0);
  const total = netEntries.reduce((sum, [, amount]) => sum + amount, 0);

  const sorted = netEntries
    .map(([category, amount]) => ({
      category,
      amount,
      pct: total > 0 ? Math.round((amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  if (sorted.length <= 6) return sorted;

  const top5 = sorted.slice(0, 5);
  const restAmount = sorted.slice(5).reduce((sum, item) => sum + item.amount, 0);
  return [
    ...top5,
    {
      category: "Other",
      amount: restAmount,
      pct: total > 0 ? Math.round((restAmount / total) * 100) : 0,
    },
  ];
}

export function summarizeDay(input: {
  spentToday: number;
  savedToday: number;
  safePaceBefore: number;
  spentMonthAfter: number;
  monthlyBudget: number;
  daysLeftAfter: number;
  goldValVnd: number;
  lang: "en" | "vi";
}) {
  const diffPace = input.safePaceBefore - input.spentToday;
  const underPace = diffPace >= 0;
  const newPace =
    input.monthlyBudget > 0
      ? Math.max(
          0,
          Math.round((input.monthlyBudget - input.spentMonthAfter) / Math.max(1, input.daysLeftAfter))
        )
      : 0;
  const budgetPct =
    input.monthlyBudget > 0
      ? Math.round((input.spentMonthAfter / input.monthlyBudget) * 100)
      : 0;

  const verdictEn = underPace
    ? `Solid day — ${fmtVnd(diffPace, "en")} under your daily pace and ${fmtVnd(input.savedToday, "en")} saved.`
    : `Over daily pace by ${fmtVnd(Math.abs(diffPace), "en")} — run today's 100k+ tip to offset it.`;

  const verdictVi = underPace
    ? `Ngày chi tiêu tốt — thấp hơn hạn mức ${fmtVnd(diffPace, "vi")} và đã cất ${fmtVnd(input.savedToday, "vi")}.`
    : `Vượt hạn mức ngày ${fmtVnd(Math.abs(diffPace), "vi")} — hãy thử mẹo kiếm 100k+ để bù lại.`;

  return {
    underPace,
    diffPace,
    newPace,
    budgetPct,
    verdictEn,
    verdictVi,
  };
}

export function computeGoalPace(
  saved: number,
  target: number,
  targetDateIso: string,
  todayIso: string
): {
  remaining: number;
  daysLeft: number;
  perMonth: number;
  perWeek: number;
} {
  const remaining = Math.max(0, target - saved);
  const targetMs = Date.parse(`${targetDateIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const daysLeft =
    Number.isFinite(targetMs) && Number.isFinite(todayMs)
      ? Math.max(1, Math.ceil((targetMs - todayMs) / 86_400_000))
      : 30;

  const perMonth = remaining > 0 ? Math.ceil(remaining / Math.max(1, daysLeft / 30.4375)) : 0;
  const perWeek = remaining > 0 ? Math.ceil(remaining / Math.max(1, daysLeft / 7)) : 0;

  return {
    remaining,
    daysLeft,
    perMonth,
    perWeek,
  };
}
