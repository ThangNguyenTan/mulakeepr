import { describe, expect, it } from "vitest";
import {
  computeCategoryBreakdown,
  computeGoalPace,
  computeMonthlyCashflowSeries,
  computeMonthlyStats,
  computeNetWorth,
  computeNetWorthSeries,
  computeWalletBalance,
  getDefaultEntryDateForCycle,
  getDefaultSpendingPeriodMonth,
  getSpendingPeriodWindow,
  summarizeDay,
} from "./finance";
import type { Transaction, Wallet } from "./types";

const sampleWallets: Wallet[] = [
  { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: 40_000_000 },
  { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: 2_000_000 },
  { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: 500_000 },
  { id: "savings", name: "Savings Vault", type: "savings", currency: "VND", initialBalance: 50_000_000 },
  {
    id: "gold",
    name: "Street Gold",
    type: "street_gold",
    currency: "CHI",
    initialBalance: 4.0,
    costBasisVnd: 50_000_000,
  },
  { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: 200 },
];

const sampleTxns: Transaction[] = [
  {
    id: "t1",
    type: "expense",
    amount: 200_000,
    vndAmount: 200_000,
    walletId: "acb",
    category: "Food & Dining",
    note: "Lunch",
    date: "2026-12-10",
    createdAt: 1,
  },
  {
    id: "t2",
    type: "expense",
    amount: 300_000,
    vndAmount: 300_000,
    walletId: "cake",
    category: "Shopping",
    note: "Card purchase",
    date: "2026-12-11",
    createdAt: 2,
  },
  {
    id: "t3",
    type: "transfer",
    amount: 500_000,
    vndAmount: 500_000,
    walletId: "acb",
    targetWalletId: "cake",
    note: "Pay Cake card",
    date: "2026-12-12",
    createdAt: 3,
  },
  {
    id: "t4",
    type: "savings_deposit",
    amount: 5_000_000,
    vndAmount: 5_000_000,
    walletId: "acb",
    targetWalletId: "savings",
    note: "Monthly save",
    date: "2026-12-12",
    createdAt: 4,
  },
  {
    id: "t5",
    type: "asset_trade",
    amount: 0.5,
    vndAmount: 6_875_000,
    walletId: "acb",
    targetWalletId: "gold",
    note: "Buy 0.5 chi Street Gold",
    date: "2026-12-13",
    createdAt: 5,
  },
];

