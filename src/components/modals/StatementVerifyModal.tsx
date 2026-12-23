import { CheckCircle2, FileSpreadsheet, Lock, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtVnd } from "../../domain/format";
import {
  CARD_CLOSING_DAY,
  computeCardCycleSummary,
  formatCycleRange,
  formatStatementMonthLabel,
  getDefaultStatementMonth,
  getStatementWindow,
  shiftStatementMonth,
  type CardBank,
} from "../../domain/statementCycle";
import {
  parseBankStatementText,
  type StatementImportMode,
  type StatementLineItem,
} from "../../domain/statementReconciler";
import type { CardEmailRecord, CardRecordKind } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";
import {
  extractStatementPdfText,
  PdfPasswordRequiredError,
} from "../../services/statementPdf";

export interface StatementSyncSummary {
  loggedCount: number;
  spendCount: number;
  refundCount: number;
  wipedMailCount: number;
  replacedStatementCount: number;
  skippedExistingCount?: number;
  mode?: StatementImportMode;
}

interface StatementVerifyModalProps {
  open: boolean;
  records?: CardEmailRecord[];
  todayIso: string;
  initialBank: CardBank;
  initialMonth: string | "all";
  hideBalance?: boolean;
  onClose: () => void;
  onImportRecords?: (records: CardEmailRecord[]) => Promise<number>;
  onSyncStatementToLedger?: (
    items: StatementLineItem[],
    bank: CardBank,
    statementMonth: string,
    mode: StatementImportMode
  ) => Promise<StatementSyncSummary>;
  onMarkKind?: (id: string, kind: CardRecordKind) => Promise<void>;
}

