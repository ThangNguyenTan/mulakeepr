import React, { useEffect, useState } from "react";
import { ArrowLeftRight, DollarSign } from "lucide-react";
import { fmtVnd, formatWithCommas, parseFormattedNumber } from "../../domain/format";
import { useI18n } from "../../i18n/I18nContext";
import { MarketTrendSvg } from "./MarketTrendSvg";

interface UsdRateCardProps {
  usdMarket: number;
  usdStreet: number;
  usdSource: "live" | "cached";
  usdMode: "MARKET" | "STREET";
  usdHistory: Array<{ day: string; market: number; street: number }>;
  onChangeUsdMode: (mode: "MARKET" | "STREET") => void;
  onHoverTooltip: (evt: React.MouseEvent, html: string) => void;
  onLeaveTooltip: () => void;
}

export const UsdRateCard = React.memo(function UsdRateCard({
  usdMarket,
  usdStreet,
  usdSource,
  usdMode,
  usdHistory,
  onChangeUsdMode,
  onHoverTooltip,
  onLeaveTooltip,
}: UsdRateCardProps) {
  const { lang, t } = useI18n();
  const activeRate = usdMode === "MARKET" ? usdMarket : usdStreet;

  const [usdVal, setUsdVal] = useState("100");
  const [vndVal, setVndVal] = useState(() => Math.round(100 * activeRate).toLocaleString("en-US"));
  const [lastEdited, setLastEdited] = useState<"USD" | "VND">("USD");
  const [swapped, setSwapped] = useState(false);

  useEffect(() => {
    if (lastEdited === "USD") {
      const u = parseFormattedNumber(usdVal);
      setVndVal(Number.isFinite(u) ? Math.round(u * activeRate).toLocaleString("en-US") : "");
    } else {
      const v = parseFormattedNumber(vndVal);
      setUsdVal(
        Number.isFinite(v)
          ? (v / activeRate).toLocaleString("en-US", { maximumFractionDigits: 2 })
          : ""
      );
    }
  }, [activeRate]);

  const handleUsdInput = (raw: string) => {
    setLastEdited("USD");
    const formatted = formatWithCommas(raw, true);
    setUsdVal(formatted);
    const num = parseFormattedNumber(formatted);
    setVndVal(Number.isFinite(num) ? Math.round(num * activeRate).toLocaleString("en-US") : "");
  };

  const handleVndInput = (raw: string) => {
    setLastEdited("VND");
    const formatted = formatWithCommas(raw, false);
    setVndVal(formatted);
    const num = parseFormattedNumber(formatted);
    setUsdVal(
      Number.isFinite(num)
        ? (num / activeRate).toLocaleString("en-US", { maximumFractionDigits: 2 })
        : ""
    );
  };

  return (
    <article className="dark-card">
      <div className="card-header">
        <div className="card-title-group">
          <span className="asset-circle usd" aria-hidden="true">
            <DollarSign size={16} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="card-title">USD / VND</h2>
            <div className="card-sub">
              {usdSource === "live" ? t("usdSourceNote") : t("usdCachedNote")}
            </div>
          </div>
        </div>

        <div className="segmented-dark" role="group" aria-label="USD rate source">
          <button
            type="button"
            className={usdMode === "MARKET" ? "active" : ""}
            onClick={() => usdMode !== "MARKET" && onChangeUsdMode("MARKET")}
          >
            {t("marketMode")}
          </button>
          <button
            type="button"
            className={usdMode === "STREET" ? "active" : ""}
            onClick={() => usdMode !== "STREET" && onChangeUsdMode("STREET")}
          >
            {t("streetMode")}
          </button>
        </div>
      </div>

      <div className="usd-rate-hero">
        <div>
          <div className="quote-col-label">1 USD</div>
          <div className="usd-big">{fmtVnd(activeRate, lang)}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="mono up" style={{ fontSize: 13 }}>
            {usdSource === "live" ? "LIVE" : "CACHED"}
          </div>
          <div className="market-meta">
            {usdMode === "MARKET" ? t("midMarketHint") : t("streetCashHint")}
          </div>
        </div>
      </div>

      <div className="fx-strip">
        {swapped ? (
          <label className={`fx-field ${lastEdited === "VND" ? "is-active" : ""}`}>
            <span className="fx-badge">VND</span>
            <input
              className="fx-input"
              type="text"
              inputMode="numeric"
              value={vndVal}
              onChange={(e) => handleVndInput(e.target.value)}
              aria-label="VND amount"
            />
          </label>
        ) : (
          <label className={`fx-field ${lastEdited === "USD" ? "is-active" : ""}`}>
            <span className="fx-badge">USD</span>
            <input
              className="fx-input"
              type="text"
              inputMode="decimal"
              value={usdVal}
              onChange={(e) => handleUsdInput(e.target.value)}
              aria-label="USD amount"
            />
          </label>
        )}

        <button
          type="button"
          className="fx-swap-btn"
          aria-pressed={swapped}
          title={t("swapDirectionLabel")}
          onClick={() => {
            setSwapped((s) => !s);
            setLastEdited((p) => (p === "USD" ? "VND" : "USD"));
          }}
          aria-label={t("swapDirectionLabel")}
        >
          <ArrowLeftRight size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>

        {swapped ? (
          <label className={`fx-field ${lastEdited === "USD" ? "is-active" : ""}`}>
            <span className="fx-badge">USD</span>
            <input
              className="fx-input"
              type="text"
              inputMode="decimal"
              value={usdVal}
              onChange={(e) => handleUsdInput(e.target.value)}
              aria-label="USD amount"
            />
          </label>
        ) : (
          <label className={`fx-field ${lastEdited === "VND" ? "is-active" : ""}`}>
            <span className="fx-badge">VND</span>
            <input
              className="fx-input"
              type="text"
              inputMode="numeric"
              value={vndVal}
              onChange={(e) => handleVndInput(e.target.value)}
              aria-label="VND amount"
            />
          </label>
        )}
      </div>

      <div className="mini-chart-wrap">
        <div className="mini-chart-header">
          <span>{t("usd7dTitle")}</span>
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-line" style={{ background: "var(--chart-line-blue)" }} />
              <span>{t("marketMode")}</span>
            </span>
            <span className="legend-item">
              <span
                className="legend-line"
                style={{
                  height: 2,
                  background:
                    "repeating-linear-gradient(90deg, var(--body) 0 4px, transparent 4px 7px)",
                }}
              />
              <span>{t("streetMode")}</span>
            </span>
          </div>
        </div>
        <MarketTrendSvg
          clipId="usdClip"
          chartKey={`${usdMarket}-${usdStreet}`}
          days={usdHistory.map((d) => d.day)}
          series={[
            {
              id: "usd-market",
              color: "var(--chart-line-blue)",
              values: usdHistory.map((d) => d.market),
              strokeWidth: 2,
              dotRadius: 3,
            },
            {
              id: "usd-street",
              color: "var(--body)",
              values: usdHistory.map((d) => d.street),
              dashed: true,
              strokeWidth: 1.6,
              dotRadius: 2.8,
            },
          ]}
          formatYTick={(tk) => `${(tk / 1000).toFixed(1)}k`}
          renderTooltip={(i) => {
            const d = usdHistory[i];
            if (!d) return "";
            return `<div class="mono" style="color:var(--tooltip-muted);margin-bottom:4px;">${d.day}</div>
              <div><span style="color:var(--chart-line-blue);">●</span> ${t("marketMode")}: <strong class="mono">${fmtVnd(d.market, lang)}</strong></div>
              <div><span>○</span> ${t("streetMode")}: <strong class="mono">${fmtVnd(d.street, lang)}</strong></div>`;
          }}
          onHoverTooltip={onHoverTooltip}
          onLeaveTooltip={onLeaveTooltip}
        />
      </div>
    </article>
  );
});