describe("finance domain engine", () => {
  it("computes deterministic wallet balances including credit card debt and payoffs", () => {
    expect(computeWalletBalance(sampleWallets[0], sampleTxns)).toBe(27_425_000);
    // Cake started at 500k debt + 300k spend - 500k payoff = 300k debt
    expect(computeWalletBalance(sampleWallets[2], sampleTxns)).toBe(300_000);
    expect(computeWalletBalance(sampleWallets[3], sampleTxns)).toBe(55_000_000);
    expect(computeWalletBalance(sampleWallets[4], sampleTxns)).toBe(4.5);
  });

  it("values Street Gold at shop Buy price and computes unrealized P&L", () => {
    const nw = computeNetWorth(
      sampleWallets,
      sampleTxns,
      { streetBuyChi: 13_380_000, usdMarket: 26_000, usdStreet: 26_400 },
      "MARKET"
    );

    expect(nw.streetGoldChi).toBe(4.5);
    expect(nw.streetGoldValVnd).toBe(60_210_000);
    expect(nw.streetGoldCostVnd).toBe(56_875_000);
    expect(nw.streetGoldPnlVnd).toBe(3_335_000);
    expect(nw.creditDebtVnd).toBe(300_000);
    expect(nw.usdValVnd).toBe(5_200_000);
    // total = liquid (27.425M + 2M) + savings (55M) + gold (60.21M) + usd (5.2M) - debt (0.3M)
    expect(nw.totalVnd).toBe(149_535_000);
  });

  it("computes monthly spend excluding transfers and savings deposits", () => {
    const stats = computeMonthlyStats(sampleTxns, "2026-12", 15_000_000, 13, 31);
    expect(stats.spentMonth).toBe(500_000);
    expect(stats.savedMonth).toBe(11_875_000);
    expect(stats.daysLeft).toBe(7);
    expect(stats.safeDailyPace).toBe(2_071_429);
    expect(stats.periodStartIso).toBe("2026-11-20");
    expect(stats.periodEndIso).toBe("2026-12-19");
  });

  it("never fabricates a safe daily pace when no monthly budget is set", () => {
    const stats = computeMonthlyStats([], "2026-12", 0, 13, 31);
    expect(stats.safeDailyPace).toBe(0);
  });

  it("computes a bounded savings rate from income instead of deposits", () => {
    const base = {
      type: "income" as const,
      walletId: "acb",
      note: "",
      date: "2026-12-05",
      createdAt: 1,
    };
    const txns: Transaction[] = [
      { ...base, id: "inc", amount: 10_000_000, vndAmount: 10_000_000 },
      { ...base, id: "spend", type: "expense", amount: 4_000_000, vndAmount: 4_000_000 },
      {
        ...base,
        id: "big-deposit",
        type: "savings_deposit",
        amount: 80_000_000,
        vndAmount: 80_000_000,
      },
    ];
    expect(computeMonthlyStats(txns, "2026-12", 15_000_000, 13, 31).savingsRatePct).toBe(60);

    const overspent = computeMonthlyStats(
      [
        ...txns,
        { ...base, id: "spend2", type: "expense", amount: 20_000_000, vndAmount: 20_000_000 },
      ],
      "2026-12",
      15_000_000,
      13,
      31
    );
    expect(overspent.savingsRatePct).toBe(0);
  });

  it("caps category breakdown to 5 + Other", () => {
    const breakdown = computeCategoryBreakdown(sampleTxns, "2026-12");
    expect(breakdown.length).toBeLessThanOrEqual(6);
    expect(breakdown[0].category).toBe("Shopping");
  });

  it("produces bilingual Sum Up Today verdict", () => {
    const res = summarizeDay({
      spentToday: 150_000,
      savedToday: 200_000,
      safePaceBefore: 300_000,
      spentMonthAfter: 9_000_000,
      monthlyBudget: 15_000_000,
      daysLeftAfter: 18,
      goldValVnd: 60_000_000,
      lang: "en",
    });
    expect(res.underPace).toBe(true);
    expect(res.verdictEn).toContain("Solid day");
    expect(res.verdictVi).toContain("Ngày chi tiêu tốt");

    const noBudget = summarizeDay({
      spentToday: 0,
      savedToday: 0,
      safePaceBefore: 0,
      spentMonthAfter: 0,
      monthlyBudget: 0,
      daysLeftAfter: 18,
      goldValVnd: 0,
      lang: "en",
    });
    expect(noBudget.newPace).toBe(0);
    expect(noBudget.budgetPct).toBe(0);
  });

  it("computes laid-back monthly and weekly pace for dated savings goals", () => {
    const pace = computeGoalPace(0, 10_000_000, "2027-05-14", "2026-12-14");
    expect(pace.remaining).toBe(10_000_000);
    expect(pace.daysLeft).toBe(151);
    expect(pace.perMonth).toBeGreaterThan(1_900_000);
    expect(pace.perMonth).toBeLessThan(2_100_000);
    expect(pace.perWeek).toBeGreaterThan(450_000);
    expect(pace.perWeek).toBeLessThan(500_000);
  });

  it("offsets spending and category breakdown with merchant refunds while ignoring card bill repayments", () => {
    const txns: Transaction[] = [
      {
        id: "e1",
        type: "expense",
        amount: 2_000_000,
        vndAmount: 2_000_000,
        walletId: "cake",
        category: "Shopping",
        note: "SHOPEE VIỆT NAM",
        date: "2026-12-18",
        createdAt: 1,
      },
      {
        id: "r1",
        type: "transfer",
        amount: 1_500_000,
        vndAmount: 1_500_000,
        walletId: "card_refund",
        targetWalletId: "cake",
        note: "[Refund] SHOPEE VIỆT NAM",
        date: "2026-12-18",
        createdAt: 2,
      },
      {
        id: "e2",
        type: "expense",
        amount: 500_000,
        vndAmount: 500_000,
        walletId: "cake",
        category: "Food & Dining",
        note: "BÁCH HOÁ XANH",
        date: "2026-12-19",
        createdAt: 3,
      },
      {
        id: "r2",
        type: "transfer",
        amount: 500_000,
        vndAmount: 500_000,
        walletId: "card_refund",
        targetWalletId: "cake",
        category: "Food & Dining",
        note: "[Cancelled] BÁCH HOÁ XANH",
        date: "2026-12-19",
        createdAt: 4,
      },
      {
        id: "bill-pay-refund-style",
        type: "transfer",
        amount: 3_000_000,
        vndAmount: 3_000_000,
        walletId: "card_refund",
        targetWalletId: "cake",
        note: "[Refund] Thanh toan du no the tin dung",
        date: "2026-12-19",
        createdAt: 5,
      },
      {
        id: "inc",
        type: "income",
        amount: 10_000_000,
        vndAmount: 10_000_000,
        walletId: "acb",
        note: "Salary",
        date: "2026-12-05",
        createdAt: 6,
      },
    ];

    const breakdown = computeCategoryBreakdown(txns, "2026-12");
    expect(breakdown).toEqual([
      { category: "Shopping", amount: 500_000, pct: 100 },
    ]);

    const stats = computeMonthlyStats(txns, "2026-12", 15_000_000, 19, 31);
    expect(stats.spentMonth).toBe(500_000);
    expect(stats.savingsRatePct).toBe(95);

    const overRefunded = computeMonthlyStats(
      [
        {
          id: "r-big",
          type: "transfer",
          amount: 1_000_000,
          vndAmount: 1_000_000,
          walletId: "card_refund",
          targetWalletId: "cake",
          note: "[Refund] SHOPEE VIỆT NAM",
          date: "2026-12-18",
          createdAt: 7,
        },
      ],
      "2026-12",
      15_000_000,
      19,
      31
    );
    expect(overRefunded.spentMonth).toBe(0);
  });

  it("uses 20th of previous month through 19th of current month for spending period boundaries", () => {
    expect(getSpendingPeriodWindow("2026-12")).toEqual({
      startIso: "2026-11-20",
      endIso: "2026-12-19",
    });
    expect(getSpendingPeriodWindow("2026-01")).toEqual({
      startIso: "2025-12-20",
      endIso: "2026-01-19",
    });

    const boundaryTxns: Transaction[] = [
      {
        id: "before",
        type: "expense",
        amount: 100_000,
        vndAmount: 100_000,
        walletId: "cake",
        category: "Shopping",
        note: "Too early",
        date: "2026-11-19",
        createdAt: 1,
      },
      {
        id: "start",
        type: "expense",
        amount: 200_000,
        vndAmount: 200_000,
        walletId: "cake",
        category: "Shopping",
        note: "Cycle start",
        date: "2026-11-20",
        createdAt: 2,
      },
      {
        id: "end",
        type: "expense",
        amount: 300_000,
        vndAmount: 300_000,
        walletId: "cake",
        category: "Food & Dining",
        note: "Cycle end",
        date: "2026-12-19",
        createdAt: 3,
      },
      {
        id: "after",
        type: "expense",
        amount: 400_000,
        vndAmount: 400_000,
        walletId: "cake",
        category: "Transport",
        note: "Next cycle",
        date: "2026-12-20",
        createdAt: 4,
      },
    ];

    const stats = computeMonthlyStats(boundaryTxns, "2026-12", 10_000_000, 19, 31);
    expect(stats.spentMonth).toBe(500_000);
    expect(computeCategoryBreakdown(boundaryTxns, "2026-12")).toEqual([
      { category: "Food & Dining", amount: 300_000, pct: 60 },
      { category: "Shopping", amount: 200_000, pct: 40 },
    ]);
  });

  it("derives honest net worth and cashflow series without fabricated history", () => {
    const emptyNw = computeNetWorthSeries([], 100_000_000, "6M", "2026-12-15");
    expect(emptyNw).toHaveLength(6);
    expect(emptyNw.every((p) => p.val === 100_000_000 && !p.hasActivity)).toBe(true);

    const txns: Transaction[] = [
      {
        id: "inc-dec",
        type: "income",
        amount: 20_000_000,
        vndAmount: 20_000_000,
        walletId: "acb",
        note: "Salary",
        date: "2026-12-05",
        createdAt: 1,
      },
      {
        id: "exp-dec",
        type: "expense",
        amount: 5_000_000,
        vndAmount: 5_000_000,
        walletId: "acb",
        category: "Food & Dining",
        note: "Groceries",
        date: "2026-12-10",
        createdAt: 2,
      },
    ];
    const derivedNw = computeNetWorthSeries(txns, 100_000_000, "6M", "2026-12-15");
    expect(derivedNw[5].val).toBe(100_000_000);
    // Before Dec transactions (+20M - 5M = +15M), net worth at end of Nov was 85M
    expect(derivedNw[4].val).toBe(85_000_000);
    expect(derivedNw[5].hasActivity).toBe(true);

    const cfEmpty = computeMonthlyCashflowSeries([], "2026-12-15");
    expect(cfEmpty).toHaveLength(6);
    expect(cfEmpty.every((m) => m.income === 0 && m.spent === 0 && m.saved === 0)).toBe(true);

    const cfDerived = computeMonthlyCashflowSeries(txns, "2026-12-15");
    expect(cfDerived[5]).toMatchObject({
      monthPrefix: "2026-12",
      monthEn: "Dec",
      monthVi: "T12",
      income: 20_000_000,
      spent: 5_000_000,
      saved: 0,
    });
    expect(cfDerived[4].income).toBe(0);
  });

  it("supports traveling between settlement (quyet toan) cycles", () => {
    expect(getDefaultSpendingPeriodMonth("2026-12-19")).toBe("2026-12");
    expect(getDefaultSpendingPeriodMonth("2026-12-20")).toBe("2027-01");
    expect(getDefaultSpendingPeriodMonth("2026-12-23")).toBe("2027-01");

    expect(getDefaultEntryDateForCycle("2027-01", "2026-12-23")).toBe("2026-12-23");
    expect(getDefaultEntryDateForCycle("2027-02", "2026-12-23")).toBe("2027-01-20");
    expect(getDefaultEntryDateForCycle("2026-12", "2026-12-23")).toBe("2026-11-20");

    // Active cycle (2026-12-20 -> 2027-01-19) from 2026-12-23 has 28 days left
    const active = computeMonthlyStats([], "2027-01", 28_000_000, 23, 31, "2026-12-23");
    expect(active.daysLeft).toBe(28);
    expect(active.safeDailyPace).toBe(1_000_000);

    // Closed past cycle (2026-11-20 -> 2026-12-19) from 2026-12-23 has 0 days left
    const closed = computeMonthlyStats([], "2026-12", 15_000_000, 23, 31, "2026-12-23");
    expect(closed.daysLeft).toBe(0);
    expect(closed.safeDailyPace).toBe(0);

    // Upcoming new cycle (2027-01-20 -> 2027-02-19) has all 31 days left
    const upcoming = computeMonthlyStats([], "2027-02", 31_000_000, 23, 31, "2026-12-23");
    expect(upcoming.daysLeft).toBe(31);
    expect(upcoming.safeDailyPace).toBe(1_000_000);

    const anchored = computeMonthlyCashflowSeries([], "2026-12-23", undefined, "2027-02");
    expect(anchored).toHaveLength(6);
    expect(anchored[5].monthPrefix).toBe("2027-02");
    expect(anchored[0].monthPrefix).toBe("2026-09");
  });
});
