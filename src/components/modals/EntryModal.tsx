import { Camera, ScanLine, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fmtVnd } from "../../domain/format";
import type {
  ExpenseCategory,
  Transaction,
  TransactionType,
  Wallet,
} from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";
import { runLocalReceiptOcr } from "../../services/ocr";

interface EntryModalProps {
  open: boolean;
  initialType: TransactionType;
  initialMode: "manual" | "ocr";
  wallets: Wallet[];
  streetBuyChi: number;
  usdRate: number;
  defaultDate?: string;
  initialTransaction?: Transaction | null;
  onClose: () => void;
  onSubmitEntry: (payload: {
    type: TransactionType;
    amountVnd: number;
    walletId: string;
    targetWalletId?: string;
    category?: ExpenseCategory;
    note: string;
    date: string;
  }) => Promise<void>;
}

const CATEGORIES: Array<{ key: ExpenseCategory; labelKey: "catFood" | "catBills" | "catTransport" | "catShopping" | "catHealth" | "catOther" }> = [
  { key: "Food & Dining", labelKey: "catFood" },
  { key: "Housing & Bills", labelKey: "catBills" },
  { key: "Transport", labelKey: "catTransport" },
  { key: "Shopping", labelKey: "catShopping" },
  { key: "Health", labelKey: "catHealth" },
  { key: "Other", labelKey: "catOther" },
];

