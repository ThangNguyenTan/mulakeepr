import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { computeGoalPace } from "../../domain/finance";
import { fmtCompact, formatWithCommas, parseFormattedNumber } from "../../domain/format";
import type { SavingsGoal } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface SavingsGoalsCardProps {
  goals: SavingsGoal[];
  savingsVnd: number;
  streetGoldChi: number;
  todayIso: string;
  hideBalance?: boolean;
  onContribute: () => void;
  onSaveGoal: (goal: SavingsGoal) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

function formatDateDdMmYyyy(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function SavingsGoalsCard({
  goals,
  savingsVnd,
  streetGoldChi,
  todayIso,
  hideBalance = false,
  onContribute,
  onSaveGoal,
  onDeleteGoal,
}: SavingsGoalsCardProps) {
  const { lang, t } = useI18n();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [targetDraft, setTargetDraft] = useState("");
  const [savedDraft, setSavedDraft] = useState("");
  const [unitDraft, setUnitDraft] = useState<"VND" | "CHI">("VND");
  const [dateDraft, setDateDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const openNewEditor = () => {
    setEditingGoal(null);
    setNameDraft("");
    setTargetDraft("");
    setSavedDraft("0");
    setUnitDraft("VND");
    setDateDraft("");
    setEditorOpen(true);
  };

  const openEditEditor = (g: SavingsGoal) => {
    const allowDecimal = g.unit === "CHI";
    setEditingGoal(g);
    setNameDraft(lang === "vi" ? g.nameVi : g.nameEn);
    setTargetDraft(formatWithCommas(String(g.target), allowDecimal));
    setSavedDraft(formatWithCommas(String(g.saved), allowDecimal));
    setUnitDraft(g.unit);
    setDateDraft(g.targetDate ?? "");
    setEditorOpen(true);
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameDraft.trim();
    const targetNum = parseFormattedNumber(targetDraft);
    const savedNum = parseFormattedNumber(savedDraft || "0");
    if (!cleanName || !Number.isFinite(targetNum) || targetNum <= 0) return;

    setSaving(true);
    try {
      const nextGoal: SavingsGoal = editingGoal
        ? {
            ...editingGoal,
            nameEn: lang === "en" ? cleanName : editingGoal.nameEn,
            nameVi: lang === "vi" ? cleanName : editingGoal.nameVi,
            saved: Number.isFinite(savedNum) ? savedNum : editingGoal.saved,
            target: targetNum,
            unit: unitDraft,
            targetDate: dateDraft.trim() || undefined,
          }
        : {
            id: `g-${Date.now()}`,
            nameEn: cleanName,
            nameVi: cleanName,
            saved: Number.isFinite(savedNum) ? savedNum : 0,
            target: targetNum,
            unit: unitDraft,
            targetDate: dateDraft.trim() || undefined,
            createdAt: Date.now(),
          };
      await onSaveGoal(nextGoal);
      setEditorOpen(false);
      setEditingGoal(null);
    } finally {
      setSaving(false);
    }
  };

  const isLiveSyncedGoal = (id: string) => id === "g-emergency" || id === "g-gold";

  return (
    <section id="savingsSection" className="light-card" aria-labelledby="savingsHeading">
      <div className="card-header">
        <h2 id="savingsHeading" className="section-heading">
          {t("savingsGoals")}
        </h2>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" className="btn btn-sm btn-outline-light" onClick={openNewEditor}>
            {t("newGoalBtn")}
          </button>
          <button type="button" className="btn btn-sm btn-secondary-light" onClick={onContribute}>
            {t("contributeBtn")}
          </button>
        </div>
      </div>

      {editorOpen && (
        <form className="goal-editor" onSubmit={(e) => void handleSaveEditor(e)}>
          <div className="sumup-grid">
            <div className="form-field">
              <label htmlFor="goalNameInput">{t("goalNameLabel")}</label>
              <input
                id="goalNameInput"
                className="text-input"
                type="text"
                placeholder={lang === "vi" ? "Du lịch Đà Lạt..." : "Da Lat Trip..."}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="goalDateInput">{t("goalDateLabel")}</label>
              <input
                id="goalDateInput"
                className="text-input mono"
                type="date"
                value={dateDraft}
                onChange={(e) => setDateDraft(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="goalTargetInput">
                {t("goalTargetLabel")} ({unitDraft === "CHI" ? t("unitChi") : "VND"})
              </label>
              <input
                id="goalTargetInput"
                className="text-input mono"
                type="text"
                inputMode={unitDraft === "CHI" ? "decimal" : "numeric"}
                placeholder={unitDraft === "CHI" ? "5" : "10,000,000"}
                value={targetDraft}
                onChange={(e) =>
                  setTargetDraft(formatWithCommas(e.target.value, unitDraft === "CHI"))
                }
                required
              />
            </div>

            {(!editingGoal || !isLiveSyncedGoal(editingGoal.id)) ? (
              <div className="form-field">
                <label htmlFor="goalSavedInput">
                  {t("goalSavedLabel")} ({unitDraft === "CHI" ? t("unitChi") : "VND"})
                </label>
                <input
                  id="goalSavedInput"
                  className="text-input mono"
                  type="text"
                  inputMode={unitDraft === "CHI" ? "decimal" : "numeric"}
                  placeholder="0"
                  value={savedDraft}
                  onChange={(e) =>
                    setSavedDraft(formatWithCommas(e.target.value, unitDraft === "CHI"))
                  }
                />
              </div>
            ) : (
              <div className="form-field">
                <label>{t("typeLabel")}</label>
                <div className="segmented-light">
                  {(["VND", "CHI"] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      style={{ flex: 1 }}
                      className={unitDraft === u ? "active" : ""}
                      onClick={() => setUnitDraft(u)}
                    >
                      {u === "CHI" ? t("unitChi") : "VND"}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            {(!editingGoal || !isLiveSyncedGoal(editingGoal.id)) ? (
              <div className="segmented-light">
                {(["VND", "CHI"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    className={unitDraft === u ? "active" : ""}
                    onClick={() => setUnitDraft(u)}
                  >
                    {u === "CHI" ? t("unitChi") : "VND"}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={() => {
                  setEditorOpen(false);
                  setEditingGoal(null);
                }}
              >
                {t("cancelBtn")}
              </button>
              <button type="submit" className="btn btn-sm btn-primary" disabled={saving}>
                {t("saveBtn")}
              </button>
            </div>
          </div>
        </form>
      )}

      <div>
        {goals.length === 0 ? (
          <div className="empty-state">
            <div className="muted" style={{ fontSize: 13.5 }}>
              {t("noGoalsYet")}
            </div>
            <button type="button" className="btn btn-sm btn-secondary-light" onClick={openNewEditor}>
              {t("newGoalBtn")}
            </button>
          </div>
        ) : (
          goals.map((g) => {
          const name = lang === "vi" ? g.nameVi : g.nameEn;
          const liveSaved =
            g.id === "g-emergency"
              ? Math.max(0, savingsVnd)
              : g.id === "g-gold"
                ? Math.max(0, Number(streetGoldChi.toFixed(3)))
                : g.saved;
          const pct = Math.min(100, Math.round((liveSaved / Math.max(0.01, g.target)) * 100));
          const unitStr = lang === "vi" ? "chỉ" : "chi";
          const label =
            g.unit === "CHI"
              ? `${liveSaved} / ${g.target} ${unitStr}`
              : `${fmtCompact(liveSaved)} / ${fmtCompact(g.target)} ₫`;

          const pace = g.targetDate
            ? computeGoalPace(liveSaved, g.target, g.targetDate, todayIso)
            : null;

          return (
            <div key={g.id} className="goal-item">
              <div className="goal-top">
                <div style={{ minWidth: 0 }}>
                  <div className="goal-name">{name}</div>
                  <div className="goal-nums">{hideBalance ? "********" : label}</div>
                  {!hideBalance && pace && pace.remaining > 0 && g.targetDate && (
                    <div className="goal-pace">
                      {g.unit === "VND"
                        ? lang === "vi"
                          ? `Đến ${formatDateDdMmYyyy(g.targetDate)} · ~${fmtCompact(pace.perMonth)} ₫/tháng (~${fmtCompact(pace.perWeek)}/tuần)`
                          : `By ${formatDateDdMmYyyy(g.targetDate)} · ~${fmtCompact(pace.perMonth)} ₫/mo (~${fmtCompact(pace.perWeek)}/wk)`
                        : lang === "vi"
                          ? `Đến ${formatDateDdMmYyyy(g.targetDate)} · ~${(pace.remaining / Math.max(1, pace.daysLeft / 30.4375)).toFixed(2)} chỉ/tháng`
                          : `By ${formatDateDdMmYyyy(g.targetDate)} · ~${(pace.remaining / Math.max(1, pace.daysLeft / 30.4375)).toFixed(2)} chi/mo`}
                    </div>
                  )}
                </div>

                <div className="goal-actions-inline">
                  <span className="mono" style={{ fontSize: 14, marginRight: 2 }}>
                    {pct}%
                  </span>
                  <button
                    type="button"
                    className="row-action-btn"
                    onClick={() => openEditEditor(g)}
                    title={lang === "vi" ? "Sửa mục tiêu" : "Edit goal"}
                    aria-label="Edit goal"
                  >
                    <Pencil size={13} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                  {g.id !== "g-emergency" && (
                    <button
                      type="button"
                      className="row-action-btn"
                      onClick={() => void onDeleteGoal(g.id)}
                      title={lang === "vi" ? "Xóa mục tiêu" : "Delete goal"}
                      aria-label="Delete goal"
                    >
                      <Trash2 size={13} strokeWidth={1.7} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="bullet-track light">
                <div className="bullet-fill" style={{ width: `${pct}%` }} />
              </div>

              {!isLiveSyncedGoal(g.id) && g.unit === "VND" && liveSaved < g.target && (
                <div className="goal-quick-topups">
                  {[500_000, 1_000_000].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      className="quick-chip"
                      onClick={() =>
                        void onSaveGoal({
                          ...g,
                          saved: Math.min(g.target, g.saved + inc),
                        })
                      }
                    >
                      +{inc >= 1_000_000 ? "1M" : `${inc / 1000}k`}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })
        )}
      </div>
    </section>
  );
}
