import {
  CheckSquare,
  Command,
  Eye,
  FileDown,
  Languages,
  Moon,
  Plus,
  ScanLine,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fmtVnd } from "../../domain/format";
import { parseQuickEntry, type QuickEntryParsed } from "../../domain/quickEntry";
import type { Wallet } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface CommandPaletteProps {
  open: boolean;
  wallets: Wallet[];
  theme: "dark" | "light";
  hideBalance: boolean;
  onClose: () => void;
  onQuickAdd: (parsed: QuickEntryParsed) => Promise<void>;
  onOpenNewEntry: () => void;
  onOpenSumUp: () => void;
  onOpenScan: () => void;
  onToggleHideBalance: () => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onExportJson: () => void;
  onOpenSettings: () => void;
}

export function CommandPalette({
  open,
  wallets,
  theme,
  hideBalance,
  onClose,
  onQuickAdd,
  onOpenNewEntry,
  onOpenSumUp,
  onOpenScan,
  onToggleHideBalance,
  onToggleTheme,
  onToggleLang,
  onExportJson,
  onOpenSettings,
}: CommandPaletteProps) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIdx(0);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const parsed = useMemo(() => parseQuickEntry(query, wallets), [query, wallets]);
  const walletNameMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w.name])),
    [wallets]
  );

  const actions = useMemo(
    () => [
      {
        id: "new-entry",
        label: t("cmdNewEntry"),
        shortcut: "N",
        icon: Plus,
        run: () => {
          onClose();
          onOpenNewEntry();
        },
      },
      {
        id: "sum-up",
        label: t("sumUpTodayBtn"),
        shortcut: "S",
        icon: CheckSquare,
        run: () => {
          onClose();
          onOpenSumUp();
        },
      },
      {
        id: "scan-ocr",
        label: t("modeOcr"),
        shortcut: "",
        icon: ScanLine,
        run: () => {
          onClose();
          onOpenScan();
        },
      },
      {
        id: "hide-balance",
        label: hideBalance ? t("show") : t("cmdHideBalance"),
        shortcut: "H",
        icon: Eye,
        run: () => {
          onToggleHideBalance();
          onClose();
        },
      },
      {
        id: "toggle-theme",
        label: theme === "dark" ? t("switchToLight") : t("switchToDark"),
        shortcut: "T",
        icon: theme === "dark" ? Sun : Moon,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: "toggle-lang",
        label: t("cmdSwitchLang"),
        shortcut: "",
        icon: Languages,
        run: () => {
          onToggleLang();
          onClose();
        },
      },
      {
        id: "export-json",
        label: t("exportJson"),
        shortcut: "",
        icon: FileDown,
        run: () => {
          onExportJson();
          onClose();
        },
      },
      {
        id: "settings",
        label: t("settingsBtn"),
        shortcut: "",
        icon: Settings,
        run: () => {
          onClose();
          onOpenSettings();
        },
      },
    ],
    [
      t,
      hideBalance,
      theme,
      onClose,
      onOpenNewEntry,
      onOpenSumUp,
      onOpenScan,
      onToggleHideBalance,
      onToggleTheme,
      onToggleLang,
      onExportJson,
      onOpenSettings,
    ]
  );

  const q = query.trim().toLowerCase();
  const filteredActions = q
    ? actions.filter((a) => a.label.toLowerCase().includes(q))
    : actions;

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsed) {
      await onQuickAdd(parsed);
      onClose();
      return;
    }
    if (filteredActions.length > 0) {
      const target = filteredActions[activeIdx] ?? filteredActions[0];
      target.run();
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (parsed || filteredActions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % filteredActions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + filteredActions.length) % filteredActions.length);
    }
  };

  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div
        className="sheet cmd-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t("cmdTitle")}
      >
        <div className="sheet-header cmd-header">
          <div className="cmd-header-title">
            <Command size={18} strokeWidth={1.8} aria-hidden="true" />
            <h2 className="sheet-title cmd-title">{t("cmdTitle")}</h2>
          </div>
          <button
            type="button"
            className="icon-btn-light"
            onClick={onClose}
            aria-label={t("closeBtn")}
          >
            <X size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body cmd-body">
          <form onSubmit={(e) => void handleSubmit(e)}>
            <input
              ref={inputRef}
              className="cmd-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder={t("cmdPlaceholder")}
              aria-label={t("cmdPlaceholder")}
            />
          </form>

          {parsed && (
            <button
              type="button"
              className="cmd-quick-preview"
              onClick={() => {
                void onQuickAdd(parsed).then(onClose);
              }}
            >
              <div>
                <div className="cmd-quick-title">
                  {t("cmdQuickLog")}: {parsed.note}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {parsed.type} · {walletNameMap.get(parsed.walletId) ?? parsed.walletId}
                  {parsed.category ? ` · ${parsed.category}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="mono" style={{ fontWeight: 600 }}>
                  {fmtVnd(parsed.amountVnd, lang)}
                </span>
                <span className="keycap">↵</span>
              </div>
            </button>
          )}

          <div className="cmd-list" role="list">
            {filteredActions.length === 0 ? (
              <div className="cmd-empty muted">
                {lang === "vi" ? "Không tìm thấy thao tác phù hợp" : "No matching commands"}
              </div>
            ) : (
              filteredActions.map((a, idx) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    type="button"
                    className={`cmd-item${!parsed && idx === activeIdx ? " active" : ""}`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={a.run}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                      <span>{a.label}</span>
                    </span>
                    {a.shortcut && <span className="keycap">{a.shortcut}</span>}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}
