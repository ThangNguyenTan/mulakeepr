import React, { useEffect, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import {
  fmtCompact,
  fmtNum,
  fmtVnd,
  formatWithCommas,
  parseFormattedNumber,
} from "../../domain/format";
import { useI18n } from "../../i18n/I18nContext";

interface StreetGoldCardProps {
  streetBuyChi: number;
  streetSellChi: number;
  goldUnit: "CHI" | "LUONG";
  goldHistory: Array<{ day: string; street: number }>;
  onChangeGoldUnit: (unit: "CHI" | "LUONG") => void;
  onSaveQuote: (buyChi: number, sellChi: number) => void;
  onHoverTooltip: (evt: React.MouseEvent, html: string) => void;
  onLeaveTooltip: () => void;
}

export const StreetGoldCard = React.memo(function StreetGoldCard({
  streetBuyChi,
  streetSellChi,
  goldUnit,
  goldHistory,
  onChangeGoldUnit,
  onSaveQuote,
  onHoverTooltip,
  onLeaveTooltip,
}: StreetGoldCardProps) {
  const { lang, t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [buyDraft, setBuyDraft] = useState(String(streetBuyChi));
  const [sellDraft, setSellDraft] = useState(String(streetSellChi));

  const [goldVal, setGoldVal] = useState("1");
  const [vndVal, setVndVal] = useState(() => Math.round(streetBuyChi).toLocaleString("en-US"));
  const [lastEdited, setLastEdited] = useState<"GOLD" | "VND">("GOLD");
  const [hoverX, setHoverX] = useState<number | null>(null);

  const mult = goldUnit === "CHI" ? 1 : 10;
  const unitRate = streetBuyChi * mult;

  useEffect(() => {
    setBuyDraft(String(streetBuyChi));
    setSellDraft(String(streetSellChi));
  }, [streetBuyChi, streetSellChi]);

  useEffect(() => {
    if (lastEdited === "GOLD") {
      const g = parseFormattedNumber(goldVal);
      setVndVal(Number.isFinite(g) ? Math.round(g * unitRate).toLocaleString("en-US") : "");
    } else {
      const v = parseFormattedNumber(vndVal);
      setGoldVal(
        Number.isFinite(v)
          ? (v / unitRate).toLocaleString("en-US", { maximumFractionDigits: 3 })
          : ""
      );
    }
  }, [unitRate, goldUnit]);

  const handleGoldInput = (raw: string) => {
    setLastEdited("GOLD");
    const formatted = formatWithCommas(raw, true);
    setGoldVal(formatted);
    const num = parseFormattedNumber(formatted);
    setVndVal(Number.isFinite(num) ? Math.round(num * unitRate).toLocaleString("en-US") : "");
  };

  const handleVndInput = (raw: string) => {
    setLastEdited("VND");
    const formatted = formatWithCommas(raw, false);
    setVndVal(formatted);
    const num = parseFormattedNumber(formatted);
    setGoldVal(
      Number.isFinite(num)
        ? (num / unitRate).toLocaleString("en-US", { maximumFractionDigits: 3 })
        : ""
    );
  };

  const spread = (streetSellChi - streetBuyChi) * mult;
  const badgeLabel =
    goldUnit === "CHI" ? (lang === "vi" ? "CHỈ" : "CHI") : lang === "vi" ? "LƯỢNG" : "TAEL";

  // 7-day SVG chart math
  const data = goldHistory.map((d, i) => ({
    day: d.day,
    street: (i === goldHistory.length - 1 ? streetBuyChi : d.street) * mult,
  }));
  const w = 520;
  const h = 118;
  const padL = 44;
  const padR = 24;
  const padT = 10;
  const padB = 22;
  const vals = data.map((d) => d.street);
  const fallbackVal = streetBuyChi * mult;
  const minRaw = vals.length > 0 ? Math.min(...vals) : fallbackVal;
  const maxRaw = vals.length > 0 ? Math.max(...vals) : fallbackVal;
  const minV = minRaw - 150_000 * mult;
  const maxV = maxRaw + 150_000 * mult;
  const midV = (minV + maxV) / 2;
  const ticks = [minV + 50_000 * mult, midV, maxV - 50_000 * mult];

  const xPos = (i: number) => padL + (i / Math.max(1, data.length - 1)) * (w - padL - padR);
  const yPos = (v: number) =>
    padT + (1 - (v - minV) / Math.max(1, maxV - minV)) * (h - padT - padB);
  const pts = data.map((d, i) => `${xPos(i).toFixed(1)},${yPos(d.street).toFixed(1)}`).join(" ");
  const areaPts =
    data.length > 0
      ? `${xPos(0).toFixed(1)},${(h - padB).toFixed(1)} ${pts} ${xPos(
          data.length - 1
        ).toFixed(1)},${(h - padB).toFixed(1)}`
      : "";

  return (
    <article className="dark-card">
      <div className="card-header">
        <div className="card-title-group">
          <span className="asset-circle gold" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 18h12l-1.5-6h-9L6 18zM8.5 12l1-5h5l1 5" />
            </svg>
          </span>
          <div>
            <h2 className="card-title">{t("streetGoldName")}</h2>
            <div className="card-sub">{t("goldSourceNote")}</div>
          </div>
        </div>

        <div className="segmented-dark" role="group" aria-label="Gold unit">
          <button
            type="button"
            className={goldUnit === "CHI" ? "active" : ""}
            onClick={() => goldUnit !== "CHI" && onChangeGoldUnit("CHI")}
          >
            {t("unitChi")}
          </button>
          <button
            type="button"
            className={goldUnit === "LUONG" ? "active" : ""}
            onClick={() => goldUnit !== "LUONG" && onChangeGoldUnit("LUONG")}
          >
            {t("unitLuong")}
          </button>
        </div>
      </div>

      <div className="market-row">
        <div>
          <div className="market-name">{t("streetGoldName")}</div>
          <div className="market-meta">
            {lang === "vi"
              ? `Tự nhập · Chênh ${fmtCompact(spread)}`
              : `Pinned · Spread ${fmtCompact(spread)}`}
          </div>
        </div>
        <div>
          <div className="quote-col-label">{t("buyLabel")}</div>
          <div className="quote-col-val">{fmtNum(streetBuyChi * mult, lang)}</div>
        </div>
        <div>
          <div className="quote-col-label">{t("sellLabel")}</div>
          <div className="quote-col-val">{fmtNum(streetSellChi * mult, lang)}</div>
        </div>
        <div>
          <button
            type="button"
            className="btn btn-sm btn-secondary-dark"
            onClick={() => setEditing((v) => !v)}
          >
            {t("editQuote")}
          </button>
        </div>
      </div>

      {editing && (
        <form
          className="street-editor"
          onSubmit={(e) => {
            e.preventDefault();
            const b = Math.max(1_000_000, Number(buyDraft) || streetBuyChi);
            const s = Math.max(1_000_000, Number(sellDraft) || streetSellChi);
            onSaveQuote(b, s);
            setEditing(false);
          }}
        >
          <div>
            <label className="dark-input-label" htmlFor="streetBuyInput">
              {t("streetBuyInput")}
            </label>
            <input
              id="streetBuyInput"
              className="dark-input"
              type="number"
              step={10000}
              value={buyDraft}
              onChange={(e) => setBuyDraft(e.target.value)}
            />
          </div>
          <div>
            <label className="dark-input-label" htmlFor="streetSellInput">
              {t("streetSellInput")}
            </label>
            <input
              id="streetSellInput"
              className="dark-input"
              type="number"
              step={10000}
              value={sellDraft}
              onChange={(e) => setSellDraft(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ height: 44 }}>
            {t("saveBtn")}
          </button>
        </form>
      )}

      <div className="fx-strip">
        <label className="fx-field">
          <span className="fx-badge">{badgeLabel}</span>
          <input
            className="fx-input"
            type="text"
            inputMode="decimal"
            value={goldVal}
            onChange={(e) => handleGoldInput(e.target.value)}
            aria-label="Gold amount"
          />
        </label>

        <button
          type="button"
          className="fx-swap-btn"
          onClick={() => setLastEdited((p) => (p === "GOLD" ? "VND" : "GOLD"))}
          aria-label="Swap Gold and VND focus"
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
            aria-label="Gold VND amount"
          />
        </label>
      </div>

      <div className="mini-chart-wrap">
        <div className="mini-chart-header">
          <span>{t("gold7dTitle")}</span>
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-line" style={{ background: "var(--accent-yellow)" }} />
              <span>{t("streetGoldName")}</span>
            </span>
          </div>
        </div>
        <div className="chart-shell">
          <svg
            key={`${goldUnit}-${streetBuyChi}`}
            viewBox={`0 0 ${w} ${h}`}
            style={{ width: "100%", height: "auto", display: "block" }}
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <clipPath id="goldClip">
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
                  {(tk / 1_000_000).toFixed(1)}M
                </text>
              </g>
            ))}
            {data.map((d, i) =>
              i % 2 === 0 || i === data.length - 1 ? (
                <text
                  key={d.day}
                  x={xPos(i)}
                  y={h - 4}
                  textAnchor={i === data.length - 1 ? "end" : "middle"}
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
            {data.length > 0 && (
              <g clipPath="url(#goldClip)">
                <polygon
                  className="chart-area-anim"
                  points={areaPts}
                  fill="rgba(244, 176, 0, 0.10)"
                />
                <polyline
                  fill="none"
                  stroke="#f4b000"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pts}
                />
              </g>
            )}
            {data.map((d, i) => {
              const cx = xPos(i);
              const unitSuffix =
                lang === "vi"
                  ? goldUnit === "CHI"
                    ? "/chỉ"
                    : "/lượng"
                  : goldUnit === "CHI"
                    ? "/chi"
                    : "/tael";
              return (
                <g key={d.day}>
                  <circle
                    className="chart-dot-anim"
                    style={{ animationDelay: `${180 + i * 45}ms` }}
                    cx={cx}
                    cy={yPos(d.street)}
                    r="3.4"
                    fill="#f4b000"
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
                        <div><span style="color:#f4b000;">●</span> ${t("streetGoldName")}: <strong class="mono">${fmtVnd(d.street, lang)}</strong>${unitSuffix}</div>`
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
