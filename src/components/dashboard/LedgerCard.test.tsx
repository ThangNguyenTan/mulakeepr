import { render, screen } from "@testing-library/react";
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
      createdAt: 2,
    },
    {
      id: "tx-spend-1",
      type: "expense",
      amount: 65_000,
      vndAmount: 65_000,
      walletId: "cake",
      category: "Food & Dining",
      note: "Highlands Coffee",
      date: "2026-12-21",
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
});
