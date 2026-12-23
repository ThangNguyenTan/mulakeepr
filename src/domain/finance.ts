import { guessExpenseCategory } from "./bankEmailParser";
import { shiftStatementMonth } from "./statementCycle";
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

export function getDefaultSpendingPeriodMonth(todayIso: string): string {
  const m = todayIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return todayIso.slice(0, 7);
  const monthStr = `${m[1]}-${m[2]}`;
  const day = Number(m[3]);
  return day >= 20 ? shiftStatementMonth(monthStr, 1) : monthStr;
}

export function getDefaultEntryDateForCycle(cycleMonth: string, todayIso: string): string {
  const { startIso, endIso } = getSpendingPeriodWindow(cycleMonth);
  if (todayIso >= startIso && todayIso <= endIso) return todayIso;
  return startIso;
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
  _daysInMonth = 31,
  todayIso?: string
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

  let daysLeft: number;
  if (todayIso) {
    const startMs = Date.parse(`${startIso}T00:00:00Z`);
    const endMs = Date.parse(`${endIso}T00:00:00Z`);
    const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
    const totalCycleDays =
      Number.isFinite(startMs) && Number.isFinite(endMs)
        ? Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1)
        : 30;
    if (todayIso < startIso) {
      daysLeft = totalCycleDays;
    } else if (todayIso > endIso) {
      daysLeft = 0;
    } else {
      daysLeft = Math.max(1, Math.round((endMs - todayMs) / 86_400_000) + 1);
    }
  } else {
    daysLeft = Math.max(1, 19 - todayDayOfMonth + 1);
  }
  // No budget set or closed past cycle should never fabricate a spending allowance.
  const safeDailyPace =
    monthlyBudget > 0 && daysLeft > 0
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
    ? `Solid day: ${fmtVnd(diffPace, "en")} under your daily pace and ${fmtVnd(input.savedToday, "en")} saved.`
    : `Over daily pace by ${fmtVnd(Math.abs(diffPace), "en")}: run today's 100k+ tip to offset it.`;

  const verdictVi = underPace
    ? `Ngày chi tiêu tốt: thấp hơn hạn mức ${fmtVnd(diffPace, "vi")} và đã cất ${fmtVnd(input.savedToday, "vi")}.`
    : `Vượt hạn mức ngày ${fmtVnd(Math.abs(diffPace), "vi")}: hãy thử mẹo kiếm 100k+ để bù lại.`;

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

export type NetWorthTimeframe = "1D" | "7D" | "30D" | "3M" | "6M" | "YTD" | "1Y" | "ALL";

