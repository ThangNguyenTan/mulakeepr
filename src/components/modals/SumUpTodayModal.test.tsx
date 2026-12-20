import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nContext";
import type { Wallet } from "../../domain/types";
import { SumUpTodayModal } from "./SumUpTodayModal";

const WALLETS: Wallet[] = [
  { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: 1_000_000 },
  { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: 0 },
];

describe("SumUpTodayModal", () => {
  it("starts at zero and sends only the amounts and wallet the user chose", async () => {
    const onApplySumUp = vi.fn().mockResolvedValue(undefined);

    const { container } = render(
      <I18nProvider lang="en" setLang={() => {}}>
        <SumUpTodayModal
          open
          currentLiquidVnd={5_000_000}
          spentMonth={0}
          savedMonth={0}
          monthlyBudget={15_000_000}
          safeDailyPace={500_000}
          daysLeft={20}
          goldValVnd={0}
          currentNetWorthVnd={0}
          wallets={WALLETS}
          onClose={() => {}}
          onApplySumUp={onApplySumUp}
        />
      </I18nProvider>
    );

    expect(container.querySelector<HTMLInputElement>("#suFood")?.value).toBe("");
    expect(container.querySelector<HTMLInputElement>("#suTransport")?.value).toBe("");
    expect(container.querySelector<HTMLInputElement>("#suOther")?.value).toBe("");
    expect(container.querySelector<HTMLInputElement>("#suSaved")?.value).toBe("");
    expect(container.querySelector<HTMLInputElement>("#suIncome")?.value).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "VND Cash" }));
    fireEvent.change(container.querySelector<HTMLInputElement>("#suOther")!, {
      target: { value: "50000" },
    });
    fireEvent.change(container.querySelector<HTMLSelectElement>("#suOtherCategory")!, {
      target: { value: "Health" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Summarize My Day" }));

    await waitFor(() => expect(onApplySumUp).toHaveBeenCalledTimes(1));
    expect(onApplySumUp.mock.calls[0][0]).toMatchObject({
      food: 0,
      transport: 0,
      other: 50_000,
      otherCategory: "Health",
      walletId: "cash",
      savedToday: 0,
      incomeToday: 0,
    });
  });
});
