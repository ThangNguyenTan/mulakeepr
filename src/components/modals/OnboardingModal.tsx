import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fmtVnd, formatWithCommas, parseFormattedNumber } from "../../domain/format";
import type { Wallet } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface OnboardingModalProps {
  open: boolean;
  wallets: Wallet[];
  streetBuyChi: number;
  activeUsdRate: number;
  monthlyBudget: number;
  monthlySavingsTarget: number;
  onClose: () => void;
  onLoadDemo: () => Promise<boolean>;
  onFinishSetup: (data: {
    acbBalance: number;
    cashBalance: number;
    cakeDebt: number;
    vpbankDebt: number;
    savingsBalance: number;
    streetGoldChi: number;
    streetGoldCostVnd: number;
    streetBuyChi: number;
    usdHeld: number;
    monthlyBudget: number;
    monthlySavingsTarget: number;
    goldGoalChi: number;
  }) => Promise<void>;
}

function toNum(raw: string): number {
  const n = parseFormattedNumber(raw);
  return Number.isFinite(n) ? n : 0;
}

function formatInitial(val: number | undefined, allowDecimal: boolean): string {
  if (!val || val <= 0) return "";
  return formatWithCommas(String(val), allowDecimal);
}

export function OnboardingModal({
  open,
  wallets,
  streetBuyChi,
  activeUsdRate,
  monthlyBudget,
  monthlySavingsTarget,
  onClose,
  onLoadDemo,
  onFinishSetup,
}: OnboardingModalProps) {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [goldUnit, setGoldUnit] = useState<"CHI" | "LUONG">("CHI");

  const [acb, setAcb] = useState("");
  const [cash, setCash] = useState("");
  const [cakeDebt, setCakeDebt] = useState("");
  const [vpbankDebt, setVpbankDebt] = useState("");
  const [savings, setSavings] = useState("");
  const [goldQty, setGoldQty] = useState("");
  const [goldBuyPrice, setGoldBuyPrice] = useState(() => formatWithCommas(String(streetBuyChi), false));
  const [goldCost, setGoldCost] = useState("");
  const [usdHeld, setUsdHeld] = useState("");
  const [budget, setBudget] = useState(() =>
    formatWithCommas(String(monthlyBudget > 0 ? monthlyBudget : 15_000_000), false)
  );
  const [saveTarget, setSaveTarget] = useState(() =>
    formatWithCommas(String(monthlySavingsTarget), false)
  );
  const [goldGoalChi, setGoldGoalChi] = useState("5");

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    setStep(1);
    setGoldUnit("CHI");

    const hasExisting = wallets.some((w) => w.initialBalance > 0);
    const byId = new Map(wallets.map((w) => [w.id, w]));

    if (hasExisting) {
      setAcb(formatInitial(byId.get("acb")?.initialBalance, false));
      setCash(formatInitial(byId.get("cash")?.initialBalance, false));
      setCakeDebt(formatInitial(byId.get("cake")?.initialBalance, false));
      setVpbankDebt(formatInitial(byId.get("vpbank")?.initialBalance, false));
      setSavings(formatInitial(byId.get("savings")?.initialBalance, false));
      const goldW = byId.get("street_gold");
      setGoldQty(formatInitial(goldW?.initialBalance, true));
      setGoldCost(formatInitial(goldW?.costBasisVnd, false));
      setUsdHeld(formatInitial(byId.get("usd")?.initialBalance, true));
    } else {
      setAcb("");
      setCash("");
      setCakeDebt("");
      setVpbankDebt("");
      setSavings("");
      setGoldQty("");
      setGoldCost("");
      setUsdHeld("");
    }

    setGoldBuyPrice(formatWithCommas(String(streetBuyChi), false));
    setBudget(formatWithCommas(String(monthlyBudget > 0 ? monthlyBudget : 15_000_000), false));
    setSaveTarget(formatWithCommas(String(monthlySavingsTarget), false));
    setGoldGoalChi("5");
  }, [open, wallets, streetBuyChi, monthlyBudget, monthlySavingsTarget]);

  if (!open) return null;

  const qty = toNum(goldQty);
  const goldChi = goldUnit === "LUONG" ? Number((qty * 10).toFixed(3)) : qty;
  const buyPrice = Math.max(1_000_000, toNum(goldBuyPrice) || streetBuyChi);
  const estGoldVnd = Math.round(goldChi * buyPrice);

  const startingNwVnd =
    toNum(acb) +
    toNum(cash) +
    toNum(savings) +
    estGoldVnd +
    Math.round(toNum(usdHeld) * activeUsdRate) -
    toNum(cakeDebt) -
    toNum(vpbankDebt);

  const handleUnitChange = (nextUnit: "CHI" | "LUONG") => {
    if (nextUnit === goldUnit) return;
    if (qty > 0) {
      const converted =
        nextUnit === "LUONG"
          ? Number((qty / 10).toFixed(3))
          : Number((qty * 10).toFixed(3));
      setGoldQty(formatWithCommas(String(converted), true));
    }
    setGoldUnit(nextUnit);
  };

  const handleQuickGoldAdd = (delta: number) => {
    const next = Number((qty + delta).toFixed(3));
    setGoldQty(formatWithCommas(String(next), true));
  };

  const submit = async () => {
    const costBasis = toNum(goldCost) > 0 ? toNum(goldCost) : estGoldVnd;
    await onFinishSetup({
      acbBalance: toNum(acb),
      cashBalance: toNum(cash),
      cakeDebt: toNum(cakeDebt),
      vpbankDebt: toNum(vpbankDebt),
      savingsBalance: toNum(savings),
      streetGoldChi: goldChi,
      streetGoldCostVnd: costBasis,
      streetBuyChi: buyPrice,
      usdHeld: toNum(usdHeld),
      monthlyBudget: toNum(budget) || monthlyBudget || 15_000_000,
      monthlySavingsTarget: toNum(saveTarget) || monthlySavingsTarget || 10_000_000,
      goldGoalChi: toNum(goldGoalChi),
    });
    onClose();
  };

  const stepLabels: Array<{ id: 1 | 2 | 3; label: string }> = [
    { id: 1, label: t("onbStep1") },
    { id: 2, label: t("onbStep2") },
    { id: 3, label: t("onbStep3") },
  ];

  const chiUnitWord = lang === "vi" ? "chỉ" : "chi";

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-modal="true" aria-label={t("onboardingTitle")}>
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{t("onboardingTitle")}</h2>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              {t("onboardingSub")} · {step}/3
            </div>
          </div>
          <button type="button" className="icon-btn-light" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body">
          <div className="onboarding-steps" role="tablist" aria-label="Onboarding steps">
            {stepLabels.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={step === s.id}
                className={`onboarding-step-pill ${
                  step === s.id ? "active" : step > s.id ? "done" : ""
                }`}
                onClick={() => setStep(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {step === 1 && (
            <div className="sumup-grid">
              <div className="form-field">
                <label htmlFor="onbAcb">ACB (VND)</label>
                <input
                  id="onbAcb"
                  className="text-input mono"
                  type="text"
                  inputMode="numeric"
                  placeholder="20,000,000"
                  value={acb}
                  onChange={(e) => setAcb(formatWithCommas(e.target.value, false))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="onbCash">{t("walletCash")} (VND)</label>
                <input
                  id="onbCash"
                  className="text-input mono"
                  type="text"
                  inputMode="numeric"
                  placeholder="2,000,000"
                  value={cash}
                  onChange={(e) => setCash(formatWithCommas(e.target.value, false))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="onbCake">
                  {t("walletCake")} {lang === "vi" ? "dư nợ" : "debt"} (VND)
                </label>
                <input
                  id="onbCake"
                  className="text-input mono"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={cakeDebt}
                  onChange={(e) => setCakeDebt(formatWithCommas(e.target.value, false))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="onbVpbank">
                  {t("walletVpbank")} {lang === "vi" ? "dư nợ" : "debt"} (VND)
                </label>
                <input
                  id="onbVpbank"
                  className="text-input mono"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={vpbankDebt}
                  onChange={(e) => setVpbankDebt(formatWithCommas(e.target.value, false))}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <>
              <div className="sumup-grid">
                <div className="form-field">
                  <label htmlFor="onbSavings">{t("savingsLabel")} (VND)</label>
                  <input
                    id="onbSavings"
                    className="text-input mono"
                    type="text"
                    inputMode="numeric"
                    placeholder="30,000,000"
                    value={savings}
                    onChange={(e) => setSavings(formatWithCommas(e.target.value, false))}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="onbUsd">{t("walletUsd")} ($)</label>
                  <input
                    id="onbUsd"
                    className="text-input mono"
                    type="text"
                    inputMode="decimal"
                    placeholder="100"
                    value={usdHeld}
                    onChange={(e) => setUsdHeld(formatWithCommas(e.target.value, true))}
                  />
                </div>
              </div>

              <div className="onboarding-gold-box">
                <div className="onboarding-gold-header">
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
                      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
                        {t("onbGoldSectionTitle")}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {t("goldSourceNote")}
                      </div>
                    </div>
                  </div>

                  <div className="segmented-light" role="group" aria-label="Onboarding gold unit">
                    <button
                      type="button"
                      className={goldUnit === "CHI" ? "active" : ""}
                      onClick={() => handleUnitChange("CHI")}
                    >
                      {t("unitChi")}
                    </button>
                    <button
                      type="button"
                      className={goldUnit === "LUONG" ? "active" : ""}
                      onClick={() => handleUnitChange("LUONG")}
                    >
                      {t("unitLuong")}
                    </button>
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="onbGoldQty">
                    {t("onbGoldQtyLabel")} ({goldUnit === "CHI" ? t("unitChi") : t("unitLuong")})
                  </label>
                  <input
                    id="onbGoldQty"
                    className="text-input mono"
                    type="text"
                    inputMode="decimal"
                    placeholder={goldUnit === "CHI" ? "2.5" : "0.25"}
                    value={goldQty}
                    onChange={(e) => setGoldQty(formatWithCommas(e.target.value, true))}
                  />
                  <div className="quick-amt-chips" style={{ justifyContent: "flex-start", marginTop: 10 }}>
                    {[0.5, 1, 2, 5].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        className="quick-chip"
                        onClick={() => handleQuickGoldAdd(delta)}
                      >
                        +{delta}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="quick-chip clear"
                      onClick={() => setGoldQty("")}
                    >
                      {t("clearWord")}
                    </button>
                  </div>
                </div>

                <div className="sumup-grid">
                  <div className="form-field">
                    <label htmlFor="onbGoldPrice">{t("onbGoldPriceLabel")}</label>
                    <input
                      id="onbGoldPrice"
                      className="text-input mono"
                      type="text"
                      inputMode="numeric"
                      value={goldBuyPrice}
                      onChange={(e) => setGoldBuyPrice(formatWithCommas(e.target.value, false))}
                    />
                  </div>
                  <div className="form-field">
                    <div className="label-row">
                      <label htmlFor="onbGoldCost">{t("onbGoldCostLabel")}</label>
                      {estGoldVnd > 0 && (
                        <button
                          type="button"
                          className="inline-link-btn"
                          onClick={() => setGoldCost(formatWithCommas(String(estGoldVnd), false))}
                        >
                          {t("onbMatchCurrent")}
                        </button>
                      )}
                    </div>
                    <input
                      id="onbGoldCost"
                      className="text-input mono"
                      type="text"
                      inputMode="numeric"
                      placeholder={
                        estGoldVnd > 0
                          ? formatWithCommas(String(estGoldVnd), false)
                          : "25,000,000"
                      }
                      value={goldCost}
                      onChange={(e) => setGoldCost(formatWithCommas(e.target.value, false))}
                    />
                    <div className="input-hint">{t("onbGoldCostHint")}</div>
                  </div>
                </div>

                <div className="onboarding-gold-est">
                  <span className="muted">{t("onbGoldEstValue")}</span>
                  <div style={{ textAlign: "right" }}>
                    <strong className="mono" style={{ color: "var(--accent-yellow)" }}>
                      {fmtVnd(estGoldVnd, lang)}
                    </strong>
                    {goldUnit === "LUONG" && goldChi > 0 && (
                      <span className="mono muted" style={{ fontSize: 12, marginLeft: 8 }}>
                        ({goldChi} {chiUnitWord})
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="sumup-grid">
                <div className="form-field">
                  <label htmlFor="onbBudget">
                    {lang === "vi" ? "Ngân sách chi / tháng (VND)" : "Monthly Budget (VND)"}
                  </label>
                  <input
                    id="onbBudget"
                    className="text-input mono"
                    type="text"
                    inputMode="numeric"
                    value={budget}
                    onChange={(e) => setBudget(formatWithCommas(e.target.value, false))}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="onbSaveTarget">
                    {lang === "vi" ? "Mục tiêu tiết kiệm / tháng" : "Monthly Savings Target"}
                  </label>
                  <input
                    id="onbSaveTarget"
                    className="text-input mono"
                    type="text"
                    inputMode="numeric"
                    value={saveTarget}
                    onChange={(e) => setSaveTarget(formatWithCommas(e.target.value, false))}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="onbGoldGoal">{t("onbGoldGoalLabel")}</label>
                  <input
                    id="onbGoldGoal"
                    className="text-input mono"
                    type="text"
                    inputMode="decimal"
                    placeholder="5"
                    value={goldGoalChi}
                    onChange={(e) => setGoldGoalChi(formatWithCommas(e.target.value, true))}
                  />
                </div>
              </div>

              <div className="onboarding-summary-bar">
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--body)" }}>
                  {t("onbPreviewNw")}
                </span>
                <div style={{ textAlign: "right" }}>
                  <div className="mono" style={{ fontSize: 18, color: "var(--ink)" }}>
                    {fmtVnd(startingNwVnd, lang)}
                  </div>
                  <div className="mono muted" style={{ fontSize: 12 }}>
                    ≈ {(startingNwVnd / Math.max(1, buyPrice)).toFixed(2)} {chiUnitWord}
                  </div>
                </div>
              </div>
            </>
          )}

          <div
            style={{
              paddingTop: 12,
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <button
              type="button"
              className="btn btn-sm btn-secondary-light"
              onClick={() => {
                void onLoadDemo().then((loaded) => {
                  if (loaded) onClose();
                });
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
