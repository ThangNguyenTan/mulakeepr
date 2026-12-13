import { useI18n } from "../../i18n/I18nContext";
import { APP_VERSION } from "../../version";

interface FooterProps {
  lastBackupAt: number | null;
  onExportJson: () => void;
  onOpenSettings: () => void;
}

export function Footer({ lastBackupAt, onExportJson, onOpenSettings }: FooterProps) {
  const { lang, t } = useI18n();

  const backupText = lastBackupAt
    ? `${lang === "vi" ? "Sao lưu:" : "Last backup:"} ${new Date(lastBackupAt).toLocaleDateString(
        lang === "vi" ? "vi-VN" : "en-US"
      )}`
    : lang === "vi"
      ? "Chưa sao lưu JSON"
      : "No JSON backup yet";

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span>{t("footerPrivacy")}</span>
        <div className="footer-actions">
          <span className="mono">v{APP_VERSION}</span>
          <span className="mono">{backupText}</span>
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
