import React, { useState } from "react";
import { computeNetWorthSeries, type NetWorthTimeframe } from "../../domain/finance";
import { fmtVnd } from "../../domain/format";
import type { Transaction } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

export type Timeframe = NetWorthTimeframe;
const TIMEFRAMES: Timeframe[] = ["1D", "7D", "30D", "3M", "6M", "YTD", "1Y", "ALL"];

interface NetWorthChartProps {
  currentNetWorthVnd: number;
  transactions?: Transaction[];
  todayIso?: string;
  hideBalance: boolean;
  onHoverTooltip: (evt: React.MouseEvent, html: string) => void;
  onLeaveTooltip: () => void;
}

export function NetWorthChart({
  currentNetWorthVnd,
  transactions = [],
  todayIso,
  hideBalance,
  onHoverTooltip,
  onLeaveTooltip,
}: NetWorthChartProps) {
  const { lang, t } = useI18n();
  const [tf, setTf] = useState<Timeframe>("6M");
  const [hoverX, setHoverX] = useState<number | null>(null);

  const effTodayIso = todayIso ?? new Date().toISOString().slice(0, 10);
  const series = computeNetWorthSeries(transactions, Math.max(0, currentNetWorthVnd), tf, effTodayIso);
  const hasActivity = series.some((p) => p.hasActivity);
  const first = series[0]?.val ?? 0;
  const last = series[series.length - 1]?.val ?? 0;
  const diff = last - first;
  const pct = first > 0 ? ((diff / first) * 100).toFixed(1) : "0.0";

  const w = 640;
  const h = 210;
  const padL = 48;
  const padR = 20;
  const padT = 16;
  const padB = 28;

  const vals = series.map((s) => s.val);
  const minV = Math.max(0, Math.floor((Math.min(...vals) * 0.92) / 10_000_000) * 10_000_000);
  const maxV = Math.max(minV + 10_000_000, Math.ceil((Math.max(...vals) * 1.05) / 10_000_000) * 10_000_000);
  const ticks = [minV, (minV + maxV) / 2, maxV];

  const xPos = (i: number) => padL + (i / Math.max(1, series.length - 1)) * (w - padL - padR);
  const yPos = (v: number) => padT + (1 - (v - minV) / Math.max(1, maxV - minV)) * (h - padT - padB);
  const pts = series.map((s, i) => `${xPos(i).toFixed(1)},${yPos(s.val).toFixed(1)}`).join(" ");
  const areaPts = `${xPos(0).toFixed(1)},${(h - padB).toFixed(1)} ${pts} ${xPos(
    series.length - 1
  ).toFixed(1)},${(h - padB).toFixed(1)}`;

  return (
    <article className="light-card">
      <div className="card-header">
        <div>
          <h2 className="section-heading">{t("nwTrajectoryTitle")}</h2>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
            {t("nwTrajectorySub")}
          </div>
        </div>
        <div
          className="segmented-light"
          style={{ flexWrap: "wrap", height: "auto" }}
          role="group"
          aria-label="Net worth timeframe"
        >
          {TIMEFRAMES.map((item) => (
            <button
              key={item}
              type="button"
              className={tf === item ? "active" : ""}
              onClick={() => setTf(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="chart-kpi-inline">
        <span className="chart-kpi-val">
          {hideBalance ? "******** ₫" : fmtVnd(last, lang)}
        </span>
        <span className={`mono ${hideBalance ? "" : diff >= 0 ? "up" : "down"}`} style={{ fontSize: 14 }}>
          {hideBalance
            ? "******** (***%)"
            : `${diff >= 0 ? "+" : ""}${fmtVnd(diff, lang)} (${diff >= 0 ? "+" : ""}${pct}%)`}
        </span>
      </div>

      <div className="chart-shell">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          style={{ width: "100%", height: "auto", display: "block" }}
          preserveAspectRatio="xMidYMid meet"
        >
          {ticks.map((tk, idx) => (
            <g key={idx}>
              <line
                x1={padL}
                y1={yPos(tk)}
                x2={w - padR}
                y2={yPos(tk)}
                stroke="var(--chart-grid)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={yPos(tk) + 4}
                textAnchor="end"
                fill="var(--chart-axis)"
                fontFamily="JetBrains Mono"
                fontSize="11"
              >
                {hideBalance ? "***" : `${Math.round(tk / 1_000_000)}M`}
              </text>
            </g>
          ))}
          {series.map((s, i) => (
            <text
              key={s.label}
              x={xPos(i)}
              y={h - 6}
              textAnchor={i === series.length - 1 ? "end" : "middle"}
              fill="var(--chart-axis)"
              fontFamily="JetBrains Mono"
              fontSize="11"
            >
              {s.label}
            </text>
          ))}
          {hoverX !== null && (
            <line
              x1={hoverX}
              y1={padT}
              x2={hoverX}
              y2={h - padB}
              stroke="var(--chart-crosshair)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}
          <g>
            <polygon points={areaPts} fill="var(--chart-area-blue)" />
            <polyline
              fill="none"
              stroke="var(--chart-line-blue)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={pts}
            />
          </g>
          {series.map((s, i) => {
            const cx = xPos(i);
            return (
              <g key={s.label}>
                <circle
                  cx={cx}
                  cy={yPos(s.val)}
                  r="4"
                  fill="var(--chart-line-blue)"
                  stroke="var(--surface-card)"
                  strokeWidth="2"
                />
                <rect
                  x={cx - 34}
                  y={padT}
                  width={68}
                  height={h - padT - padB}
                  fill="transparent"
                  style={{ cursor: "crosshair" }}
                  onMouseMove={(e) => {
                    setHoverX(cx);
                    onHoverTooltip(
                      e,
                      hideBalance
                        ? `<div class="mono" style="color:var(--tooltip-muted);margin-bottom:2px;">${s.label}</div>
                      <div><strong class="mono">******** ₫</strong></div>`
                        : `<div class="mono" style="color:var(--tooltip-muted);margin-bottom:2px;">${s.label}</div>
                      <div><strong class="mono">${fmtVnd(s.val, lang)}</strong></div>`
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
        {!hasActivity && <div className="chart-note">{t("chartNoHistoryNote")}</div>}
      </div>
    </article>
  );
}
