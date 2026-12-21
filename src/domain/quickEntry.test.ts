import { describe, expect, it } from "vitest";
import { createDefaultWallets } from "./seedData";
import { parseQuickEntry } from "./quickEntry";

describe("parseQuickEntry", () => {
  const wallets = createDefaultWallets();

  it("parses expense shorthand with k suffix and wallet alias", () => {
    expect(parseQuickEntry("65k coffee acb", wallets)).toEqual({
      type: "expense",
      amountVnd: 65_000,
      walletId: "acb",
      targetWalletId: undefined,
      category: "Food & Dining",
      note: "coffee",
    });
  });

  it("infers Transport category and Cake wallet", () => {
    expect(parseQuickEntry("42k grab cake", wallets)).toEqual({
      type: "expense",
      amountVnd: 42_000,
      walletId: "cake",
      targetWalletId: undefined,
      category: "Transport",
      note: "grab",
    });
  });

  it("parses + prefix and m suffix as income", () => {
    expect(parseQuickEntry("+3.5m freelance", wallets)).toEqual({
      type: "income",
      amountVnd: 3_500_000,
      walletId: "acb",
      targetWalletId: undefined,
      category: undefined,
      note: "freelance",
    });
  });

  it("parses savings keyword as savings_deposit", () => {
    expect(parseQuickEntry("2m save", wallets)).toEqual({
      type: "savings_deposit",
      amountVnd: 2_000_000,
      walletId: "acb",
      targetWalletId: "savings",
      category: undefined,
      note: "save",
    });
  });

  it("supports comma decimal and VPBank alias", () => {
    expect(parseQuickEntry("1,2m shopee vpb", wallets)).toEqual({
      type: "expense",
      amountVnd: 1_200_000,
      walletId: "vpbank",
      targetWalletId: undefined,
      category: "Shopping",
      note: "shopee",
    });
  });

  it("returns null for empty or non-amount text", () => {
    expect(parseQuickEntry("", wallets)).toBeNull();
    expect(parseQuickEntry("coffee without price", wallets)).toBeNull();
    expect(parseQuickEntry("12 coffee", wallets)).toBeNull();
  });
});
