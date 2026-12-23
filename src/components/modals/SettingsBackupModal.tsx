import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { UserPreferences } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface SettingsBackupModalProps {
  open: boolean;
  prefs: UserPreferences;
  onClose: () => void;
  onSaveSettings: (updates: Partial<UserPreferences>) => Promise<void>;
  onExportJson: () => Promise<void>;
  onImportJson: (text: string) => Promise<void>;
  onExportCsv: () => Promise<void>;
  onRerunOnboarding: () => void;
  onResetAll: () => Promise<void>;
}

export function SettingsBackupModal({
  open,
  prefs,
  onClose,
  onSaveSettings,
  onExportJson,
  onImportJson,
  onExportCsv,
  onRerunOnboarding,
  onResetAll,
}: SettingsBackupModalProps) {
  const { lang, t } = useI18n();
  const [gmailClientId, setGmailClientId] = useState(prefs.gmailClientId);
  const [customGoldUrl, setCustomGoldUrl] = useState(prefs.customGoldFeedUrl);
  const [usdStreet, setUsdStreet] = useState(String(prefs.usdStreet));
  const [budget, setBudget] = useState(prefs.monthlyBudget > 0 ? String(prefs.monthlyBudget) : "");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setGmailClientId(prefs.gmailClientId);
    setCustomGoldUrl(prefs.customGoldFeedUrl);
    setUsdStreet(String(prefs.usdStreet));
    setBudget(prefs.monthlyBudget > 0 ? String(prefs.monthlyBudget) : "");
  }, [open, prefs]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBudget = budget.trim() === "" ? 0 : Number(budget);
    await onSaveSettings({
      gmailClientId: gmailClientId.trim(),
      customGoldFeedUrl: customGoldUrl.trim(),
      usdStreet: Number(usdStreet) || prefs.usdStreet,
      monthlyBudget:
        Number.isFinite(parsedBudget) && parsedBudget >= 0
          ? parsedBudget
          : prefs.monthlyBudget,
    });
    onClose();
  };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-modal="true" aria-label={t("settingsTitle")}>
        <div className="sheet-header">
          <h2 className="sheet-title">{t("settingsTitle")}</h2>
          <button type="button" className="icon-btn-light" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body">
          <form
            id="settingsForm"
            onSubmit={(e) => void handleSave(e)}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div className="form-field">
              <label htmlFor="usdStreetInput">
                {lang === "vi" ? "Tỷ giá USD chợ đen (VND)" : "Street USD Rate (VND)"}
              </label>
              <input
                id="usdStreetInput"
                className="text-input mono"
                type="number"
                value={usdStreet}
                onChange={(e) => setUsdStreet(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="budgetInput">
                {lang === "vi" ? "Ngân sách chi hàng tháng (VND)" : "Monthly Spending Budget (VND)"}
              </label>
              <input
                id="budgetInput"
                className="text-input mono"
                type="number"
                min={0}
                placeholder="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="gmailIdInput">
                {lang === "vi"
                  ? "Google OAuth Client ID (Đồng bộ Gmail Cake & VPBank)"
                  : "Google OAuth Client ID (Cake & VPBank Gmail Sync)"}
              </label>
              <input
                id="gmailIdInput"
                className="text-input mono"
                type="text"
                placeholder="xxxxx.apps.googleusercontent.com"
                value={gmailClientId}
                onChange={(e) => setGmailClientId(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="goldUrlInput">
                {lang === "vi"
                  ? "Custom Street Gold JSON URL (Tùy chọn)"
                  : "Custom Street Gold JSON URL (Optional)"}
              </label>
              <input
                id="goldUrlInput"
                className="text-input mono"
                type="url"
                placeholder="https://..."
                value={customGoldUrl}
                onChange={(e) => setCustomGoldUrl(e.target.value)}
              />
            </div>
          </form>

          <div
            style={{
              paddingTop: 14,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void f.text().then(onImportJson);
                e.target.value = "";
              }}
            />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm btn-secondary-light"
                onClick={() => void onExportJson()}
              >
                {t("exportJson")}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary-light"
                onClick={() => fileRef.current?.click()}
              >
                {t("importJsonBtn")}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary-light"
                onClick={() => void onExportCsv()}
              >
                {t("exportCsvBtn")}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={() => {
                  onClose();
                  onRerunOnboarding();
                }}
              >
                {t("rerunOnboardingBtn")}
              </button>
            </div>

            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              style={{ color: "var(--semantic-down)" }}
              onClick={() => {
                if (window.confirm(t("resetConfirm"))) {
                  void onResetAll().then(onClose);
                }
              }}
            >
              {t("resetAllBtn")}
            </button>
          </div>
        </div>

        <div className="sheet-footer">
          <button
            type="submit"
            form="settingsForm"
            className="btn btn-primary"
            style={{ width: "100%", height: 48 }}
          >
            {t("saveBtn")}
          </button>
        </div>
      </aside>
    </>
  );
}
