import { useI18n } from "../../i18n/I18nContext";
import { APP_VERSION } from "../../version";

interface FooterProps {
  lastBackupAt: number | null;
  hasTransactions?: boolean;
  onExportJson: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
}

export function Footer({
  lastBackupAt,
  hasTransactions = false,
  onExportJson,
  onOpenSettings,
  onOpenShortcuts,
}: FooterProps) {
  const { lang, t } = useI18n();

  const backupText = lastBackupAt
    ? `${lang === "vi" ? "Sao lưu:" : "Last backup:"} ${new Date(lastBackupAt).toLocaleDateString(
        lang === "vi" ? "vi-VN" : "en-US"
      )}`
    : lang === "vi"
      ? "Chưa sao lưu JSON"
      : "No JSON backup yet";

  const backupDue =
    hasTransactions &&
    (!lastBackupAt || Date.now() - lastBackupAt > 7 * 86_400_000);

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span>{t("footerPrivacy")}</span>
        <div className="footer-actions">
          <span className="mono">v{APP_VERSION}</span>
          <span className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {backupDue && <span className="backup-due-dot" title={t("backupDueHint")} />}
            {backupText}
          </span>
          {onOpenShortcuts && (
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              onClick={onOpenShortcuts}
            >
              {t("shortcutsBtn")}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-secondary-light"
            onClick={onExportJson}
          >
            {t("exportJson")}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-light"
            onClick={onOpenSettings}
          >
            {t("settingsBtn")}
          </button>
        </div>
      </div>
    </footer>
  );
}
