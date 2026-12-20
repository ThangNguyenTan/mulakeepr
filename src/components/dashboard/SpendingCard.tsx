import { fmtCompact } from "../../domain/format";
import type { ExpenseCategory } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface SpendingCardProps {
  categories: Array<{ category: ExpenseCategory; amount: number; pct: number }>;
  hideBalance?: boolean;
}

const CAT_LABELS: Record<ExpenseCategory, { en: string; vi: string }> = {
  "Food & Dining": { en: "Food & Dining", vi: "Ăn uống" },
  "Housing & Bills": { en: "Housing & Bills", vi: "Nhà cửa & Hóa đơn" },
  Transport: { en: "Transport", vi: "Di chuyển" },
  Shopping: { en: "Shopping", vi: "Mua sắm" },
  Health: { en: "Health", vi: "Sức khỏe" },
  Other: { en: "Other", vi: "Khác" },
};

export function SpendingCard({ categories, hideBalance = false }: SpendingCardProps) {
  const { lang, t } = useI18n();
  const max = Math.max(1, ...categories.map((c) => c.amount));

  return (
    <section className="light-card" aria-labelledby="spendingHeading">
      <div className="card-header">
        <h2 id="spendingHeading" className="section-heading">
          {t("spendingBreakdown")}
        </h2>
        <span className="mono muted" style={{ fontSize: 13 }}>
          {t("top5Other")}
        </span>
      </div>

      {categories.length === 0 ? (
        <div className="muted" style={{ fontSize: 14 }}>
          {lang === "vi" ? "Chưa có chi tiêu tháng này." : "No expenses recorded this month."}
        </div>
      ) : (
        <div className="cat-list">
          {categories.map((c, idx) => {
            const width = (c.amount / max) * 100;
            const name = CAT_LABELS[c.category][lang];
            return (
              <div key={c.category} className="cat-row">
                <span className="cat-name">{name}</span>
                <div className="cat-bar-track">
                  <div
                    className={`cat-bar-fill ${idx === 0 ? "lead" : ""}`}
                    style={{ width: `${width.toFixed(1)}%`, animationDelay: `${idx * 45}ms` }}
                  />
                </div>
                <span className="cat-amount">
                  {hideBalance ? (
                    "******** ₫"
                  ) : (
                    <>
                      {fmtCompact(c.amount)} ₫<span className="cat-pct">{c.pct}%</span>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
