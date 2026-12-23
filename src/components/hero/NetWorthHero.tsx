import {
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Info,
  RotateCcw,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { MonthlyStats, NetWorthSummary } from "../../domain/finance";
import { fmtCompact, fmtVnd } from "../../domain/format";
import {
  formatCycleRange,
  formatStatementMonthLabel,
  shiftStatementMonth,
} from "../../domain/statementCycle";
import { useI18n } from "../../i18n/I18nContext";

interface NetWorthHeroProps {
  nw: NetWorthSummary;
  stats: MonthlyStats;
  nwUnit: "VND" | "USD" | "CHI";
  onChangeNwUnit: (unit: "VND" | "USD" | "CHI") => void;
  hideBalance: boolean;
  activeUsdRate: number;
  streetBuyChi: number;
  monthlyBudget: number;
  monthlySavingsTarget: number;
  todayIso?: string;
  activeCycleMonth?: string;
  currentCycleMonth?: string;
  onChangeCycleMonth?: (month: string) => void;
  onResetToCurrentCycle?: () => void;
  onLogEntry: () => void;
  onTransferSavings: () => void;
  onSumUpToday: () => void;
}

export function NetWorthHero({
  nw,
  stats,
  nwUnit,
  onChangeNwUnit,
  hideBalance,
  activeUsdRate,
  streetBuyChi,
  monthlyBudget,
  monthlySavingsTarget,
  todayIso,
  activeCycleMonth,
  currentCycleMonth,
  onChangeCycleMonth,
  onResetToCurrentCycle,
  onLogEntry,
  onTransferSavings,
  onSumUpToday,
}: NetWorthHeroProps) {
  const { lang, t } = useI18n();
  const [openTip, setOpenTip] = useState<"spent" | "saved" | "pace" | null>(null);

  useEffect(() => {
    if (!openTip) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenTip(null);
    };
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement)?.closest?.(".tooltip-trigger")) {
        setOpenTip(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("click", onClick);
    };
  }, [openTip]);

  const renderNetWorth = () => {
    if (hideBalance) {
      if (nwUnit === "VND") return "******** ₫";
      if (nwUnit === "USD") return "$******";
      return `**** ${lang === "vi" ? "chỉ" : "chi"}`;
    }
    if (nwUnit === "VND") return fmtVnd(nw.totalVnd, lang);
    if (nwUnit === "USD") {
      return `$${Math.round(nw.totalVnd / Math.max(1, activeUsdRate)).toLocaleString("en-US")}`;
    }
    return `${(nw.totalVnd / Math.max(1, streetBuyChi)).toFixed(2)} ${lang === "vi" ? "chỉ" : "chi"}`;
  };

  const hasBudget = monthlyBudget > 0;
  const spentPct = hasBudget
    ? Math.min(100, (stats.spentMonth / Math.max(1, monthlyBudget)) * 100)
    : 0;
  const savedPct = Math.min(100, (stats.savedMonth / Math.max(1, monthlySavingsTarget)) * 100);

  const effTodayIso = todayIso ?? new Date().toISOString().slice(0, 10);
  const startMs = Date.parse(`${stats.periodStartIso}T00:00:00Z`);
  const endMs = Date.parse(`${stats.periodEndIso}T00:00:00Z`);
  const todayMs = Date.parse(`${effTodayIso}T00:00:00Z`);
  const totalCycleDays =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1)
      : 30;
  const elapsedDays =
    Number.isFinite(startMs) && Number.isFinite(todayMs)
      ? Math.max(0, Math.min(totalCycleDays, Math.round((todayMs - startMs) / 86_400_000) + 1))
      : 0;
  const cycleStatus: "closed" | "active" | "upcoming" =
    activeCycleMonth && currentCycleMonth
      ? activeCycleMonth < currentCycleMonth
        ? "closed"
        : activeCycleMonth > currentCycleMonth
          ? "upcoming"
          : "active"
      : "active";
  const cycleElapsedPct =
    cycleStatus === "closed"
      ? 100
      : cycleStatus === "upcoming"
        ? 0
        : Math.round((elapsedDays / totalCycleDays) * 100);

  const baseDailyAllowance = hasBudget ? monthlyBudget / totalCycleDays : 0;
  const isClosedCycle = cycleStatus === "closed" || stats.daysLeft === 0;
  const pacePct =
    hasBudget && !isClosedCycle
      ? Math.min(100, Math.round((stats.safeDailyPace / Math.max(1, baseDailyAllowance)) * 100))
      : 0;
  const cycleStatusLabel =
    cycleStatus === "closed"
      ? t("cycleStatusClosed")
      : cycleStatus === "upcoming"
        ? t("cycleStatusUpcoming")
        : t("cycleStatusActive");

  const cycleStr = formatCycleRange(stats.periodStartIso, stats.periodEndIso, lang);

  return (
    <section className="hero-top">
      <div className="hero-overview">
        <div className="hero-overview-main">
          <div className="networth-header">
            <span className="hero-label">{t("currentMoney")}</span>
            <div className="segmented-dark" role="group" aria-label="Net worth unit">
              {(["VND", "USD", "CHI"] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  className={nwUnit === unit ? "active" : ""}
                  onClick={() => onChangeNwUnit(unit)}
                >
                  {unit === "CHI" ? t("unitChi") : unit}
                </button>
              ))}
            </div>
          </div>

          <h1 className="networth-value">{renderNetWorth()}</h1>

          <div className="networth-breakdown">
            <span>
              {t("liquidLabel")} <strong>{hideBalance ? "***" : fmtCompact(nw.liquidVnd)}</strong>
            </span>
            <span>·</span>
            <span>
              {t("savingsLabel")} <strong>{hideBalance ? "***" : fmtCompact(nw.savingsVnd)}</strong>
            </span>
            <span>·</span>
            <span>
              {t("goldLabel")}{" "}
              <strong>
                {hideBalance
                  ? "***"
                  : `${nw.streetGoldChi.toLocaleString("en-US", {
                      maximumFractionDigits: 3,
                    })} ${lang === "vi" ? "chỉ" : "chi"}`}
              </strong>
            </span>
            <span>·</span>
            <span>
              {t("usdLabel")}{" "}
              <strong>
                {hideBalance
                  ? "***"
                  : `$${nw.usdHeld.toLocaleString("en-US", {
                      maximumFractionDigits: 2,
                    })}`}
              </strong>
            </span>
          </div>
        </div>

        <div className="hero-ctas">
          <button type="button" className="btn btn-primary" onClick={onLogEntry}>
            {t("logEntryCta")}
          </button>
          <button type="button" className="btn btn-secondary-dark" onClick={onTransferSavings}>
            {t("transferCta")}
          </button>
          <button type="button" className="btn btn-secondary-dark" onClick={onSumUpToday}>
            <CheckSquare size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>{t("sumUpTodayBtn")}</span>
          </button>
        </div>
      </div>

      <div className="cycle-panel">
        {activeCycleMonth && onChangeCycleMonth && (
          <div className="cycle-bar" role="region" aria-label={t("cycleLabel")}>
            <div className="cycle-bar-left">
              <Calendar size={15} strokeWidth={1.7} className="muted" aria-hidden="true" />
              <span className="cycle-bar-title">{t("cycleLabel")}</span>
              <span className={`cycle-status-badge is-${cycleStatus}`}>
                {cycleStatusLabel}
              </span>
              <span className="mono muted cycle-bar-range">{cycleStr}</span>
            </div>

            <div className="cycle-bar-right">
              <div className="month-stepper" role="group" aria-label={t("cycleLabel")}>
                <button
                  type="button"
                  className="month-step-btn"
                  aria-label="Previous settlement cycle"
                  onClick={() => onChangeCycleMonth(shiftStatementMonth(activeCycleMonth, -1))}
                >
                  <ChevronLeft size={15} strokeWidth={1.8} aria-hidden="true" />
                </button>
                <span className="month-step-label">
                  {formatStatementMonthLabel(activeCycleMonth, lang)}
                </span>
                <button
                  type="button"
                  className="month-step-btn"
                  aria-label="Next settlement cycle"
                  onClick={() => onChangeCycleMonth(shiftStatementMonth(activeCycleMonth, 1))}
                >
                  <ChevronRight size={15} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>

              {currentCycleMonth && activeCycleMonth !== currentCycleMonth && onResetToCurrentCycle && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  onClick={onResetToCurrentCycle}
                >
                  <RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />
                  <span>{t("cycleBackToCurrent")}</span>
                </button>
              )}

              {cycleStatus !== "closed" && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary-light"
                  onClick={() => onChangeCycleMonth(shiftStatementMonth(activeCycleMonth, 1))}
                >
                  + {t("cycleStartNew")}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="kpi-stack">
        <div className="kpi-tile">
          <div className="kpi-head">
            <span className="kpi-title">{t("spentMonth")}</span>
            <button
              type="button"
              className={`tooltip-trigger ${openTip === "spent" ? "is-open" : ""}`}
              aria-label={t("spentMonth")}
              aria-expanded={openTip === "spent"}
              onClick={() => setOpenTip((cur) => (cur === "spent" ? null : "spent"))}
            >
              <Info size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="tooltip-box">{t("spentTooltip")}</span>
            </button>
          </div>
          <div className="kpi-num">
            {hideBalance ? "******** ₫" : fmtVnd(stats.spentMonth, lang)}
          </div>
          <div className="kpi-delta dark-muted">
            <span>
              {!hasBudget
                ? t("noBudgetSet")
                : hideBalance
                  ? "*** / ***"
                  : `${Math.round(spentPct)}% / ${fmtCompact(monthlyBudget)}`}
            </span>
            <span className="kpi-meta-secondary">{cycleStr}</span>
          </div>
          <div className="bullet-track">
            <div className="bullet-fill" style={{ width: `${spentPct.toFixed(1)}%` }} />
            {hasBudget && (
              <div
                className="bullet-target"
                style={{ left: `${cycleElapsedPct}%` }}
                title={`${cycleElapsedPct}%`}
              />
            )}
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-head">
            <span className="kpi-title">{t("savedMonth")}</span>
            <button
              type="button"
              className={`tooltip-trigger ${openTip === "saved" ? "is-open" : ""}`}
              aria-label={t("savedMonth")}
              aria-expanded={openTip === "saved"}
              onClick={() => setOpenTip((cur) => (cur === "saved" ? null : "saved"))}
            >
              <Info size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="tooltip-box">{t("savedTooltip")}</span>
            </button>
          </div>
          <div className="kpi-num">
            {hideBalance ? "******** ₫" : fmtVnd(stats.savedMonth, lang)}
          </div>
          <div className="kpi-delta">
            {stats.incomeMonth > 0 ? (
              <>
                <span className={hideBalance ? "dark-muted" : "up"}>
                  {hideBalance ? "*** %" : `${stats.savingsRatePct}% ${t("rateWord")}`}
                </span>
                <span className="kpi-meta-secondary">
                  {hideBalance
                    ? "*** / ***"
                    : `${Math.round(savedPct)}% / ${fmtCompact(monthlySavingsTarget)}`}
                </span>
              </>
            ) : (
              <>
                <span className="dark-muted">
                  {hideBalance
                    ? "*** / ***"
                    : `${Math.round(savedPct)}% / ${fmtCompact(monthlySavingsTarget)}`}
                </span>
                <span className="kpi-meta-secondary">
                  {lang === "vi" ? "Mục tiêu tháng" : "Monthly target"}
                </span>
              </>
            )}
          </div>
          <div className="bullet-track">
            <div className="bullet-fill" style={{ width: `${savedPct.toFixed(1)}%` }} />
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-head">
            <span className="kpi-title">{t("safePace")}</span>
            <button
              type="button"
              className={`tooltip-trigger ${openTip === "pace" ? "is-open" : ""}`}
              aria-label={t("safePace")}
              aria-expanded={openTip === "pace"}
              onClick={() => setOpenTip((cur) => (cur === "pace" ? null : "pace"))}
            >
              <Info size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="tooltip-box">{t("paceTooltip")}</span>
            </button>
          </div>
          <div className="kpi-num">
            {hideBalance
              ? "******** ₫"
              : hasBudget && !isClosedCycle
                ? fmtVnd(stats.safeDailyPace, lang)
                : "-"}
          </div>
          <div className="kpi-delta dark-muted">
            <span>
              {!hasBudget
                ? t("noBudgetSet")
                : isClosedCycle
                  ? t("cycleClosedWord")
                  : `${stats.daysLeft}d ${t("leftWord")}`}
            </span>
            {hasBudget && !isClosedCycle && (
              <span className="kpi-meta-secondary">
                {hideBalance
                  ? "*** /d"
                  : `${fmtCompact(Math.round(baseDailyAllowance))}/d ${lang === "vi" ? "TB" : "avg"}`}
              </span>
            )}
          </div>
          <div className="bullet-track">
            <div
              className="bullet-fill neutral"
              style={{ width: `${pacePct}%` }}
            />
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
