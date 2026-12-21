import React, { useState } from "react";

export interface TrendSeries {
  id: string;
  color: string;
  values: number[];
  areaFill?: string;
  dashed?: boolean;
  strokeWidth?: number;
  dotRadius?: number;
}

interface MarketTrendSvgProps {
  clipId: string;
  chartKey: string;
  days: string[];
  series: TrendSeries[];
  formatYTick: (val: number) => string;
  renderTooltip: (index: number) => string;
  onHoverTooltip: (evt: React.MouseEvent, html: string) => void;
  onLeaveTooltip: () => void;
}

export function MarketTrendSvg({
  clipId,
  chartKey,
  days,
  series,
  formatYTick,
  renderTooltip,
  onHoverTooltip,
  onLeaveTooltip,
}: MarketTrendSvgProps) {
  const [hoverX, setHoverX] = useState<number | null>(null);

  const w = 440;
  const h = 118;
  const padL = 50;
  const padR = 14;
  const padT = 10;
  const padB = 22;

  const allVals = series.flatMap((s) => s.values);
  const rawMin = allVals.length ? Math.min(...allVals) : 0;
  const rawMax = allVals.length ? Math.max(...allVals) : 1;
  const span = Math.max(1, rawMax - rawMin);
  const minV = rawMin - span * 0.2;
  const maxV = rawMax + span * 0.2;

  const xPos = (i: number) =>
    padL + (i / Math.max(1, days.length - 1)) * (w - padL - padR);
  const yPos = (v: number) =>
    padT + (1 - (v - minV) / Math.max(1, maxV - minV)) * (h - padT - padB);

  const ticks = [minV, (minV + maxV) / 2, maxV];

  return (
    <div className="chart-shell">
      <svg
        key={chartKey}
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <clipPath id={clipId}>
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
              {formatYTick(tk)}
            </text>
          </g>
        ))}

        {days.map((day, i) =>
          i % 2 === 0 || i === days.length - 1 ? (
            <text
              key={day}
              x={xPos(i)}
              y={h - 4}
              textAnchor={i === days.length - 1 ? "end" : "middle"}
              fill="#a8acb3"
              fontFamily="JetBrains Mono"
              fontSize="10"
            >
              {day.slice(0, 6)}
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

        {days.length > 0 && (
          <g clipPath={`url(#${clipId})`}>
            {series.map((s) => {
              const pts = s.values.map((v, i) => `${xPos(i)},${yPos(v)}`).join(" ");
              const areaPts = s.areaFill
                ? `${xPos(0)},${h - padB} ${pts} ${xPos(days.length - 1)},${h - padB}`
                : null;
              return (
                <g key={s.id}>
                  {areaPts && (
                    <polygon className="chart-area-anim" points={areaPts} fill={s.areaFill} />
                  )}
                  <polyline
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.strokeWidth ?? 2}
                    strokeDasharray={s.dashed ? "4 3" : undefined}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={pts}
                  />
                </g>
              );
            })}
          </g>
        )}

        {days.map((day, i) => {
          const cx = xPos(i);
          return (
            <g key={day}>
              {series.map((s, sIdx) => (
                <circle
                  key={s.id}
                  className="chart-dot-anim"
                  style={{ animationDelay: `${180 + sIdx * 20 + i * 45}ms` }}
                  cx={cx}
                  cy={yPos(s.values[i] ?? 0)}
                  r={s.dotRadius ?? 3}
                  fill={s.color}
                />
              ))}
              <rect
                x={cx - 20}
                y={padT}
                width={40}
                height={h - padT - padB}
                fill="transparent"
                style={{ cursor: "crosshair" }}
                onMouseMove={(e) => {
                  setHoverX(cx);
                  onHoverTooltip(e, renderTooltip(i));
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
  );
}
