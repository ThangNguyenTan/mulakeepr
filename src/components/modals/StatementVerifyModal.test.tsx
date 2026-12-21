import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nContext";
import { StatementVerifyModal } from "./StatementVerifyModal";

describe("StatementVerifyModal", () => {
  it("automatically syncs parsed statement spending and earning items to ledger", async () => {
    const onSyncStatementToLedger = vi.fn().mockResolvedValue({
      loggedCount: 2,
      spendCount: 1,
      incomeCount: 1,
      alreadyLoggedCount: 0,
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
          "19/12/2026 Cashback Credit +3,500,000 VND 51,130,000 VND",
        ].join("\n"),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Compare with Emails/i }));

    await waitFor(() => {
      expect(onSyncStatementToLedger).toHaveBeenCalledTimes(1);
    });
    const [items, bank] = onSyncStatementToLedger.mock.calls[0];
    expect(bank).toBe("Cake");
    expect(items).toHaveLength(2);
    expect(await screen.findByText(/Auto-logged to ledger: 1 expense\(s\), 1 earning\/credit\(s\)/i)).toBeInTheDocument();
  });
});
