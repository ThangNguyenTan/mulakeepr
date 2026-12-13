import { fmtCompact } from "../../domain/format";
import type { SavingsGoal } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface SavingsGoalsCardProps {
  goals: SavingsGoal[];
  onContribute: () => void;
}

export function SavingsGoalsCard({ goals, onContribute }: SavingsGoalsCardProps) {
  const { lang, t } = useI18n();

  return (
    <section id="savingsSection" className="light-card" aria-labelledby="savingsHeading">
      <div className="card-header">
        <h2 id="savingsHeading" className="section-heading">
          {t("savingsGoals")}
        </h2>
        <button type="button" className="btn btn-sm btn-secondary-light" onClick={onContribute}>
          {t("contributeBtn")}
        </button>
      </div>

      <div>
        {goals.map((g) => {
          const name = lang === "vi" ? g.nameVi : g.nameEn;
          const pct = Math.min(100, Math.round((g.saved / Math.max(0.01, g.target)) * 100));
          const unitStr = lang === "vi" ? "chỉ" : "chi";
          const label =
            g.unit === "CHI"
              ? `${g.saved} / ${g.target} ${unitStr}`
              : `${fmtCompact(g.saved)} / ${fmtCompact(g.target)} ₫`;

          return (
            <div key={g.id} className="goal-item">
              <div className="goal-top">
                <div>
                  <div className="goal-name">{name}</div>
                  <div className="goal-nums">{label}</div>
                </div>
                <span className="mono" style={{ fontSize: 14 }}>
                  {pct}%
                </span>
              </div>
              <div className="bullet-track light">
                <div className="bullet-fill" style={{ width: `${pct}%` }} />
                <div className="bullet-target" style={{ left: "92%" }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
