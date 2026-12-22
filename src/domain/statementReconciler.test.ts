import { describe, expect, it } from "vitest";
import { computeCardCycleSummary } from "./statementCycle";
import {
  buildStatementAppendSync,
  buildStatementLedgerSync,
  parseBankStatementCsv,
  parseBankStatementText,
  reconcileStatement,
  statementItemToCardRecord,
} from "./statementReconciler";
import type { CardEmailRecord, Transaction } from "./types";

describe("statementReconciler & compensation math", () => {
  it("computes net spending after refunds and cancelled alerts", () => {
    const summary = computeCardCycleSummary([
      { amount: 1_000_000, kind: "spend" },
      { amount: 500_000, kind: "spend" },
      { amount: 150_000, kind: "refund" },
      { amount: 500_000, kind: "cancelled" },
    ]);
    expect(summary.grossSpend).toBe(1_500_000);
    expect(summary.compensated).toBe(650_000);
    expect(summary.netSpend).toBe(850_000);
    expect(summary.refundCount).toBe(1);
    expect(summary.cancelledCount).toBe(1);
  });

  it("parses CSV statements with debit/credit columns and skips summary rows", () => {
    const csv = [
      "Date,Description,Debit,Credit",
      "2026-12-10,Shopee VN,450000,",
      "2026-12-12,Hoan tien Shopee,,150000",
      "2026-12-14,Closing Balance,300000,",
    ].join("\n");

    const items = parseBankStatementCsv(csv, "Cake");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ dateIso: "2026-12-10", amount: 450_000, kind: "spend" });
    expect(items[1]).toMatchObject({ dateIso: "2026-12-12", amount: 150_000, kind: "refund" });
  });

  it("parses extracted PDF statement text and detects CR / refund lines", () => {
    const text = [
      "SAO KE THE TIN DUNG VPBANK Z",
      "01/12/2026 GRAB* RIDE -65,000 VND",
      "05/12/2026 HIGHLANDS COFFEE -115,000 VND",
      "07/12/2026 HOAN TIEN GRAB +65,000 VND",
      "Tong du no cuoi ky: 115,000 VND",
    ].join("\n");

    const items = parseBankStatementText(text, "VPBank");
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ dateIso: "2026-12-01", amount: 65_000, kind: "spend" });
    expect(items[1]).toMatchObject({ dateIso: "2026-12-05", amount: 115_000, kind: "spend" });
    expect(items[2]).toMatchObject({ dateIso: "2026-12-07", amount: 65_000, kind: "refund" });
  });

  it("reconciles statement items against email records within +-3 days and surfaces missing/extra rows", () => {
    const statementItems = parseBankStatementText(
      [
        "13/12/2026 SHOPEE VN -1,777,930",
        "15/12/2026 CIRCLE K VN -45,000",
        "16/12/2026 HOAN TIEN SHOPEE +200,000",
      ].join("\n"),
      "Cake"
    );

    const emailRecords: CardEmailRecord[] = [
      {
        id: "e1",
        bank: "Cake",
        cardLabel: "Cake · ••8811",
        dateTime: "12/12/2026 23:58",
        dateIso: "2026-12-12",
        merchant: "Shopee VN",
        category: "Shopping",
        channel: "ECOM",
        amount: 1_777_930,
        kind: "spend",
        logged: true,
      },
      {
        id: "e2",
        bank: "Cake",
        cardLabel: "Cake · ••8811",
        dateTime: "10/12/2026 09:00",
        dateIso: "2026-12-10",
        merchant: "Cancelled Order",
        category: "Shopping",
        channel: "ECOM",
        amount: 300_000,
        kind: "spend",
        logged: false,
      },
    ];

    const report = reconcileStatement(statementItems, emailRecords, "Cake", "2026-12");
    expect(report.matched).toHaveLength(1);
    expect(report.matched[0].daysApart).toBe(1);
    expect(report.missingFromEmails).toHaveLength(2);
    expect(report.extraInEmails).toHaveLength(1);
    expect(report.extraInEmails[0].id).toBe("e2");
    expect(report.statementSummary.netSpend).toBe(1_622_930);
    expect(report.emailSummary.netSpend).toBe(2_077_930);
    expect(report.diffVnd).toBe(-455_000);

    const imported = statementItemToCardRecord(report.missingFromEmails[1]);
    expect(imported.kind).toBe("refund");
    expect(imported.amount).toBe(200_000);
  });

  it("parses VPBank text statements with signed amounts + running balances into spending and refund transactions", () => {
    const raw = [
      "18/12/2026 Highlands Coffee -65,000 VND 47,630,000 VND",
      "19/12/2026 Cashback Credit +3,500,000 VND 51,130,000 VND",
    ].join("\n");

    const items = parseBankStatementText(raw, "VPBank");
    expect(items).toHaveLength(2);
    expect(items[0].amount).toBe(65_000);
    expect(items[0].kind).toBe("spend");
    expect(items[1].amount).toBe(3_500_000);
    expect(items[1].kind).toBe("refund");

    const sync = buildStatementLedgerSync(items, "VPBank", [], [], "2026-12", 1000);
    expect(sync.spendCount).toBe(1);
    expect(sync.refundCount).toBe(1);
    expect(sync.wipedMailCount).toBe(0);
    expect(sync.cardRecordsToSave).toHaveLength(2);
    expect(sync.cardRecordsToSave.every((r) => r.logged)).toBe(true);
    expect(sync.transactionsToAdd).toHaveLength(2);
    expect(sync.transactionsToAdd[0]).toMatchObject({
      type: "expense",
      walletId: "vpbank",
      vndAmount: 65_000,
    });
    expect(sync.transactionsToAdd[1]).toMatchObject({
      type: "transfer",
      walletId: "card_refund",
      targetWalletId: "vpbank",
      vndAmount: 3_500_000,
    });
  });

  it("wipes all old mail-sync records & linked transactions for the uploaded bank while preserving other bank, other months, and manual transactions", () => {
    const items = parseBankStatementText(
      [
        "13/12/2026 Shopee VN -1,777,930",
        "14/12/2026 Grab* Ride -45,000",
        "15/12/2026 Shopee Cashback 52,000",
      ].join("\n"),
      "Cake"
    );

    const existingRecords: CardEmailRecord[] = [
      {
        id: "mail-cake-1",
        bank: "Cake",
        cardLabel: "Cake · ••8811",
        dateTime: "13/12/2026 07:33",
        dateIso: "2026-12-13",
        merchant: "Shopee VN",
        category: "Shopping",
        channel: "ECOM",
        amount: 1_777_930,
        kind: "spend",
        messageId: "msg-1",
        logged: true,
      },
      {
        id: "mail-cake-2",
        bank: "Cake",
        cardLabel: "Cake · ••8811",
        dateTime: "10/11/2026 09:00",
        dateIso: "2026-11-10",
        merchant: "Old Cake Mail Other Month",
        category: "Other",
        channel: "POS",
        amount: 99_000,
        kind: "spend",
        messageId: "msg-2",
        logged: false,
      },
      {
        id: "stmt-cake-2026-12-01-spend-100000-OldStmt",
        bank: "Cake",
        cardLabel: "Cake (Stmt · 20)",
        dateTime: "01/12/2026 12:00",
        dateIso: "2026-12-01",
        merchant: "Old Same-Month Stmt",
        category: "Other",
        channel: "Credit",
        amount: 100_000,
        kind: "spend",
        logged: true,
      },
      {
        id: "stmt-cake-2026-11-05-spend-250000-NovStmt",
        bank: "Cake",
        cardLabel: "Cake (Stmt · 20)",
        dateTime: "05/11/2026 12:00",
        dateIso: "2026-11-05",
        merchant: "Preserved Nov Stmt",
        category: "Other",
        channel: "Credit",
        amount: 250_000,
        kind: "spend",
        logged: true,
      },
      {
        id: "mail-vpb-1",
        bank: "VPBank",
        cardLabel: "VPBank Credit",
        dateTime: "14/12/2026 12:00",
        dateIso: "2026-12-14",
        merchant: "VPBank Mail Untouched",
        category: "Food & Dining",
        channel: "Credit",
        amount: 120_000,
        kind: "spend",
        messageId: "msg-vpb",
        logged: true,
      },
    ];

    const existingTransactions: Transaction[] = [
      {
        id: "tx-card-mail-cake-1",
        type: "expense",
        amount: 1_777_930,
        vndAmount: 1_777_930,
        walletId: "cake",
        category: "Shopping",
        note: "Shopee VN",
        date: "2026-12-13",
        createdAt: 100,
      },
      {
        id: "tx-card-orphan-cake",
        type: "expense",
        amount: 33_000,
        vndAmount: 33_000,
        walletId: "cake",
        category: "Other",
        note: "Orphaned Mail Tx",
        date: "2026-12-11",
        createdAt: 101,
      },
      {
        id: "tx-card-stmt-cake-2026-12-01-spend-100000-OldStmt",
        type: "expense",
        amount: 100_000,
        vndAmount: 100_000,
        walletId: "cake",
        category: "Other",
        note: "Old Same-Month Stmt",
        date: "2026-12-01",
        createdAt: 102,
      },
      {
        id: "tx-card-stmt-cake-2026-11-05-spend-250000-NovStmt",
        type: "expense",
        amount: 250_000,
        vndAmount: 250_000,
        walletId: "cake",
        category: "Other",
        note: "Preserved Nov Stmt",
        date: "2026-11-05",
        createdAt: 103,
      },
      {
        id: "tx-card-mail-vpb-1",
        type: "expense",
        amount: 120_000,
        vndAmount: 120_000,
        walletId: "vpbank",
        category: "Food & Dining",
        note: "VPBank Mail Untouched",
        date: "2026-12-14",
        createdAt: 104,
      },
      {
        id: "tx-manual-cake",
        type: "expense",
        amount: 50_000,
        vndAmount: 50_000,
        walletId: "cake",
        category: "Food & Dining",
        note: "Manual Cash Coffee",
        date: "2026-12-14",
        createdAt: 105,
      },
    ];

    const sync = buildStatementLedgerSync(
      items,
      "Cake",
      existingRecords,
      existingTransactions,
      "2026-12",
      2000
    );

    expect(sync.wipedMailCount).toBe(2);
    expect(sync.replacedStatementCount).toBe(1);
    expect(sync.deleteCardRecordIds).toEqual([
      "mail-cake-1",
      "mail-cake-2",
      "stmt-cake-2026-12-01-spend-100000-OldStmt",
    ]);
    expect(sync.deleteTransactionIds.sort()).toEqual([
      "tx-card-mail-cake-1",
      "tx-card-orphan-cake",
      "tx-card-stmt-cake-2026-12-01-spend-100000-OldStmt",
    ]);
    expect(sync.cardRecordsToSave).toHaveLength(3);
    expect(sync.transactionsToAdd).toHaveLength(3);
    expect(sync.spendCount).toBe(2);
    expect(sync.refundCount).toBe(1);
  });

  it("treats text statement records without a leading minus sign as refunds", () => {
    const items = parseBankStatementText(
      [
        "07/12/2026 SHOPEE VN 65,000 VND",
        "08/12/2026 GRAB* RIDE 45000",
      ].join("\n"),
      "VPBank"
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ dateIso: "2026-12-07", amount: 65_000, kind: "refund" });
    expect(items[1]).toMatchObject({ dateIso: "2026-12-08", amount: 45_000, kind: "refund" });
  });

  it("treats text statement records with ASCII, Unicode, or spaced minus signs as spend", () => {
    const items = parseBankStatementText(
      [
        "07/12/2026 SHOPEE VN -65,000 VND",
        "08/12/2026 GRAB* RIDE \u221245,000 VND",
        "09/12/2026 HIGHLANDS - 115,000 VND",
        "10/12/2026 Nap tien dien thoai -65000",
      ].join("\n"),
      "Cake"
    );

    expect(items).toHaveLength(4);
    expect(items[0]).toMatchObject({ dateIso: "2026-12-07", amount: 65_000, kind: "spend" });
    expect(items[1]).toMatchObject({ dateIso: "2026-12-08", amount: 45_000, kind: "spend" });
    expect(items[2]).toMatchObject({ dateIso: "2026-12-09", amount: 115_000, kind: "spend" });
    expect(items[3]).toMatchObject({ dateIso: "2026-12-10", amount: 65_000, kind: "spend" });
  });

  it("treats single-Amount-column CSV rows without a minus sign as refunds", () => {
    const csv = [
      "Date,Description,Amount",
      "2026-12-10,Shopee VN,-450000",
      "2026-12-12,Shopee Adjustment,150000",
    ].join("\n");

    const items = parseBankStatementCsv(csv, "Cake");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ dateIso: "2026-12-10", amount: 450_000, kind: "spend" });
    expect(items[1]).toMatchObject({ dateIso: "2026-12-12", amount: 150_000, kind: "refund" });
  });

  it("parses multi-line wrapped PDF rows, repeated headers, dot/2-digit dates, repayment lines, and 60+ records with unique IDs", () => {
    const wrappedAndEdge = [
      "Ngay giao dich | Dien giai | So tien",
      "13.12.2026 GRAB* RIDE",
      "HO CHI MINH VN",
      "-45,000 VND",
      "13.12.2026 GRAB* RIDE",
      "-45,000 VND",
      "14/12/26 Thanh toan du no the tin dung 5,000,000 VND",
      "Ngay giao dich | Dien giai | So tien",
      ...Array.from({ length: 60 }, (_, idx) => {
        const day = String((idx % 20) + 1).padStart(2, "0");
        return `${day}/12/2026 MERCHANT ${idx + 1} -${(idx + 1) * 10_000} VND`;
      }),
    ].join("\n");

    const items = parseBankStatementText(wrappedAndEdge, "Cake");
    expect(items).toHaveLength(63);
    expect(items[0]).toMatchObject({ dateIso: "2026-12-13", amount: 45_000, kind: "spend" });
    expect(items[1]).toMatchObject({ dateIso: "2026-12-13", amount: 45_000, kind: "spend" });
    expect(items[2]).toMatchObject({ dateIso: "2026-12-14", amount: 5_000_000, kind: "refund" });

    const sync = buildStatementLedgerSync(items, "Cake", [], [], "2026-12", 5000);
    expect(sync.cardRecordsToSave).toHaveLength(63);
    expect(new Set(sync.cardRecordsToSave.map((r) => r.id)).size).toBe(63);
    expect(new Set(sync.transactionsToAdd.map((t) => t.id)).size).toBe(63);
  });

  it("parses Vietnamese dot-formatted đ lines with timestamps and categorizes Bach Hoa Xanh as Food & Dining", () => {
    const raw = [
      "19/12/2026 21:34 SHOPEE VIỆT NAM -77.900 đ",
      "19/12/2026 07:56 BÁCH HOÁ XANH -215.000 đ",
      "19/12/2026 08:29 SHOPEE VIỆT NAM +1.664.262 đ",
    ].join("\n");

    const items = parseBankStatementText(raw, "Cake");
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      dateIso: "2026-12-19",
      description: "SHOPEE VIỆT NAM",
      amount: 77_900,
      kind: "spend",
    });
    expect(items[1]).toMatchObject({
      dateIso: "2026-12-19",
      description: "BÁCH HOÁ XANH",
      amount: 215_000,
      kind: "spend",
    });
    expect(items[2]).toMatchObject({
      dateIso: "2026-12-19",
      description: "SHOPEE VIỆT NAM",
      amount: 1_664_262,
      kind: "refund",
    });

    const rec = statementItemToCardRecord(items[1], true);
    expect(rec.category).toBe("Food & Dining");
  });

  it("appends only missing records via multiset dedup without deleting existing records", () => {
    const existing: CardEmailRecord[] = [
      {
        id: "stmt-cake-2026-12-19-spend-1610268-SHOPEE",
        bank: "Cake",
        cardLabel: "Cake (Stmt · 20)",
        dateTime: "19/12/2026 12:00",
        dateIso: "2026-12-19",
        merchant: "SHOPEE VIỆT NAM",
        category: "Shopping",
        channel: "Credit",
        amount: 1_610_268,
        kind: "spend",
        logged: true,
      },
      {
        id: "stmt-cake-2026-12-19-spend-77900-SHOPEE",
        bank: "Cake",
        cardLabel: "Cake (Stmt · 20)",
        dateTime: "19/12/2026 12:00",
        dateIso: "2026-12-19",
        merchant: "SHOPEE VIỆT NAM",
        category: "Shopping",
        channel: "Credit",
        amount: 77_900,
        kind: "spend",
        logged: true,
      },
    ];

    const items = parseBankStatementText(
      [
        "19/12/2026 21:34 SHOPEE VIỆT NAM -77.900 đ",
        "19/12/2026 11:24 SHOPEE VIỆT NAM -1.610.268 đ",
        "19/12/2026 11:23 SHOPEE VIỆT NAM -1.610.268 đ",
        "19/12/2026 11:23 SHOPEE VIỆT NAM +1.610.268 đ",
      ].join("\n"),
      "Cake"
    );

    const sync = buildStatementAppendSync(items, "Cake", existing, 9000);
    expect(sync.deleteCardRecordIds).toEqual([]);
    expect(sync.deleteTransactionIds).toEqual([]);
    expect(sync.wipedMailCount).toBe(0);
    expect(sync.skippedExistingCount).toBe(2);
    expect(sync.cardRecordsToSave).toHaveLength(2);
    expect(sync.spendCount).toBe(1);
    expect(sync.refundCount).toBe(1);
    expect(new Set([...existing.map((r) => r.id), ...sync.cardRecordsToSave.map((r) => r.id)]).size).toBe(4);
  });
});
