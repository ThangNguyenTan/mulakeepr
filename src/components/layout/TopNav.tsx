import { Command, Eye, EyeOff, LogOut, Moon, ScanLine, Settings, Sun } from "lucide-react";
import { useI18n } from "../../i18n/I18nContext";

interface TopNavProps {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
  onOpenCommandPalette?: () => void;
  onOpenScan: () => void;
  onOpenSettings: () => void;
  onSignOut?: () => void;
  userEmail?: string;
}

export function TopNav({
  theme,
  onToggleTheme,
  hideBalance,
  onToggleHideBalance,
  onOpenCommandPalette,
  onOpenScan,
  onOpenSettings,
  onSignOut,
  userEmail,
}: TopNavProps) {
  const { lang, setLang, t } = useI18n();

  return (
    <nav className="top-nav" aria-label="Primary navigation">
      <a href="#top" className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
        </span>
        <span>MulaKeepr</span>
      </a>

      <div className="nav-links">
        <a href="#marketsSection" className="nav-link">{t("navMarkets")}</a>
        <a href="#analyticsSection" className="nav-link">{t("navAnalytics")}</a>
        <a href="#transactionsSection" className="nav-link">{t("navLedger")}</a>
        <a href="#cardEmailsBand" className="nav-link">{t("navCards")}</a>
        <a href="#dailyTipSection" className="nav-link">{t("navTip")}</a>
      </div>

      <div className="nav-actions">
        <div className="segmented-dark" role="group" aria-label="Language switch">
          <button
            type="button"
            className={lang === "en" ? "active" : ""}
            onClick={() => setLang("en")}
          >
            EN
          </button>
          <button
            type="button"
            className={lang === "vi" ? "active" : ""}
            onClick={() => setLang("vi")}
          >
            VI
          </button>
        </div>

        {onOpenCommandPalette && (
          <button
            type="button"
            className="icon-btn-dark cmd-trigger-btn"
            onClick={onOpenCommandPalette}
            title={`${t("cmdTitle")} (Ctrl+K)`}
            aria-label={t("cmdTitle")}
          >
            <Command size={15} strokeWidth={1.7} aria-hidden="true" />
            <span className="cmd-trigger-label mono">Ctrl+K</span>
          </button>
        )}

        <button
          type="button"
          className="icon-btn-dark"
          onClick={onToggleTheme}
          title={theme === "dark" ? t("switchToLight") : t("switchToDark")}
          aria-label={theme === "dark" ? t("switchToLight") : t("switchToDark")}
        >
          {theme === "dark" ? <Sun size={18} strokeWidth={1.6} aria-hidden="true" /> : <Moon size={18} strokeWidth={1.6} aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={`icon-btn-dark ${hideBalance ? "active" : ""}`}
          onClick={onToggleHideBalance}
          title="Toggle balance mask (H)"
          aria-label="Toggle balance mask"
        >
          {hideBalance ? <EyeOff size={18} strokeWidth={1.6} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.6} aria-hidden="true" />}
        </button>

        <button
          type="button"
          className="icon-btn-dark"
          onClick={onOpenScan}
          title={t("modeOcr")}
          aria-label={t("modeOcr")}
        >
          <ScanLine size={18} strokeWidth={1.6} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="icon-btn-dark"
          onClick={onOpenSettings}
          title={t("settingsBtn")}
          aria-label={t("settingsBtn")}
        >
          <Settings size={18} strokeWidth={1.6} aria-hidden="true" />
        </button>

        {onSignOut && (
          <button
            type="button"
            className="icon-btn-dark"
            onClick={onSignOut}
            title={userEmail ? `${t("signOut")} (${userEmail})` : t("signOut")}
            aria-label={t("signOut")}
          >
            <LogOut size={18} strokeWidth={1.6} aria-hidden="true" />
          </button>
        )}
      </div>
    </nav>
  );
}
