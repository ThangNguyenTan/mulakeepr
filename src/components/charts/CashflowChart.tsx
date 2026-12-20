import React, { useState } from "react";
import { fmtCompact } from "../../domain/format";
import { useI18n } from "../../i18n/I18nContext";

interface CashflowChartProps {
  currentSpent: number;
  currentSaved: number;
  currentIncome: number;
  monthlyBudget: number;
  hideBalance?: boolean;
  onHoverTooltip: (evt: React.MouseEvent, html: string) => void;
  onLeaveTooltip: () => void;
}

export function CashflowChart({
  currentSpent,
  currentSaved,
  currentIncome,
  monthlyBudget,
  hideBalance = false,
  onHoverTooltip,
  onLeaveTooltip,
}: CashflowChartProps) {
  const { lang, t } = useI18n();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const data = [
    { monthEn: "Jul", monthVi: "T7", income: 25_500_000, spent: 13_800_000, saved: 9_500_000 },
    { monthEn: "Aug", monthVi: "T8", income: 27_000_000, spent: 14_200_000, saved: 10_200_000 },
    { monthEn: "Sep", monthVi: "T9", income: 26_200_000, spent: 12_900_000, saved: 11_000_000 },
    { monthEn: "Oct", monthVi: "T10", income: 28_500_000, spent: 15_400_000, saved: 10_800_000 },
    { monthEn: "Nov", monthVi: "T11", income: 29_000_000, spent: 11_800_000, saved: 13_400_000 },
    {
      monthEn: "Dec",
      monthVi: "T12",
      income: Math.max(currentIncome, 30_000_000),
      spent: currentSpent,
      saved: currentSaved,
    },
  ];

  const w = 540;
  const h = 232;
  const padL = 44;
  const padR = 14;
  const padT = 18;
  const padB = 28;
  const maxV = Math.max(32_000_000, ...data.flatMap((d) => [d.income, d.spent, d.saved]));
  const step = 10_000_000;
  const ticks = [0, step, step * 2, step * 3];

  const yPos = (v: number) =>
    padT + (1 - Math.min(v, maxV) / Math.max(1, maxV)) * (h - padT - padB);
  const baseLineY = yPos(0);
  const budgetY = yPos(monthlyBudget);
  const groupW = (w - padL - padR) / data.length;
  const barW = 14;
  const gap = 4;

  return (
    <article className="light-card">
      <div className="card-header">
        <div>
          <h2 className="section-heading">{t("cashflowTitle")}</h2>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
            {t("cashflowSub")}
          </div>
        </div>
        <div className="chart-legend" style={{ color: "var(--body)" }}>
          <span className="legend-item">
            <span className="legend-dot" style={{ background: "var(--cf-income)" }} />
            <span>{t("cfIncome")}</span>
          </span>
          <span className="legend-item">
            <span className="legend-dot" style={{ background: "var(--cf-spent)" }} />
            <span>{t("cfSpent")}</span>
          </span>
          <span className="legend-item">
            <span className="legend-dot" style={{ background: "var(--cf-saved)" }} />
            <span>{t("cfSaved")}</span>
          </span>
        </div>
      </div>

      <div className="chart-shell">
        <svg
          className={`cf-svg ${hoveredIdx !== null ? "has-hover" : ""}`}
          viewBox={`0 0 ${w} ${h}`}
          style={{ width: "100%", height: "auto", display: "block" }}
          preserveAspectRatio="xMidYMid meet"
        >
          {ticks.map((tk) => (
            <g key={tk}>
              <line x1={padL} y1={yPos(tk)} x2={w - padR} y2={yPos(tk)} stroke="var(--chart-grid)" />
              <text
                x={padL - 8}
                y={yPos(tk) + 4}
                textAnchor="end"
                fill="var(--chart-axis)"
                fontFamily="JetBrains Mono"
                fontSize="11"
              >
                {hideBalance ? "***" : tk === 0 ? "0" : `${tk / 1_000_000}M`}
              </text>
            </g>
          ))}
          <line
            x1={padL}
            y1={budgetY}
            x2={w - padR}
            y2={budgetY}
            stroke="var(--chart-axis)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />
          {data.map((m, i) => {
            const cx = padL + i * groupW + groupW / 2;
            const x0 = cx - (barW * 3 + gap * 2) / 2;
            const label = lang === "vi" ? m.monthVi : m.monthEn;
            const incY = yPos(m.income);
            const spY = yPos(m.spent);
            const svY = yPos(m.saved);
            const rate = m.income > 0 ? Math.round((m.saved / m.income) * 100) : 0;
            const savedWord = lang === "vi" ? "tiết kiệm" : "saved";

            return (
              <g
                key={m.monthEn}
                className={`cf-group ${hoveredIdx === i ? "is-hovered" : ""}`}
                style={{ cursor: "pointer" }}
                onMouseMove={(e) => {
                  setHoveredIdx(i);
                  onHoverTooltip(
                    e,
                    `<div class="mono" style="color:#a8acb3;margin-bottom:4px;">${label} · ${hideBalance ? "***" : rate}% ${savedWord}</div>
                    <div><span style="color:#d0d5dd;">●</span> ${t("cfIncome")}: <strong class="mono">${hideBalance ? "******** ₫" : `${fmtCompact(m.income)} ₫`}</strong></div>
                    <div><span style="color:#ffffff;">●</span> ${t("cfSpent")}: <strong class="mono">${hideBalance ? "******** ₫" : `${fmtCompact(m.spent)} ₫`}</strong></div>
                    <div><span style="color:#6ea1ff;">●</span> ${t("cfSaved")}: <strong class="mono">${hideBalance ? "******** ₫" : `${fmtCompact(m.saved)} ₫`}</strong></div>`
                  );
                }}
                onMouseLeave={() => {
                  setHoveredIdx(null);
                  onLeaveTooltip();
                }}
              >
                <rect
                  className="cf-bar-anim"
                  style={{ animationDelay: `${i * 55}ms` }}
                  x={x0}
                  y={incY}
                  width={barW}
                  height={Math.max(0, baseLineY - incY)}
                  rx={4}
                  fill="var(--cf-income)"
                />
                <rect
                  className="cf-bar-anim"
                  style={{ animationDelay: `${i * 55 + 35}ms` }}
                  x={x0 + barW + gap}
                  y={spY}
                  width={barW}
                  height={Math.max(0, baseLineY - spY)}
                  rx={4}
                  fill="var(--cf-spent)"
                />
                <rect
                  className="cf-bar-anim"
                  style={{ animationDelay: `${i * 55 + 70}ms` }}
                  x={x0 + (barW + gap) * 2}
                  y={svY}
                  width={barW}
                  height={Math.max(0, baseLineY - svY)}
                  rx={4}
                  fill="var(--cf-saved)"
                />
                <text
                  x={cx}
                  y={h - 6}
                  textAnchor="middle"
                  fill="var(--chart-axis)"
                  fontFamily="JetBrains Mono"
                  fontSize="11"
                >
                  {label}
                </text>
                <rect
                  x={padL + i * groupW}
                  y={padT}
                  width={groupW}
                  height={h - padT - padB}
                  fill="transparent"
                />
              </g>
            );
          })}
        </svg>
      </div>
    </article>
  );
}