const SHORT_MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseIsoUtc(dateIso: string): Date {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function toIsoUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function shiftMonthsPrefix(year: number, month1Based: number, delta: number): string {
  const d = new Date(Date.UTC(year, month1Based - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function netWorthDeltaForTx(tx: Transaction): number {
  if (tx.type === "income" || isSpendingRefundTransaction(tx)) return tx.vndAmount;
  if (tx.type === "expense") return -tx.vndAmount;
  return 0;
}

export function computeNetWorthSeries(
  transactions: Transaction[],
  currentNetWorthVnd: number,
  timeframe: NetWorthTimeframe,
  todayIso: string
): Array<{ label: string; val: number; hasActivity: boolean }> {
  const today = parseIsoUtc(todayIso);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth() + 1;

  const points: Array<{ label: string; cutoffIso: string }> = [];

  if (timeframe === "1D") {
    const yesterday = new Date(today.getTime() - 86_400_000);
    points.push({ label: "Start", cutoffIso: toIsoUtc(yesterday) });
    points.push({ label: "Now", cutoffIso: toIsoUtc(today) });
  } else if (timeframe === "7D") {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86_400_000);
      const label = i === 0 ? "Today" : `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
      points.push({ label, cutoffIso: toIsoUtc(d) });
    }
  } else if (timeframe === "30D") {
    for (let i = 3; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 7 * 86_400_000);
      const label = i === 0 ? "Now" : `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
      points.push({ label, cutoffIso: toIsoUtc(d) });
    }
  } else if (timeframe === "3M") {
    for (let i = 2; i >= 0; i--) {
      const p = shiftMonthsPrefix(year, month, -i);
      const [yStr, mStr] = p.split("-");
      const lastDay = new Date(Date.UTC(Number(yStr), Number(mStr), 0));
      points.push({
        label: i === 0 ? "Now" : SHORT_MONTHS_EN[Number(mStr) - 1],
        cutoffIso: i === 0 ? toIsoUtc(today) : toIsoUtc(lastDay),
      });
    }
  } else if (timeframe === "6M") {
    for (let i = 5; i >= 0; i--) {
      const p = shiftMonthsPrefix(year, month, -i);
      const [yStr, mStr] = p.split("-");
      const lastDay = new Date(Date.UTC(Number(yStr), Number(mStr), 0));
      points.push({
        label: SHORT_MONTHS_EN[Number(mStr) - 1],
        cutoffIso: i === 0 ? toIsoUtc(today) : toIsoUtc(lastDay),
      });
    }
  } else if (timeframe === "YTD") {
    for (let m = 1; m <= month; m++) {
      const lastDay = new Date(Date.UTC(year, m, 0));
      points.push({
        label: SHORT_MONTHS_EN[m - 1],
        cutoffIso: m === month ? toIsoUtc(today) : toIsoUtc(lastDay),
      });
    }
  } else if (timeframe === "1Y") {
    for (let q = 3; q >= 0; q--) {
      const p = shiftMonthsPrefix(year, month, -q * 3);
      const [yStr, mStr] = p.split("-");
      const lastDay = new Date(Date.UTC(Number(yStr), Number(mStr), 0));
      const qNum = Math.ceil(Number(mStr) / 3);
      points.push({
        label: q === 0 ? "Now" : `Q${qNum} ${yStr.slice(2)}`,
        cutoffIso: q === 0 ? toIsoUtc(today) : toIsoUtc(lastDay),
      });
    }
  } else {
    let minYear = year;
    for (const tx of transactions) {
      const txYear = Number(tx.date.slice(0, 4));
      if (Number.isFinite(txYear) && txYear > 2000 && txYear < minYear) {
        minYear = txYear;
      }
    }
    if (minYear === year) {
      points.push({ label: `${year - 1}`, cutoffIso: `${year - 1}-12-31` });
      points.push({ label: `${year}`, cutoffIso: toIsoUtc(today) });
    } else {
      for (let y = minYear; y <= year; y++) {
        points.push({
          label: `${y}`,
          cutoffIso: y === year ? toIsoUtc(today) : `${y}-12-31`,
        });
      }
    }
  }

  const startCutoff = points[0]?.cutoffIso ?? toIsoUtc(today);
  const hasActivity = transactions.some((tx) => {
    const delta = netWorthDeltaForTx(tx);
    return delta !== 0 && tx.date >= startCutoff && tx.date <= toIsoUtc(today);
  });

  return points.map((pt) => {
    let afterDelta = 0;
    for (const tx of transactions) {
      if (tx.date > pt.cutoffIso) {
        afterDelta += netWorthDeltaForTx(tx);
      }
    }
    return {
      label: pt.label,
      val: Math.max(0, Math.round(currentNetWorthVnd - afterDelta)),
      hasActivity,
    };
  });
}

export function computeMonthlyCashflowSeries(
  transactions: Transaction[],
  todayIso: string,
  currentCycleOverride?: { income: number; spent: number; saved: number },
  anchorMonthPrefix?: string
): Array<{
  monthPrefix: string;
  monthEn: string;
  monthVi: string;
  income: number;
  spent: number;
  saved: number;
}> {
  const today = parseIsoUtc(todayIso);
  const anchorMatch = anchorMonthPrefix?.match(/^(\d{4})-(\d{2})$/);
  const year = anchorMatch ? Number(anchorMatch[1]) : today.getUTCFullYear();
  const month = anchorMatch ? Number(anchorMatch[2]) : today.getUTCMonth() + 1;
  const result = [];

  for (let i = 5; i >= 0; i--) {
    const monthPrefix = shiftMonthsPrefix(year, month, -i);
    const mNum = Number(monthPrefix.split("-")[1]);
    const stats = computeMonthlyStats(transactions, monthPrefix, 0, today.getUTCDate());
    const useOverride = i === 0 && currentCycleOverride;
    result.push({
      monthPrefix,
      monthEn: SHORT_MONTHS_EN[mNum - 1],
      monthVi: `T${mNum}`,
      income: useOverride ? currentCycleOverride.income : stats.incomeMonth,
      spent: useOverride ? currentCycleOverride.spent : stats.spentMonth,
      saved: useOverride ? currentCycleOverride.saved : stats.savedMonth,
    });
  }

  return result;
}
