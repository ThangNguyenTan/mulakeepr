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

  it("renders into document.body portal with sheet modal markup and closes on backdrop click", () => {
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

    const dialog = screen.getByRole("dialog", { name: /Command Palette/i });
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog).toHaveClass("sheet", "cmd-panel");
    expect(document.body.querySelector(".modal-backdrop")).toBeNull();

    const backdrop = document.body.querySelector(".sheet-backdrop") as HTMLElement;
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("supports ArrowDown + Enter action selection and Escape to close", () => {
    const onClose = vi.fn();
    const onOpenSumUp = vi.fn();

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

    const input = screen.getByPlaceholderText(/65k coffee acb/i);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.submit(input.closest("form") as HTMLFormElement);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenSumUp).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(input, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("restores document.body.style.overflow when closed or unmounted", () => {
    document.body.style.overflow = "auto";
    const { rerender, unmount } = render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <CommandPalette
          open
          wallets={createDefaultWallets()}
          theme="dark"
          hideBalance={false}
          onClose={vi.fn()}
          onQuickAdd={vi.fn().mockResolvedValue(undefined)}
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

    expect(document.body.style.overflow).toBe("hidden");

    rerender(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <CommandPalette
          open={false}
          wallets={createDefaultWallets()}
          theme="dark"
          hideBalance={false}
          onClose={vi.fn()}
          onQuickAdd={vi.fn().mockResolvedValue(undefined)}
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

    expect(document.body.style.overflow).toBe("auto");
    unmount();
    expect(document.body.style.overflow).toBe("auto");
  });
});
