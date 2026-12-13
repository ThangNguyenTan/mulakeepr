import { X } from "lucide-react";
import { useState } from "react";
import { useI18n } from "../../i18n/I18nContext";

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onLoadDemo: () => Promise<void>;
  onFinishSetup: (data: {
    acbBalance: number;
    cashBalance: number;
    cakeDebt: number;
    vpbankDebt: number;
    savingsBalance: number;
    streetGoldChi: number;
    streetGoldCostVnd: number;
    usdHeld: number;
    monthlyBudget: number;
    monthlySavingsTarget: number;
  }) => Promise<void>;
}

export function OnboardingModal({
  open,
  onClose,
  onLoadDemo,
  onFinishSetup,
}: OnboardingModalProps) {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [acb, setAcb] = useState("20000000");
  const [cash, setCash] = useState("2000000");
  const [cakeDebt, setCakeDebt] = useState("0");
  const [vpbankDebt, setVpbankDebt] = useState("0");
  const [savings, setSavings] = useState("30000000");
  const [goldChi, setGoldChi] = useState("2");
  const [goldCost, setGoldCost] = useState("25000000");
  const [usdHeld, setUsdHeld] = useState("100");
  const [budget, setBudget] = useState("15000000");
  const [saveTarget, setSaveTarget] = useState("10000000");

  if (!open) return null;

  const submit = async () => {
    await onFinishSetup({
      acbBalance: Number(acb) || 0,
      cashBalance: Number(cash) || 0,
      cakeDebt: Number(cakeDebt) || 0,
      vpbankDebt: Number(vpbankDebt) || 0,
      savingsBalance: Number(savings) || 0,
      streetGoldChi: Number(goldChi) || 0,
      streetGoldCostVnd: Number(goldCost) || 0,
      usdHeld: Number(usdHeld) || 0,
      monthlyBudget: Number(budget) || 15_000_000,
      monthlySavingsTarget: Number(saveTarget) || 10_000_000,
    });
    onClose();
  };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside className="sheet" aria-label={t("onboardingTitle")}>
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{t("onboardingTitle")}</h2>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              {t("onboardingSub")} · {step}/3
            </div>
          </div>
          <button type="button" className="icon-btn-light" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div className="sheet-body">
          {step === 1 && (
            <div className="sumup-grid">
              <div className="form-field">
                <label>ACB (VND)</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={acb}
                  onChange={(e) => setAcb(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>{t("walletCash")} (VND)</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={cash}
                  onChange={(e) => setCash(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>{t("walletCake")} {lang === "vi" ? "dư nợ" : "debt"} (VND)</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={cakeDebt}
                  onChange={(e) => setCakeDebt(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>{t("walletVpbank")} {lang === "vi" ? "dư nợ" : "debt"} (VND)</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={vpbankDebt}
                  onChange={(e) => setVpbankDebt(e.target.value)}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="sumup-grid">
              <div className="form-field">
                <label>{t("savingsLabel")} (VND)</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={savings}
                  onChange={(e) => setSavings(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>{t("streetGoldName")} ({t("unitChi")})</label>
                <input
                  className="text-input mono"
                  type="number"
                  step="0.1"
                  value={goldChi}
                  onChange={(e) => setGoldChi(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>{lang === "vi" ? "Giá vốn vàng (VND)" : "Gold Cost Basis (VND)"}</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={goldCost}
                  onChange={(e) => setGoldCost(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>{t("walletUsd")} ($)</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={usdHeld}
                  onChange={(e) => setUsdHeld(e.target.value)}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="sumup-grid">
              <div className="form-field">
                <label>{lang === "vi" ? "Ngân sách chi / tháng" : "Monthly Budget (VND)"}</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label>{lang === "vi" ? "Mục tiêu tiết kiệm / tháng" : "Monthly Savings Target"}</label>
                <input
                  className="text-input mono"
                  type="number"
                  value={saveTarget}
                  onChange={(e) => setSaveTarget(e.target.value)}
                />
              </div>
            </div>
          )}

          <div
            style={{
              paddingTop: 12,
              borderTop: "1px solid var(--hairline-soft)",
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <button
              type="button"
              className="btn btn-sm btn-secondary-light"
              onClick={() => {
                void onLoadDemo().then(onClose);
              }}
            >
              {t("loadDemoBtn")}
            </button>
            <button type="button" className="btn btn-sm btn-outline-light" onClick={onClose}>
              {t("skipBtn")}
            </button>
          </div>
        </div>

        <div className="sheet-footer">
          <div style={{ display: "grid", gridTemplateColumns: step > 1 ? "1fr 1fr" : "1fr", gap: 10 }}>
            {step > 1 && (
              <button
                type="button"
                className="btn btn-secondary-light"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                {t("backBtn")}
              </button>
            )}
            {step < 3 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              >
                {t("nextBtn")}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => void submit()}>
                {t("finishSetupBtn")}
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
