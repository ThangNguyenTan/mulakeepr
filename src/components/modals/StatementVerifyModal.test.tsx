import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nContext";
import { StatementVerifyModal } from "./StatementVerifyModal";

describe("StatementVerifyModal", () => {
  it("automatically syncs parsed statement spending and earning items to ledger", async () => {
    const onSyncStatementToLedger = vi.fn().mockResolvedValue({
      loggedCount: 2,
      spendCount: 1,
      refundCount: 1,
      wipedMailCount: 5,
      replacedStatementCount: 0,
    });

    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <StatementVerifyModal
          open
          records={[]}
          todayIso="2026-12-21"
          initialBank="Cake"
          initialMonth="2026-12"
          onClose={vi.fn()}
          onImportRecords={vi.fn().mockResolvedValue(0)}
          onSyncStatementToLedger={onSyncStatementToLedger}
          onMarkKind={vi.fn().mockResolvedValue(undefined)}
        />
      </I18nProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Paste text/i }));
    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, {
      target: {
        value: [
          "18/12/2026 Highlands Coffee -65,000 VND 47,630,000 VND",
          "19/12/2026 Cashback Credit 3,500,000 VND",
        ].join("\n"),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Import Statement/i }));

    await waitFor(() => {
      expect(onSyncStatementToLedger).toHaveBeenCalledTimes(1);
    });
    const [items, bank, , mode] = onSyncStatementToLedger.mock.calls[0];
    expect(bank).toBe("Cake");
    expect(mode).toBe("replace");
    expect(items).toHaveLength(2);
    expect(items[0].kind).toBe("spend");
    expect(items[1].kind).toBe("refund");
    expect(
      await screen.findByText(/Statement applied: 2 record\(s\) \(1 spend, 1 refund\) · Wiped 5 old mail record\(s\)/i)
    ).toBeInTheDocument();
    const refundMatches = screen.getAllByText("+3,500,000 ₫");
    expect(refundMatches.length).toBeGreaterThanOrEqual(1);
    expect(refundMatches.some((el) => el.classList.contains("up"))).toBe(true);
  });

  it("supports Append Missing mode and displays appended + skipped counts", async () => {
    const onSyncStatementToLedger = vi.fn().mockResolvedValue({
      loggedCount: 1,
      spendCount: 1,
      refundCount: 0,
      wipedMailCount: 0,
      replacedStatementCount: 0,
      skippedExistingCount: 1,
      mode: "append",
    });

    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <StatementVerifyModal
          open
          records={[]}
          todayIso="2026-12-22"
          initialBank="Cake"
          initialMonth="2026-12"
          onClose={vi.fn()}
          onSyncStatementToLedger={onSyncStatementToLedger}
        />
      </I18nProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Append Missing/i }));
    fireEvent.click(screen.getByRole("button", { name: /Paste text/i }));
    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, {
      target: {
        value: [
          "19/12/2026 21:34 SHOPEE VIỆT NAM -77.900 đ",
          "19/12/2026 07:56 BÁCH HOÁ XANH -215.000 đ",
        ].join("\n"),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Append Missing Rows/i }));

    await waitFor(() => {
      expect(onSyncStatementToLedger).toHaveBeenCalledTimes(1);
    });
    const [items, bank, , mode] = onSyncStatementToLedger.mock.calls[0];
    expect(bank).toBe("Cake");
    expect(mode).toBe("append");
    expect(items).toHaveLength(2);
    expect(
      await screen.findByText(/Missing rows appended: 1 missing record\(s\) \(1 spend, 0 refund\) · Skipped 1 existing/i)
    ).toBeInTheDocument();
  });
});