export function StatementVerifyModal({
  open,
  todayIso,
  initialBank,
  initialMonth,
  hideBalance = false,
  onClose,
  onSyncStatementToLedger,
}: StatementVerifyModalProps) {
  const { lang, t } = useI18n();
  const money = (v: number) => (hideBalance ? "******** ₫" : fmtVnd(v, lang));
  const defaultMonth = getDefaultStatementMonth(todayIso);
  const [bank, setBank] = useState<CardBank>(initialBank);
  const [statementMonth, setStatementMonth] = useState<string>(
    initialMonth === "all" ? defaultMonth : initialMonth
  );
  const [importMode, setImportMode] = useState<StatementImportMode>("replace");
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [pastedText, setPastedText] = useState("");
  const [pdfPassword, setPdfPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statementItems, setStatementItems] = useState<StatementLineItem[] | null>(null);
  const [syncSummary, setSyncSummary] = useState<StatementSyncSummary | null>(null);
  const [showAllItems, setShowAllItems] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setBank(initialBank);
    setStatementMonth(initialMonth === "all" ? defaultMonth : initialMonth);
    setImportMode("replace");
    setStatementItems(null);
    setSyncSummary(null);
    setShowAllItems(false);
    setError(null);
    setFileName(null);
    setPendingPdfFile(null);
    setNeedsPassword(false);
    setPdfPassword("");
    setPastedText("");
  }, [open, initialBank, initialMonth, defaultMonth]);

  const monthOptions = useMemo(() => {
    return [-3, -2, -1, 0, 1].map((delta) => shiftStatementMonth(defaultMonth, delta));
  }, [defaultMonth]);

  const statementSummary = useMemo(() => {
    if (!statementItems || statementItems.length === 0) return null;
    return computeCardCycleSummary(statementItems);
  }, [statementItems]);

  if (!open) return null;

  const parseRawText = async (rawText: string, targetBank: CardBank) => {
    const parsed = parseBankStatementText(rawText, targetBank);
    if (parsed.length === 0) {
      setError(t("stmtNoRowsFound"));
      setStatementItems([]);
      setSyncSummary(null);
      return;
    }
    setError(null);
    setShowAllItems(false);
    setStatementItems(parsed);
    if (onSyncStatementToLedger) {
      const res = await onSyncStatementToLedger(parsed, targetBank, statementMonth, importMode);
      setSyncSummary(res);
    }
  };

  const handleFile = async (file: File, pw?: string, targetBank: CardBank = bank) => {
    setParsing(true);
    setError(null);
    setFileName(file.name);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".pdf")) {
        setPendingPdfFile(file);
        const res = await extractStatementPdfText(file, pw);
        setNeedsPassword(false);
        await parseRawText(res.text, targetBank);
      } else {
        setPendingPdfFile(null);
        setNeedsPassword(false);
        const text = await file.text();
        await parseRawText(text, targetBank);
      }
    } catch (err) {
      if (err instanceof PdfPasswordRequiredError) {
        setNeedsPassword(true);
        setError(t("stmtPdfPasswordNeeded"));
      } else {
        setError(err instanceof Error ? err.message : "Failed to read statement");
      }
    } finally {
      setParsing(false);
    }
  };

  const win = getStatementWindow(statementMonth, bank);

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside
        className="sheet sheet-wide"
        role="dialog"
        aria-modal="true"
        aria-label={t("stmtVerifyTitle")}
      >
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{t("stmtVerifyTitle")}</h2>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              {t("stmtVerifySub")}
            </div>
          </div>
          <button type="button" className="icon-btn-light" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="sheet-body">
          <div className="sumup-grid">
            <div className="form-field">
              <label>{t("colCard")}</label>
              <div className="segmented-light" style={{ width: "100%" }}>
                {(["Cake", "VPBank"] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    style={{ flex: 1 }}
                    className={bank === b ? "active" : ""}
                    onClick={() => {
                      setBank(b);
                      setStatementItems(null);
                      setSyncSummary(null);
                      setPendingPdfFile(null);
                      setFileName(null);
                      setError(null);
                      setShowAllItems(false);
                    }}
                  >
                    {b === "Cake" ? `Cake (${CARD_CLOSING_DAY.Cake})` : `VPBank Z (${CARD_CLOSING_DAY.VPBank})`}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="stmtMonthSelect">{t("stmtCycleLabel")}</label>
              <select
                id="stmtMonthSelect"
                className="text-input mono"
                value={statementMonth}
                onChange={(e) => setStatementMonth(e.target.value)}
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatStatementMonthLabel(m, lang)} (
                    {formatCycleRange(
                      getStatementWindow(m, bank).startIso,
                      getStatementWindow(m, bank).endIso,
                      lang
                    )}
                    )
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label>{t("stmtImportModeLabel")}</label>
            <div className="segmented-light" style={{ width: "100%" }}>
              <button
                type="button"
                style={{ flex: 1 }}
                className={importMode === "replace" ? "active" : ""}
                onClick={() => setImportMode("replace")}
              >
                {t("stmtModeReplace")}
              </button>
              <button
                type="button"
                style={{ flex: 1 }}
                className={importMode === "append" ? "active" : ""}
                onClick={() => setImportMode("append")}
              >
                {t("stmtModeAppend")}
              </button>
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              {importMode === "append" ? t("stmtModeAppendHint") : t("stmtModeReplaceHint")}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div className="segmented-light">
              <button
                type="button"
                className={inputMode === "file" ? "active" : ""}
                onClick={() => setInputMode("file")}
              >
                {t("stmtUploadTab")}
              </button>
              <button
                type="button"
                className={inputMode === "paste" ? "active" : ""}
                onClick={() => setInputMode("paste")}
              >
                {t("stmtPasteTab")}
              </button>
            </div>
            <span className="mono muted" style={{ fontSize: 12 }}>
              {formatCycleRange(win.startIso, win.endIso, lang)}
            </span>
          </div>

          {inputMode === "file" ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.csv,.txt"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f, pdfPassword);
                  e.target.value = "";
                }}
              />

              <div
                className="ocr-dropzone"
                tabIndex={0}
                role="button"
                aria-label={t("stmtDropTitle")}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer?.files?.[0];
                  if (f) void handleFile(f, pdfPassword);
                }}
              >
                <div
                  style={{
                    display: "inline-grid",
                    placeItems: "center",
                    width: 44,
                    height: 44,
                    borderRadius: 9999,
                    background: "var(--surface-strong)",
                    margin: "0 auto 10px",
                  }}
                >
                  {fileName ? <FileSpreadsheet size={20} strokeWidth={1.6} aria-hidden="true" /> : <Upload size={20} strokeWidth={1.6} aria-hidden="true" />}
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                  {parsing ? t("stmtParsing") : fileName || t("stmtDropTitle")}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{t("stmtDropSub")}</div>
              </div>

              {(needsPassword || pendingPdfFile) && (
                <form
                  className="stmt-pw-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (pendingPdfFile) void handleFile(pendingPdfFile, pdfPassword);
                  }}
                >
                  <div style={{ position: "relative", flex: 1 }}>
                    <Lock
                      size={14}
                      strokeWidth={1.8}
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        left: 12,
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: "var(--muted)",
                      }}
                    />
                    <input
                      className="text-input mono"
                      style={{ paddingLeft: 34 }}
                      type="password"
                      placeholder={t("stmtPdfPasswordPlaceholder")}
                      aria-label={t("stmtPdfPasswordPlaceholder")}
                      value={pdfPassword}
                      onChange={(e) => setPdfPassword(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-sm btn-primary" disabled={parsing}>
                    {t("stmtUnlockBtn")}
                  </button>
                </form>
              )}
            </>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <textarea
                className="text-input mono"
                style={{ height: 132, padding: 12, resize: "vertical" }}
                placeholder="13/12/2026 Shopee VN -1,777,930&#10;14/12/2026 Hoan tien Shopee 150,000"
                aria-label={t("stmtPasteTab")}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => void parseRawText(pastedText, bank)}
              >
                {importMode === "append" ? t("stmtAppendTextBtn") : t("stmtParseTextBtn")}
              </button>
            </div>
          )}

          {error && <div className="auth-error">{error}</div>}

          {syncSummary && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 12px",
                borderRadius: "var(--r-md)",
                background: "var(--semantic-up-bg)",
                color: "var(--semantic-up)",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
              <span>
                {syncSummary.mode === "append"
                  ? syncSummary.loggedCount > 0
                    ? lang === "vi"
                      ? `${t("stmtAppendedBadge")}: ${syncSummary.loggedCount} mục (${syncSummary.spendCount} chi tiêu, ${syncSummary.refundCount} hoàn tiền)${(syncSummary.skippedExistingCount ?? 0) > 0 ? ` · Bỏ qua ${syncSummary.skippedExistingCount} mục trùng` : ""}`
                      : `${t("stmtAppendedBadge")}: ${syncSummary.loggedCount} missing record(s) (${syncSummary.spendCount} spend, ${syncSummary.refundCount} refund)${(syncSummary.skippedExistingCount ?? 0) > 0 ? ` · Skipped ${syncSummary.skippedExistingCount} existing` : ""}`
                    : t("stmtAlreadySyncedMsg")
                  : lang === "vi"
                    ? `${t("stmtAutoSyncedBadge")}: ${syncSummary.loggedCount} mục (${syncSummary.spendCount} chi tiêu, ${syncSummary.refundCount} hoàn tiền)${syncSummary.wipedMailCount > 0 ? ` · Đã xóa ${syncSummary.wipedMailCount} email cũ` : ""}`
                    : `${t("stmtAutoSyncedBadge")}: ${syncSummary.loggedCount} record(s) (${syncSummary.spendCount} spend, ${syncSummary.refundCount} refund)${syncSummary.wipedMailCount > 0 ? ` · Wiped ${syncSummary.wipedMailCount} old mail record(s)` : ""}`}
              </span>
            </div>
          )}

          {statementItems && statementItems.length > 0 && statementSummary && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="stmt-kpi-grid">
                <div className="sumup-stat">
                  <div className="sumup-stat-label">{t("stmtGrossSpendLabel")}</div>
                  <div className="sumup-stat-val down">{money(statementSummary.grossSpend)}</div>
                </div>
                <div className="sumup-stat">
                  <div className="sumup-stat-label">{t("stmtRefundsLabel")}</div>
                  <div className="sumup-stat-val up">
                    {statementSummary.compensated > 0 && !hideBalance ? "+" : ""}
                    {money(statementSummary.compensated)}
                  </div>
                </div>
                <div className="sumup-stat">
                  <div className="sumup-stat-label">{t("stmtNetLabel")}</div>
                  <div className="sumup-stat-val">{money(statementSummary.netSpend)}</div>
                </div>
              </div>

              <div className="stmt-section">
                <div className="stmt-section-head">
                  <span>
                    {t("stmtRecordsHeading")} ({statementItems.length})
                  </span>
                  {statementItems.length > 25 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      onClick={() => setShowAllItems((v) => !v)}
                    >
                      {showAllItems
                        ? t("showLess")
                        : `${t("showAllCount")} (${statementItems.length})`}
                    </button>
                  )}
                </div>
                {(showAllItems ? statementItems : statementItems.slice(0, 25)).map((item) => {
                  const isCredit = item.kind === "refund" || item.kind === "cancelled";
                  return (
                    <div key={item.id} className="stmt-row">
                      <div style={{ minWidth: 0 }}>
                        <div className="asset-title">{item.description}</div>
                        <div className="asset-meta">
                          {item.dateIso} · {item.kind === "refund" ? t("kindRefund") : item.kind === "cancelled" ? t("kindCancelled") : t("kindSpend")}
                        </div>
                      </div>
                      <span
                        className={`mono ${isCredit ? "up" : "down"}`}
                        style={{ fontSize: 13 }}
                      >
                        {isCredit ? "+" : "-"}
                        {money(item.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="sheet-footer">
          <button type="button" className="btn btn-secondary-light" style={{ width: "100%" }} onClick={onClose}>
            {t("suDoneBtn")}
          </button>
        </div>
      </aside>
    </>
  );
}
