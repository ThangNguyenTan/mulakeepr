import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDefaultWallets } from "../../domain/seedData";
import { I18nProvider } from "../../i18n/I18nContext";
import { CommandPalette } from "./CommandPalette";

describe("CommandPalette", () => {
  it("parses quick entry shorthand and submits via Quick Log", async () => {
    const onQuickAdd = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <CommandPalette
          open
          wallets={createDefaultWallets()}
          theme="dark"
          hideBalance={false}
          onClose={onClose}
          onQuickAdd={onQuickAdd}
          onOpenNewEntry={vi.fn()}
          onOpenSumUp={vi.fn()}
          onOpenScan={vi.fn()}
          onToggleHideBalance={vi.fn()}
          onToggleTheme={vi.fn()}
          onToggleLang={vi.fn()}
          onExportJson={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </I18nProvider>
    );

    const input = screen.getByPlaceholderText(/65k coffee acb/i);
    fireEvent.change(input, { target: { value: "65k coffee acb" } });

    const previewBtn = await screen.findByRole("button", { name: /Quick log: coffee/i });
    fireEvent.click(previewBtn);

    expect(onQuickAdd).toHaveBeenCalledWith({
      type: "expense",
      amountVnd: 65_000,
      walletId: "acb",
      targetWalletId: undefined,
      category: "Food & Dining",
      note: "coffee",
    });
  });

  it("filters and runs built-in actions", () => {
    const onOpenSumUp = vi.fn();
    const onClose = vi.fn();

    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <CommandPalette
          open
          wallets={createDefaultWallets()}
          theme="dark"
          hideBalance={false}
          onClose={onClose}
          onQuickAdd={vi.fn().mockResolvedValue(undefined)}
          onOpenNewEntry={vi.fn()}
          onOpenSumUp={onOpenSumUp}
          onOpenScan={vi.fn()}
          onToggleHideBalance={vi.fn()}
          onToggleTheme={vi.fn()}
          onToggleLang={vi.fn()}
          onExportJson={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </I18nProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Sum Up Today/i }));
    expect(onClose).toHaveBeenCalled();
    expect(onOpenSumUp).toHaveBeenCalled();
  });
});
