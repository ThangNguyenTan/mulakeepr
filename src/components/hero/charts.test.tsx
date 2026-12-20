import { fireEvent, render } from "@testing-library/react";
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

  it("masks chart values, axis ticks, and hover tooltips when hideBalance is on", () => {
    const noop = () => {};
    const tooltip = vi.fn();

    const { container } = render(
      <I18nProvider lang="en" setLang={noop}>
        <NetWorthChart
          currentNetWorthVnd={150_000_000}
          hideBalance
          onHoverTooltip={tooltip}
          onLeaveTooltip={noop}
        />
        <CashflowChart
          currentSpent={5_000_000}
          currentSaved={3_000_000}
          currentIncome={10_000_000}
          monthlyBudget={15_000_000}
          hideBalance
          onHoverTooltip={tooltip}
          onLeaveTooltip={noop}
        />
      </I18nProvider>
    );

    expect(container.textContent).toContain("******** ₫");
    expect(container.textContent).toContain("******** (***%)");
    expect(container.textContent).not.toContain("150");
    for (const text of container.querySelectorAll("svg text")) {
      expect(text.textContent).not.toMatch(/^\d+M$/);
    }

    const hoverTargets = container.querySelectorAll("rect[style*='crosshair'], .cf-group");
    expect(hoverTargets.length).toBeGreaterThan(0);
    for (const target of hoverTargets) {
      fireEvent.mouseMove(target, { clientX: 100, clientY: 100 });
    }
    for (const [, html] of tooltip.mock.calls) {
      expect(html).toContain("******** ₫");
      expect(html).not.toContain("150,000,000");
      expect(html).not.toContain("10,000,000");
      expect(html).not.toContain("30M");
    }
  });
});
