import React, { useEffect, useState } from "react";
import { ArrowLeftRight, DollarSign } from "lucide-react";
import { fmtVnd, formatWithCommas, parseFormattedNumber } from "../../domain/format";
import { useI18n } from "../../i18n/I18nContext";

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
  const [hoverX, setHoverX] = useState<number | null>(null);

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

  const w = 520;
  const h = 118;
  const padL = 44;
  const padR = 24;
  const padT = 10;
  const padB = 22;
  const allVals = usdHistory.flatMap((d) => [d.market, d.street]);
  const fallbackVals = [usdMarket, usdStreet];
  const safeVals = allVals.length > 0 ? allVals : fallbackVals;
  const minV = Math.min(...safeVals) - 150;
  const maxV = Math.max(...safeVals) + 150;
  const ticks = [minV + 100, (minV + maxV) / 2, maxV - 100];

  const xPos = (i: number) =>
    padL + (i / Math.max(1, usdHistory.length - 1)) * (w - padL - padR);
  const yPos = (v: number) =>
    padT + (1 - (v - minV) / Math.max(1, maxV - minV)) * (h - padT - padB);
  const mPts = usdHistory
    .map((d, i) => `${xPos(i).toFixed(1)},${yPos(d.market).toFixed(1)}`)
    .join(" ");
  const sPts = usdHistory
    .map((d, i) => `${xPos(i).toFixed(1)},${yPos(d.street).toFixed(1)}`)
    .join(" ");

  return (
    <article className="dark-card">
      <div className="card-header">
        <div className="card-title-group">
          <span className="asset-circle usd" aria-hidden="true">
            <DollarSign size={16} strokeWidth={1.8} />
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
        <label className="fx-field">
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

        <button
          type="button"
          className="fx-swap-btn"
          onClick={() => setLastEdited((p) => (p === "USD" ? "VND" : "USD"))}
          aria-label="Swap USD and VND focus"
        >
          <ArrowLeftRight size={15} strokeWidth={1.8} />
        </button>

        <label className="fx-field">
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
      </div>

      <div className="mini-chart-wrap">
        <div className="mini-chart-header">
          <span>{t("usd7dTitle")}</span>
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-line" style={{ background: "#6ea1ff" }} />
              <span>{t("marketMode")}</span>
            </span>
            <span className="legend-item">
              <span
                className="legend-line"
                style={{
                  height: 2,
                  background:
                    "repeating-linear-gradient(90deg, rgba(244,241,230,0.65) 0 4px, transparent 4px 7px)",
                }}
              />
              <span>{t("streetMode")}</span>
            </span>
          </div>
        </div>
        <div className="chart-shell">
          <svg
            key={`${usdMarket}-${usdStreet}`}
            viewBox={`0 0 ${w} ${h}`}
            style={{ width: "100%", height: "auto", display: "block" }}
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <clipPath id="usdClip">
                <rect
                  className="clip-reveal-rect"
                  x={padL - 4}
                  y={0}
                  width={w - padL - padR + 8}
                  height={h}
                />
              </clipPath>
            </defs>
            {ticks.map((tk, idx) => (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={yPos(tk)}
                  x2={w - padR}
                  y2={yPos(tk)}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={yPos(tk) + 4}
                  textAnchor="end"
                  fill="#a8acb3"
                  fontFamily="JetBrains Mono"
                  fontSize="10"
                >
                  {(tk / 1000).toFixed(1)}k
                </text>
              </g>
            ))}
            {usdHistory.map((d, i) =>
              i % 2 === 0 || i === usdHistory.length - 1 ? (
                <text
                  key={d.day}
                  x={xPos(i)}
                  y={h - 4}
                  textAnchor={i === usdHistory.length - 1 ? "end" : "middle"}
                  fill="#a8acb3"
                  fontFamily="JetBrains Mono"
                  fontSize="10"
                >
                  {d.day.slice(0, 6)}
                </text>
              ) : null
            )}
            {hoverX !== null && (
              <line
                x1={hoverX}
                y1={padT}
                x2={hoverX}
                y2={h - padB}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            )}
            {usdHistory.length > 0 && (
              <g clipPath="url(#usdClip)">
                <polyline
                  fill="none"
                  stroke="#6ea1ff"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={mPts}
                />
                <polyline
                  fill="none"
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sPts}
                />
              </g>
            )}
            {usdHistory.map((d, i) => {
              const cx = xPos(i);
              return (
                <g key={d.day}>
                  <circle
                    className="chart-dot-anim"
                    style={{ animationDelay: `${180 + i * 45}ms` }}
                    cx={cx}
                    cy={yPos(d.market)}
                    r="3"
                    fill="#6ea1ff"
                  />
                  <circle
                    className="chart-dot-anim"
                    style={{ animationDelay: `${200 + i * 45}ms` }}
                    cx={cx}
                    cy={yPos(d.street)}
                    r="3"
                    fill="rgba(255,255,255,0.7)"
                  />
                  <rect
                    x={cx - 20}
                    y={padT}
                    width={40}
                    height={h - padT - padB}
                    fill="transparent"
                    style={{ cursor: "crosshair" }}
                    onMouseMove={(e) => {
                      setHoverX(cx);
                      onHoverTooltip(
                        e,
                        `<div class="mono" style="color:#a8acb3;margin-bottom:4px;">${d.day}</div>
                        <div><span style="color:#6ea1ff;">●</span> ${t("marketMode")}: <strong class="mono">${fmtVnd(d.market, lang)}</strong></div>
                        <div><span>○</span> ${t("streetMode")}: <strong class="mono">${fmtVnd(d.street, lang)}</strong></div>`
                      );
                    }}
                    onMouseLeave={() => {
                      setHoverX(null);
                      onLeaveTooltip();
                    }}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </article>
  );
});
