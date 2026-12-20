import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nContext";
import { CashflowChart } from "../charts/CashflowChart";
import { NetWorthChart } from "../charts/NetWorthChart";
import { StreetGoldCard } from "./StreetGoldCard";
import { UsdRateCard } from "./UsdRateCard";

describe("SVG chart safety", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders all charts without console errors, height=auto, or NaN/Infinity coordinates even with empty market history", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const noop = () => {};

    const { container } = render(
      <I18nProvider lang="en" setLang={noop}>
        <StreetGoldCard
          streetBuyChi={13_380_000}
          streetSellChi={13_750_000}
          goldUnit="CHI"
          goldHistory={[]}
          onChangeGoldUnit={noop}
          onSaveQuote={noop}
          onHoverTooltip={noop}
          onLeaveTooltip={noop}
        />
        <UsdRateCard
          usdMarket={26_075}
          usdStreet={26_420}
          usdSource="cached"
          usdMode="MARKET"
          usdHistory={[]}
          onChangeUsdMode={noop}
          onHoverTooltip={noop}
          onLeaveTooltip={noop}
        />
        <NetWorthChart
          currentNetWorthVnd={0}
          hideBalance={false}
          onHoverTooltip={noop}
          onLeaveTooltip={noop}
        />
        <CashflowChart
          currentSpent={0}
          currentSaved={0}
          currentIncome={0}
          monthlyBudget={15_000_000}
          onHoverTooltip={noop}
          onLeaveTooltip={noop}
        />
      </I18nProvider>
    );

    expect(errorSpy).not.toHaveBeenCalled();

    const svgs = container.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThanOrEqual(4);
    for (const svg of svgs) {
      expect(svg.getAttribute("height")).not.toBe("auto");
    }

    const lines = container.querySelectorAll("line");
    for (const line of lines) {
      for (const attr of ["y1", "y2"]) {
        const val = line.getAttribute(attr);
        expect(val).not.toContain("NaN");
        expect(val).not.toContain("Infinity");
      }
    }

    const texts = container.querySelectorAll("text");
    for (const text of texts) {
      const val = text.getAttribute("y");
      expect(val).not.toContain("NaN");
      expect(val).not.toContain("Infinity");
    }
  });
});
