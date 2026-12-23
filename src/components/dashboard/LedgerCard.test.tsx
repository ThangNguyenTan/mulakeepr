import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Transaction, Wallet } from "../../domain/types";
import { I18nProvider } from "../../i18n/I18nContext";
import { LedgerCard } from "./LedgerCard";

describe("LedgerCard", () => {
  const wallets: Wallet[] = [
    {
      id: "cake",
      name: "Cake Credit",
      type: "credit_card",
      currency: "VND",
      initialBalance: 0,
    },
    {
      id: "acb",
      name: "ACB Checking",
      type: "bank",
      currency: "VND",
      initialBalance: 0,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: "tx-refund-1",
      type: "transfer",
      amount: 150_000,
      vndAmount: 150_000,
      walletId: "card_refund",
      targetWalletId: "cake",
      note: "[Refund] Shopee VN",
      date: "2026-12-21",
      createdAt: 3,
    },
    {
      id: "tx-spend-1",
      type: "expense",
      amount: 65_000,
      vndAmount: 65_000,
      walletId: "cake",
      category: "Food & Dining",
      note: "Highlands Coffee",
      date: "2026-12-20",
      createdAt: 2,
    },
    {
      id: "tx-income-1",
      type: "income",
      amount: 5_000_000,
      vndAmount: 5_000_000,
      walletId: "acb",
      note: "Salary Deposit",
      date: "2026-12-19",
      createdAt: 1,
    },
  ];

  it("renders card refunds with a leading + sign, green up class, and card wallet name", () => {
    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <LedgerCard
          transactions={transactions}
          wallets={wallets}
          searchInputRef={createRef<HTMLInputElement>()}
          onDeleteTransaction={vi.fn()}
          onEditTransaction={vi.fn()}
        />
      </I18nProvider>
    );

    const refundAmount = screen.getByText("+150,000 ₫");
    expect(refundAmount).toHaveClass("asset-amount", "up");
    expect(screen.getAllByText(/Cake Credit/i)).toHaveLength(2);

    const spendAmount = screen.getByText("-65,000 ₫");
    expect(spendAmount).toHaveClass("asset-amount", "down");
  });

  it("opens All Transactions modal on Show all with sorting, filtering, and Escape close", () => {
    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <LedgerCard
          transactions={transactions}
          wallets={wallets}
          searchInputRef={createRef<HTMLInputElement>()}
          onDeleteTransaction={vi.fn()}
          onEditTransaction={vi.fn()}
        />
      </I18nProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /^Show all$/i }));
    const dialog = screen.getByRole("dialog", { name: /All Transactions/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog.parentElement).toBe(document.body);

    const table = within(dialog).getByRole("table");
    const getBodyRows = () => within(table).getAllByRole("row").slice(1);
    expect(getBodyRows()).toHaveLength(3);

    // Sort by Amount descending (+5,000,000 first), then toggle ascending (-65,000 first)
    const amountSortBtn = within(dialog).getByRole("button", { name: /Amount/i });
    fireEvent.click(amountSortBtn);
    expect(within(getBodyRows()[0]).getByText("Salary Deposit")).toBeInTheDocument();

    fireEvent.click(amountSortBtn);
    expect(within(getBodyRows()[0]).getByText("Highlands Coffee")).toBeInTheDocument();

    // Filter by Refunds pill
    fireEvent.click(within(dialog).getByRole("button", { name: /^Refunds$/i }));
    expect(getBodyRows()).toHaveLength(1);
    expect(within(getBodyRows()[0]).getByText("[Refund] Shopee VN")).toBeInTheDocument();

    // Clear filters restores all 3 rows
    fireEvent.click(within(dialog).getByRole("button", { name: /Clear filters/i }));
    expect(getBodyRows()).toHaveLength(3);

    // Search narrows rows
    const modalSearch = within(dialog).getByRole("searchbox");
    fireEvent.change(modalSearch, { target: { value: "Highlands" } });
    expect(getBodyRows()).toHaveLength(1);
    expect(within(getBodyRows()[0]).getByText("Highlands Coffee")).toBeInTheDocument();

    // Pressing Escape closes the modal
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /All Transactions/i })).not.toBeInTheDocument();
  });

  it("scopes ledger rows to the active settlement cycle and allows switching to All time", () => {
    const onLogEntry = vi.fn();
    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <LedgerCard
          transactions={transactions}
          wallets={wallets}
          searchInputRef={createRef<HTMLInputElement>()}
          cycleMonth="2027-02"
          onLogEntry={onLogEntry}
          onDeleteTransaction={vi.fn()}
          onEditTransaction={vi.fn()}
        />
      </I18nProvider>
    );

    expect(screen.getByText(/No entries in this settlement cycle yet/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /\+ Log Entry/i }));
    expect(onLogEntry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /^Cycle$/i }));
    fireEvent.click(screen.getAllByRole("button", { name: /^All time$/i })[0]);
    expect(screen.getByText("Highlands Coffee")).toBeInTheDocument();
  });
});
