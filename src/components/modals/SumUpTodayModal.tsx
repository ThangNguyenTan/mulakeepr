import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { summarizeDay } from "../../domain/finance";
import { fmtVnd } from "../../domain/format";
import { useI18n } from "../../i18n/I18nContext";

interface SumUpTodayModalProps {
  open: boolean;
  currentLiquidVnd: number;
  spentMonth: number;
  savedMonth: number;
  monthlyBudget: number;
  safeDailyPace: number;
  daysLeft: number;
  goldValVnd: number;
  currentNetWorthVnd: number;
  onClose: () => void;
  onApplySumUp: (payload: {
    food: number;
    transport: number;
    other: number;
    savedToday: number;
    incomeToday: number;
    liquidReconciled: number;
    note: string;
    verdictEn: string;
    verdictVi: string;
  }) => Promise<void>;
}

export function SumUpTodayModal({
  open,
  currentLiquidVnd,
  spentMonth,
  savedMonth,
  monthlyBudget,
  safeDailyPace,
  daysLeft,
  goldValVnd,
  currentNetWorthVnd,
  onClose,
  onApplySumUp,
}: SumUpTodayModalProps) {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<"input" | "result">("input");
  const [food, setFood] = useState("145000");
  const [transport, setTransport] = useState("40000");
  const [other, setOther] = useState("0");
  const [savedToday, setSavedToday] = useState("200000");
  const [incomeToday, setIncomeToday] = useState("0");
  const [liquid, setLiquid] = useState(String(Math.round(currentLiquidVnd)));
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setStep("input");
      setLiquid(String(Math.round(currentLiquidVnd)));
    }
  }, [open, currentLiquidVnd]);

  if (!open) return null;

  const nFood = Number(food) || 0;
  const nTransport = Number(transport) || 0;
  const nOther = Number(other) || 0;
  const nSaved = Number(savedToday) || 0;
  const nIncome = Number(incomeToday) || 0;
  const nLiquid = Number(liquid) || 0;
  const spentToday = nFood + nTransport + nOther;

  const summary = summarizeDay({
    spentToday,
    savedToday: nSaved,
    safePaceBefore: safeDailyPace,
    spentMonthAfter: spentMonth + spentToday,
    monthlyBudget,
    daysLeftAfter: Math.max(1, daysLeft - 1),
    goldValVnd,
    lang,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onApplySumUp({
      food: nFood,
      transport: nTransport,
      other: nOther,
      savedToday: nSaved,
      incomeToday: nIncome,
      liquidReconciled: nLiquid,
      note: note.trim(),
      verdictEn: summary.verdictEn,
      verdictVi: summary.verdictVi,
    });
    setStep("result");
  };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside className="sheet" aria-label={t("sumUpTitle")}>
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{t("sumUpTitle")}</h2>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              {t("sumUpSub")}
            </div>
          </div>
          <button type="button" className="icon-btn-light" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div className="sheet-body">
          {step === "input" ? (
            <form
              id="sumUpForm"
              onSubmit={(e) => void handleSubmit(e)}
              style={{ display: "flex", flexDirection: "column", gap: 16 }}
            >
              <div
                className="sumup-stat"
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
              >
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--body)" }}>
                  {t("suTotalSpentLabel")}
                </span>
                <span className="mono" style={{ fontSize: 18 }}>
                  {fmtVnd(spentToday, lang)}
                </span>
              </div>

              <div className="sumup-grid">
                <div className="form-field">
                  <label htmlFor="suFood">{t("catFood")}</label>
                  <input
                    id="suFood"
                    className="text-input mono"
                    type="number"
                    min={0}
                    step={1000}
                    value={food}
                    onChange={(e) => setFood(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="suTransport">{t("catTransport")}</label>
                  <input
                    id="suTransport"
                    className="text-input mono"
                    type="number"
                    min={0}
                    step={1000}
                    value={transport}
                    onChange={(e) => setTransport(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="suOther">{t("suOtherSpend")}</label>
                  <input
                    id="suOther"
                    className="text-input mono"
                    type="number"
                    min={0}
                    step={1000}
                    value={other}
                    onChange={(e) => setOther(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="suSaved">{t("suSavedToday")}</label>
                  <input
                    id="suSaved"
                    className="text-input mono"
                    type="number"
                    min={0}
                    step={1000}
                    value={savedToday}
                    onChange={(e) => setSavedToday(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="suIncome">{t("suIncomeToday")}</label>
                  <input
                    id="suIncome"
                    className="text-input mono"
                    type="number"
                    min={0}
                    step={1000}
                    value={incomeToday}
                    onChange={(e) => setIncomeToday(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="suLiquid">{t("suLiquidCheck")}</label>
                  <input
                    id="suLiquid"
                    className="text-input mono"
                    type="number"
                    min={0}
                    step={10000}
                    value={liquid}
                    onChange={(e) => setLiquid(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="suNote">{t("suNoteLabel")}</label>
                <input
                  id="suNote"
                  className="text-input"
                  type="text"
                  placeholder={t("suNotePlaceholder")}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </form>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div
                style={{
                  padding: 16,
                  borderRadius: 16,
                  border: "1px solid var(--hairline)",
                  background: "var(--surface-soft)",
                }}
              >
                <div className="badge-light" style={{ marginBottom: 10 }}>
                  {t("suVerdictBadge")}
                </div>
                <div style={{ fontSize: 19, fontWeight: 400, letterSpacing: -0.3, lineHeight: 1.3 }}>
                  {lang === "vi" ? summary.verdictVi : summary.verdictEn}
                </div>
              </div>

              <div className="sumup-stat-grid">
                <div className="sumup-stat">
                  <div className="sumup-stat-label">{t("suStatSpent")}</div>
                  <div className={`sumup-stat-val ${summary.underPace ? "up" : "down"}`}>
                    {fmtVnd(spentToday, lang)}
                  </div>
                </div>
                <div className="sumup-stat">
                  <div className="sumup-stat-label">{t("suStatSaved")}</div>
                  <div className="sumup-stat-val up">{fmtVnd(nSaved, lang)}</div>
                </div>
                <div className="sumup-stat">
                  <div className="sumup-stat-label">{t("suStatNw")}</div>
                  <div className="sumup-stat-val">{fmtVnd(currentNetWorthVnd, lang)}</div>
                </div>
                <div className="sumup-stat">
                  <div className="sumup-stat-label">{t("suStatPace")}</div>
                  <div className="sumup-stat-val">{fmtVnd(summary.newPace, lang)}/d</div>
                </div>
              </div>

              <div style={{ borderTop: "1px solid var(--hairline-soft)", paddingTop: 14 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--muted)",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    marginBottom: 10,
                  }}
                >
                  {t("suSituationHeading")}
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    fontSize: 14,
                    color: "var(--body)",
                  }}
                >
                  {lang === "vi" ? (
                    <>
                      <li>
                        Chi tiêu tháng hiện đạt{" "}
                        <strong className="mono">{fmtVnd(spentMonth, "vi")}</strong> (
                        <span className="mono">{summary.budgetPct}%</span> ngân sách).
                      </li>
                      <li>
                        Tổng tiết kiệm tháng này:{" "}
                        <strong className="mono">{fmtVnd(savedMonth, "vi")}</strong> · Vàng chợ đen:{" "}
                        <strong className="mono">{fmtVnd(goldValVnd, "vi")}</strong>.
                      </li>
                    </>
                  ) : (
                    <>
                      <li>
                        Monthly spending is now{" "}
                        <strong className="mono">{fmtVnd(spentMonth, "en")}</strong> (
                        <span className="mono">{summary.budgetPct}%</span> of budget).
                      </li>
                      <li>
                        Monthly savings reached{" "}
                        <strong className="mono">{fmtVnd(savedMonth, "en")}</strong> · Street Gold:{" "}
                        <strong className="mono">{fmtVnd(goldValVnd, "en")}</strong>.
                      </li>
                    </>
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>

        <div className="sheet-footer">
          {step === "input" ? (
            <button
              type="submit"
              form="sumUpForm"
              className="btn btn-primary"
              style={{ width: "100%", height: 48 }}
            >
              {t("suSubmitBtn")}
            </button>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary-light"
                onClick={() => setStep("input")}
              >
                {t("suEditBtn")}
              </button>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                {t("suDoneBtn")}
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
