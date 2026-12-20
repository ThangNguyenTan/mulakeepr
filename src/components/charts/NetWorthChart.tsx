import React, { useState } from "react";
import { fmtVnd } from "../../domain/format";
import { useI18n } from "../../i18n/I18nContext";

export type Timeframe = "1D" | "7D" | "30D" | "3M" | "6M" | "YTD" | "1Y" | "ALL";
const TIMEFRAMES: Timeframe[] = ["1D", "7D", "30D", "3M", "6M", "YTD", "1Y", "ALL"];

interface NetWorthChartProps {
  currentNetWorthVnd: number;
  hideBalance: boolean;
  onHoverTooltip: (evt: React.MouseEvent, html: string) => void;
  onLeaveTooltip: () => void;
}

function buildSeries(tf: Timeframe, nowVal: number) {
  const factors: Record<Timeframe, Array<{ label: string; ratio: number }>> = {
    "1D": [
      { label: "09:00", ratio: 0.997 },
      { label: "12:00", ratio: 0.998 },
      { label: "15:00", ratio: 0.999 },
      { label: "Now", ratio: 1 },
    ],
    "7D": [
      { label: "D-6", ratio: 0.972 },
      { label: "D-4", ratio: 0.981 },
      { label: "D-2", ratio: 0.991 },
      { label: "Today", ratio: 1 },
    ],
    "30D": [
      { label: "W1", ratio: 0.94 },
      { label: "W2", ratio: 0.958 },
      { label: "W3", ratio: 0.978 },
      { label: "Now", ratio: 1 },
    ],
    "3M": [
      { label: "M-2", ratio: 0.89 },
      { label: "M-1", ratio: 0.94 },
      { label: "Now", ratio: 1 },
    ],
    "6M": [
      { label: "Jul", ratio: 0.82 },
      { label: "Aug", ratio: 0.85 },
      { label: "Sep", ratio: 0.885 },
      { label: "Oct", ratio: 0.92 },
      { label: "Nov", ratio: 0.96 },
      { label: "Dec", ratio: 1 },
    ],
    YTD: [
      { label: "Jan", ratio: 0.66 },
      { label: "Apr", ratio: 0.74 },
      { label: "Jul", ratio: 0.82 },
      { label: "Oct", ratio: 0.92 },
      { label: "Dec", ratio: 1 },
    ],
    "1Y": [
      { label: "Q1", ratio: 0.69 },
      { label: "Q2", ratio: 0.77 },
      { label: "Q3", ratio: 0.885 },
      { label: "Q4", ratio: 1 },
    ],
    ALL: [
      { label: "2023", ratio: 0.35 },
      { label: "2024", ratio: 0.54 },
      { label: "2025", ratio: 0.75 },
      { label: "2026", ratio: 1 },
    ],
  };

  return factors[tf].map((f) => ({
    label: f.label,
    val: Math.round(nowVal * f.ratio),
  }));
}

export function NetWorthChart({
  currentNetWorthVnd,
  hideBalance,
  onHoverTooltip,
  onLeaveTooltip,
}: NetWorthChartProps) {
  const { lang, t } = useI18n();
  const [tf, setTf] = useState<Timeframe>("6M");
  const [hoverX, setHoverX] = useState<number | null>(null);

  const series = buildSeries(tf, Math.max(0, currentNetWorthVnd));
  const first = series[0].val;
  const last = series[series.length - 1].val;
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
          key={tf}
          viewBox={`0 0 ${w} ${h}`}
          style={{ width: "100%", height: "auto", display: "block" }}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <clipPath id="nwClip">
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
          <g clipPath="url(#nwClip)">
            <polygon className="chart-area-anim" points={areaPts} fill="var(--chart-area-blue)" />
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
                  className="chart-dot-anim"
                  style={{ animationDelay: `${220 + i * 50}ms` }}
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
                        ? `<div class="mono" style="color:#a8acb3;margin-bottom:2px;">${s.label}</div>
                      <div><strong class="mono">******** ₫</strong></div>`
                        : `<div class="mono" style="color:#a8acb3;margin-bottom:2px;">${s.label}</div>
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
      </div>
    </article>
  );
}
