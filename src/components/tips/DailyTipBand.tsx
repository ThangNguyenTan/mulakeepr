import { useState } from "react";
import { fmtCompact } from "../../domain/format";
import { DAILY_TIPS, selectDailyTip } from "../../domain/tips";
import type { CustomTip } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface DailyTipBandProps {
  todayIso: string;
  streak: number;
  safeDailyPace: number;
  hasBudget?: boolean;
  savedTipIds: string[];
  customTips: CustomTip[];
  hideBalance?: boolean;
  onMarkDone: () => void;
  onToggleSaveTip: (tipId: string) => void;
}

export function DailyTipBand({
  todayIso,
  streak,
  safeDailyPace,
  hasBudget = true,
  savedTipIds,
  customTips,
  hideBalance = false,
  onMarkDone,
  onToggleSaveTip,
}: DailyTipBandProps) {
  const { lang, t } = useI18n();
  const allTips = [
    ...DAILY_TIPS,
    ...customTips.map((ct) => ({
      id: ct.id,
      yieldText: ct.yieldText,
      timeEn: ct.timeText,
      timeVi: ct.timeText,
      en: { title: ct.titleEn, steps: ct.stepsEn },
      vi: { title: ct.titleVi, steps: ct.stepsVi },
    })),
  ];

  const defaultTip = selectDailyTip(todayIso, allTips);
  const [offset, setOffset] = useState(0);
  const baseIdx = Math.max(0, allTips.findIndex((x) => x.id === defaultTip.id));
  const activeTip = allTips[(baseIdx + offset) % allTips.length];
  const content = activeTip[lang];
  const isSaved = savedTipIds.includes(activeTip.id);

  return (
    <section id="dailyTipSection" className="soft-band" aria-labelledby="tipHeading">
      <div className="container">
        <article className="tip-card">
          <div className="tip-meta-bar">
            <div className="tip-badges">
              <span className="badge-light">{t("dailyTipBadge")}</span>
              <span className="mono muted" style={{ fontSize: 13 }}>
                {todayIso}
              </span>
              <span className="badge-light">
                {lang === "vi" ? `Chuỗi ${streak} ngày` : `${streak}-day streak`}
              </span>
            </div>
            <span className="mono up" style={{ fontSize: 13 }}>
              {hideBalance
                ? lang === "vi"
                  ? "Còn ******** ₫/ngày"
                  : "******** ₫/day left"
                : !hasBudget
                  ? t("noBudgetSet")
                  : lang === "vi"
                    ? `Còn ${fmtCompact(safeDailyPace)} ₫/ngày`
                    : `${fmtCompact(safeDailyPace)} ₫/day left`}
            </span>
          </div>

          <div className="tip-grid">
            <div>
              <h2 id="tipHeading" className="tip-headline">
                {content.title}
              </h2>
              <div className="tip-metrics">
                <span>
                  {t("estYield")}: <strong>{activeTip.yieldText}</strong>
                </span>
                <span>
                  {t("timeNeeded")}:{" "}
                  <strong>{lang === "vi" ? activeTip.timeVi : activeTip.timeEn}</strong>
                </span>
              </div>
              <ol className="tip-steps">
                {content.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="tip-actions">
              <button type="button" className="btn btn-primary" onClick={onMarkDone}>
                {t("markDoneBtn")}
              </button>
              <div className="tip-actions-row">
                <button
                  type="button"
                  className="btn btn-outline-light"
                  onClick={() => onToggleSaveTip(activeTip.id)}
                >
                  {isSaved ? t("savedTipBtn") : t("saveTipBtn")}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary-light"
                  onClick={() => setOffset((n) => n + 1)}
                >
                  {t("nextTipBtn")}
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