export function EntryModal({
  open,
  initialType,
  initialMode,
  wallets,
  defaultDate,
  initialTransaction = null,
  onClose,
  onSubmitEntry,
}: EntryModalProps) {
  const { lang, t } = useI18n();
  const isEditing = Boolean(initialTransaction);
  const [mode, setMode] = useState<"manual" | "ocr">(initialMode);
  const [entryType, setEntryType] = useState<TransactionType>(initialType);
  const [amountStr, setAmountStr] = useState("");
  const [note, setNote] = useState("");
  const [walletId, setWalletId] = useState("acb");
  const [category, setCategory] = useState<ExpenseCategory>("Food & Dining");
  const [date, setDate] = useState(() => defaultDate ?? new Date().toISOString().slice(0, 10));

  const [ocrScanning, setOcrScanning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrResult, setOcrResult] = useState<{
    merchant: string;
    amount: number;
    category: ExpenseCategory;
    confidence: number;
    previewUrl: string;
  } | null>(null);

  const amountRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const tx = initialTransaction;
    setMode(tx ? "manual" : initialMode);
    setEntryType(tx ? tx.type : initialType);
    setOcrResult(null);
    setAmountStr(tx ? String(tx.vndAmount) : "");
    setNote(tx?.note ?? "");
    setWalletId(
      tx?.walletId ??
        (wallets.some((w) => w.id === "acb") ? "acb" : wallets[0]?.id ?? "acb")
    );
    setCategory(tx?.category ?? "Food & Dining");
    setDate(tx?.date ?? defaultDate ?? new Date().toISOString().slice(0, 10));
    if (!tx && initialMode === "manual") {
      setTimeout(() => amountRef.current?.focus(), 100);
    }
  }, [open, initialType, initialMode, initialTransaction]);

  const handleFile = async (file: File) => {
    setOcrScanning(true);
    setOcrProgress(12);
    setOcrResult(null);
    try {
      const res = await runLocalReceiptOcr(file, (pct) => setOcrProgress(pct));
      setOcrResult({
        merchant: res.merchant,
        amount: res.amount,
        category: res.category,
        confidence: res.confidence,
        previewUrl: res.previewUrl,
      });
    } finally {
      setOcrScanning(false);
    }
  };

  useEffect(() => {
    if (!open || mode !== "ocr") return;
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((it) =>
        it.type.startsWith("image/")
      );
      const file = item?.getAsFile();
      if (file) void handleFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open, mode]);

  if (!open) return null;

  const amountNum = parseFloat(amountStr) || 0;
  const typeLabels: Record<TransactionType, string> = {
    expense: t("typeExpense"),
    income: t("typeIncome"),
    savings_deposit: t("typeSavings"),
    transfer: t("typeTransfer"),
    asset_trade: t("typeAsset"),
  };
  const saveWord = isEditing ? t("updateWord") : lang === "vi" ? "Lưu" : "Save";
  const submitLabel =
    amountNum > 0
      ? `${saveWord} ${typeLabels[entryType]} · ${fmtVnd(amountNum, lang)}`
      : `${saveWord} ${typeLabels[entryType]}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amountNum <= 0 || !note.trim()) return;
    await onSubmitEntry({
      type: entryType,
      amountVnd: amountNum,
      walletId,
      targetWalletId:
        entryType === "savings_deposit"
          ? "savings"
          : entryType === "asset_trade"
            ? "street_gold"
            : entryType === "transfer"
              ? initialTransaction?.targetWalletId
              : undefined,
      category: entryType === "expense" ? category : undefined,
      note: note.trim(),
      date: date || defaultDate || new Date().toISOString().slice(0, 10),
    });
    setAmountStr("");
    setNote("");
    onClose();
  };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? t("editEntryTitle") : t("sheetTitle")}
      >
        <div className="sheet-header">
          <h2 className="sheet-title">
            {isEditing ? t("editEntryTitle") : t("sheetTitle")}
          </h2>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {!isEditing && (
              <div className="segmented-light" style={{ height: 36 }}>
                <button
                  type="button"
                  className={mode === "manual" ? "active" : ""}
                  style={{ height: 30, padding: "0 12px", fontSize: 12 }}
                  onClick={() => setMode("manual")}
                >
                  {t("modeManual")}
                </button>
                <button
                  type="button"
                  className={mode === "ocr" ? "active" : ""}
                  style={{ height: 30, padding: "0 12px", fontSize: 12 }}
                  onClick={() => setMode("ocr")}
                >
                  {t("modeOcr")}
                </button>
              </div>
            )}
            <button type="button" className="icon-btn-light" onClick={onClose} aria-label="Close">
              <X size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="sheet-body">
          {mode === "manual" ? (
            <form
              id="entryForm"
              onSubmit={(e) => void handleSubmit(e)}
              style={{ display: "flex", flexDirection: "column", gap: 18 }}
            >
              {!isEditing && (
                <button type="button" className="ocr-banner" onClick={() => setMode("ocr")}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className="asset-circle light" aria-hidden="true">
                      <ScanLine size={15} strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
                        {t("ocrBannerTitle")}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        {t("ocrBannerSub")}
                      </div>
                    </div>
                  </div>
                  <span className="mono" style={{ fontSize: 12, color: "var(--primary-text)" }}>
                    {t("ocrOpenLink")}
                  </span>
                </button>
              )}

              <div className="form-field">
                <label>{t("typeLabel")}</label>
                <div className="type-pill-group">
                  {(
                    ["expense", "income", "savings_deposit", "transfer", "asset_trade"] as const
                  ).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      className={`type-pill ${entryType === tp ? "active" : ""}`}
                      onClick={() => setEntryType(tp)}
                    >
                      {typeLabels[tp]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="amount-stage">
                <div className="amount-stage-label">{t("amountLabel")}</div>
                <div className="amount-input-row">
                  <input
                    ref={amountRef}
                    className="amount-hero-input"
                    type="number"
                    min={1000}
                    step={1000}
                    placeholder="150,000"
                    aria-label={t("amountLabel")}
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    required
                  />
                  <span className="amount-currency">₫</span>
                </div>
                <div className="quick-amt-chips">
                  {[50_000, 100_000, 200_000, 500_000, 1_000_000].map((v) => (
                    <button
                      key={v}
                      type="button"
                      className="quick-chip"
                      onClick={() => setAmountStr(String(amountNum + v))}
                    >
                      +{v >= 1_000_000 ? "1M" : `${v / 1000}k`}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="quick-chip clear"
                    onClick={() => {
                      setAmountStr("");
                      amountRef.current?.focus();
                    }}
                  >
                    {t("clearWord")}
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="entryNote">{t("noteLabel")}</label>
                <div className="note-date-row">
                  <input
                    id="entryNote"
                    className="text-input"
                    type="text"
                    placeholder={t("notePlaceholder")}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    required
                  />
                  <input
                    id="entryDate"
                    className="date-pill date-input"
                    type="date"
                    aria-label={lang === "vi" ? "Ngày giao dịch" : "Entry date"}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-field">
                <label>{t("walletLabel")}</label>
                <div className="chip-group">
                  {wallets.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className={`select-chip wallet ${walletId === w.id ? "active" : ""}`}
                      onClick={() => setWalletId(w.id)}
                    >
                      {w.type === "savings" ? t("savingsLabel") : w.name}
                    </button>
                  ))}
                </div>
              </div>

              {entryType === "expense" && (
                <div className="form-field">
                  <label>{t("categoryLabel")}</label>
                  <div className="chip-group">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        className={`select-chip cat ${category === c.key ? "active" : ""}`}
                        onClick={() => setCategory(c.key)}
                      >
                        {t(c.labelKey)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                  e.target.value = "";
                }}
              />

              <div
                className="ocr-dropzone"
                tabIndex={0}
                role="button"
                aria-label={t("ocrDropTitle")}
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
                  if (f) void handleFile(f);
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
                    margin: "0 auto 12px",
                  }}
                >
                  <Camera size={20} strokeWidth={1.6} aria-hidden="true" />
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                  {t("ocrDropTitle")}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{t("ocrDropSub")}</div>
              </div>

              {ocrScanning && (
                <div
                  style={{
                    padding: 18,
                    borderRadius: 16,
                    background: "var(--surface-soft)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 13,
                      fontWeight: 600,
                      marginBottom: 8,
                    }}
                  >
                    <span>{t("ocrScanningLabel")}</span>
                    <span className="mono" style={{ color: "var(--primary-text)" }}>
                      {ocrProgress}%
                    </span>
                  </div>
                  <div className="bullet-track light">
                    <div className="bullet-fill" style={{ width: `${ocrProgress}%` }} />
                  </div>
                </div>
              )}

              {ocrResult && (
                <div className="ocr-result-card">
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <img className="ocr-thumb" src={ocrResult.previewUrl} alt="Receipt preview" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <span style={{ fontSize: 15, fontWeight: 600 }}>{ocrResult.merchant}</span>
                        <span className="mono up" style={{ fontSize: 12 }}>
                          {ocrResult.confidence}%
                        </span>
                      </div>
                      <div className="mono muted" style={{ fontSize: 12, marginTop: 2 }}>
                        {ocrResult.category}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      paddingTop: 12,
                      marginTop: 2,
                    }}
                  >
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>
                      {t("ocrDetectedAmount")}
                    </span>
                    <span className="mono" style={{ fontSize: 20 }}>
                      {fmtVnd(ocrResult.amount, lang)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: "100%" }}
                    onClick={() => {
                      setEntryType("expense");
                      setAmountStr(String(ocrResult.amount || ""));
                      setNote(ocrResult.merchant);
                      setCategory(ocrResult.category);
                      setMode("manual");
                    }}
                  >
                    {t("applyOcrBtn")}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {mode === "manual" && (
          <div className="sheet-footer">
            <button
              type="submit"
              form="entryForm"
              className="btn btn-primary"
              style={{ width: "100%", height: 48 }}
            >
              {submitLabel}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
