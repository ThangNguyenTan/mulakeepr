import { describe, expect, it } from "vitest";
import { computeCardCycleSummary } from "./statementCycle";
import {
  parseBankStatementCsv,
  parseBankStatementText,
  reconcileStatement,
  statementItemToCardRecord,
} from "./statementReconciler";
import type { CardEmailRecord } from "./types";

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
      "01/12/2026 GRAB* RIDE 65,000 VND",
      "05/12/2026 HIGHLANDS COFFEE 115,000 VND",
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
        "13/12/2026 SHOPEE VN 1,777,930",
        "15/12/2026 CIRCLE K VN 45,000",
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
});
