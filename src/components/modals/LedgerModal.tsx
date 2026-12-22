import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  getEffectiveTransactionCategory,
  getSpendingPeriodWindow,
  isRefundTransaction,
} from "../../domain/finance";
import { fmtVnd } from "../../domain/format";
import { formatCycleRange } from "../../domain/statementCycle";
import type {
  ExpenseCategory,
  Transaction,
  TransactionType,
  Wallet,
} from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

export { isRefundTransaction };

export interface LedgerModalProps {
  open: boolean;
  transactions: Transaction[];
  wallets: Wallet[];
  hideBalance?: boolean;
  initialTypeFilter?: "all" | TransactionType | "refund";
  initialQuery?: string;
  initialWalletFilter?: string | null;
  onClose: () => void;
  onDeleteTransaction: (id: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDuplicateTransaction?: (tx: Transaction) => void;
}

type TypeFilter = "all" | TransactionType | "refund";
type SortKey = "date" | "note" | "type" | "category" | "wallet" | "amount";
type SortDir = "asc" | "desc";

const CATEGORIES: ExpenseCategory[] = [
  "Food & Dining",
  "Housing & Bills",
  "Transport",
  "Shopping",
  "Health",
  "Other",
];

const CAT_LABELS: Record<ExpenseCategory, { en: string; vi: string }> = {
  "Food & Dining": { en: "Food & Dining", vi: "Ăn uống" },
  "Housing & Bills": { en: "Housing & Bills", vi: "Nhà cửa & Hóa đơn" },
  Transport: { en: "Transport", vi: "Di chuyển" },
  Shopping: { en: "Shopping", vi: "Mua sắm" },
  Health: { en: "Health", vi: "Sức khỏe" },
  Other: { en: "Other", vi: "Khác" },
};

const PAGE_SIZE = 25;

export function LedgerModal({
  open,
  transactions,
  wallets,
  hideBalance = false,
  initialTypeFilter = "all",
  initialQuery = "",
  initialWalletFilter = null,
  onClose,
  onDeleteTransaction,
  onEditTransaction,
  onDuplicateTransaction,
}: LedgerModalProps) {
  const { lang, t } = useI18n();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialTypeFilter);
  const [query, setQuery] = useState(initialQuery);
  const [walletFilter, setWalletFilter] = useState<string>(initialWalletFilter ?? "all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ExpenseCategory>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [showAllRows, setShowAllRows] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTypeFilter(initialTypeFilter);
    setQuery(initialQuery);
    setWalletFilter(initialWalletFilter ?? "all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortKey("date");
    setSortDir("desc");
    setPage(1);
    setShowAllRows(false);
  }, [open, initialTypeFilter, initialQuery, initialWalletFilter]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    setPage(1);
  }, [typeFilter, query, walletFilter, categoryFilter, dateFrom, dateTo, sortKey, sortDir]);

  const walletMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w.name])),
    [wallets]
  );

  const getDisplayWalletId = (tx: Transaction) =>
    isRefundTransaction(tx) && tx.targetWalletId ? tx.targetWalletId : tx.walletId;

  const getTypeLabel = (tx: Transaction): string => {
    if (isRefundTransaction(tx)) return t("kindRefund");
    switch (tx.type) {
      case "expense":
        return t("filterExpense");
      case "income":
        return t("filterIncome");
      case "savings_deposit":
        return t("filterSavings");
      case "asset_trade":
        return t("filterAssets");
      case "transfer":
        return lang === "vi" ? "Chuyển khoản" : "Transfer";
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      const refund = isRefundTransaction(tx);
      if (typeFilter === "refund") {
        if (!refund) return false;
      } else if (typeFilter !== "all" && tx.type !== typeFilter) {
        return false;
      }
      if (
        walletFilter !== "all" &&
        tx.walletId !== walletFilter &&
        tx.targetWalletId !== walletFilter
      ) {
        return false;
      }
      if (categoryFilter !== "all" && getEffectiveTransactionCategory(tx) !== categoryFilter) {
        return false;
      }
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;

      if (q) {
        const wName = (walletMap.get(tx.walletId) ?? tx.walletId).toLowerCase();
        const targetName = tx.targetWalletId
          ? (walletMap.get(tx.targetWalletId) ?? tx.targetWalletId).toLowerCase()
          : "";
        const catName = (getEffectiveTransactionCategory(tx) ?? "").toLowerCase();
        const matches =
          tx.note.toLowerCase().includes(q) ||
          wName.includes(q) ||
          targetName.includes(q) ||
          catName.includes(q) ||
          tx.date.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, walletFilter, categoryFilter, dateFrom, dateTo, query, walletMap]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return filtered.slice().sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "date": {
          cmp = a.date.localeCompare(b.date);
          if (cmp === 0) cmp = a.createdAt - b.createdAt;
          break;
        }
        case "note":
          cmp = a.note.localeCompare(b.note);
          break;
        case "type":
          cmp = getTypeLabel(a).localeCompare(getTypeLabel(b));
          break;
        case "category": {
          const effA = getEffectiveTransactionCategory(a);
          const effB = getEffectiveTransactionCategory(b);
          const catA = effA ? CAT_LABELS[effA][lang] : "";
          const catB = effB ? CAT_LABELS[effB][lang] : "";
          cmp = catA.localeCompare(catB);
          break;
        }
        case "wallet": {
          const wA = walletMap.get(getDisplayWalletId(a)) ?? getDisplayWalletId(a);
          const wB = walletMap.get(getDisplayWalletId(b)) ?? getDisplayWalletId(b);
          cmp = wA.localeCompare(wB);
          break;
        }
        case "amount": {
          const signedA =
            a.type === "income" || isRefundTransaction(a) ? a.vndAmount : -a.vndAmount;
          const signedB =
            b.type === "income" || isRefundTransaction(b) ? b.vndAmount : -b.vndAmount;
          cmp = signedA - signedB;
          break;
        }
      }
      if (cmp !== 0) return cmp * dir;
      return (b.createdAt - a.createdAt) * dir;
    });
  }, [filtered, sortKey, sortDir, lang, walletMap]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const tx of filtered) {
      if (tx.type === "income" || isRefundTransaction(tx)) {
        inflow += tx.vndAmount;
      } else if (tx.type === "expense") {
        outflow += tx.vndAmount;
      }
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  const currentCycle = useMemo(
    () => getSpendingPeriodWindow(new Date().toISOString().slice(0, 7)),
    []
  );

  if (!open) return null;

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const displayedRows = showAllRows
    ? sorted
    : sorted.slice(startIdx, startIdx + PAGE_SIZE);

  const hasFilters =
    typeFilter !== "all" ||
    Boolean(query.trim()) ||
    walletFilter !== "all" ||
    categoryFilter !== "all" ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "date" || key === "amount" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown size={12} strokeWidth={1.8} style={{ opacity: 0.45 }} />;
    return sortDir === "asc" ? (
      <ArrowUp size={12} strokeWidth={2} />
    ) : (
      <ArrowDown size={12} strokeWidth={2} />
    );
  };

  const ariaSort = (key: SortKey): "ascending" | "descending" | "none" => {
    if (sortKey !== key) return "none";
    return sortDir === "asc" ? "ascending" : "descending";
  };

  const typePills: Array<{ key: TypeFilter; label: string }> = [
    { key: "all", label: t("filterAll") },
    { key: "expense", label: t("filterExpense") },
    { key: "income", label: t("filterIncome") },
    { key: "refund", label: t("filterRefund") },
    { key: "savings_deposit", label: t("filterSavings") },
    { key: "asset_trade", label: t("filterAssets") },
  ];

  const resetFilters = () => {
    setTypeFilter("all");
    setQuery("");
    setWalletFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
  };

  const isCurrentCycleActive =
    dateFrom === currentCycle.startIso && dateTo === currentCycle.endIso;

  const money = (v: number, prefix = "") =>
    hideBalance ? "******** ₫" : `${prefix}${fmtVnd(v, lang)}`;

  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside
        className="sheet sheet-xl"
        role="dialog"
        aria-modal="true"
        aria-label={t("allTransactionsTitle")}
      >
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{t("allTransactionsTitle")}</h2>
            <div className="mono muted" style={{ fontSize: 12, marginTop: 3 }}>
              {filtered.length} / {transactions.length} {lang === "vi" ? "giao dịch" : "entries"}
            </div>
          </div>
          <button type="button" className="icon-btn-light" onClick={onClose} aria-label={t("closeBtn")}>
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div className="sheet-body">
          <div className="ledger-modal-toolbar">
            <div className="search-wrap" style={{ flex: 1, minWidth: 220 }}>
              <Search size={16} strokeWidth={1.8} className="search-icon" />
              <input
                className="search-pill"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                aria-label={t("searchPlaceholder")}
              />
            </div>

            <div className="filter-pills" role="group" aria-label="Filter by type">
              {typePills.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className={`filter-pill ${typeFilter === p.key ? "active" : ""}`}
                  onClick={() => setTypeFilter(p.key)}
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                className={`filter-pill ${isCurrentCycleActive ? "active" : ""}`}
                onClick={() => {
                  if (isCurrentCycleActive) {
                    setDateFrom("");
                    setDateTo("");
                  } else {
                    setDateFrom(currentCycle.startIso);
                    setDateTo(currentCycle.endIso);
                  }
                }}
              >
                {t("thisCycleBtn")} ({formatCycleRange(currentCycle.startIso, currentCycle.endIso, lang)})
              </button>
            </div>
          </div>

          <div className="ledger-modal-filters">
            <div className="form-field">
              <label htmlFor="ledgerModalWallet">{t("colWallet")}</label>
              <select
                id="ledgerModalWallet"
                className="text-input"
                value={walletFilter}
                onChange={(e) => setWalletFilter(e.target.value)}
              >
                <option value="all">{t("allWallets")}</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="ledgerModalCategory">{t("colCategory")}</label>
              <select
                id="ledgerModalCategory"
                className="text-input"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as "all" | ExpenseCategory)
                }
              >
                <option value="all">{t("allCategories")}</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CAT_LABELS[cat][lang]}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="ledgerModalFrom">{t("dateFrom")}</label>
              <input
                id="ledgerModalFrom"
                className="text-input mono"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="ledgerModalTo">{t("dateTo")}</label>
              <input
                id="ledgerModalTo"
                className="text-input mono"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            {hasFilters && (
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                style={{ alignSelf: "flex-end", height: 46 }}
                onClick={resetFilters}
              >
                {t("clearFilters")}
              </button>
            )}
          </div>

          <div className="ledger-modal-summary">
            <div className="sumup-stat">
              <div className="sumup-stat-label">{t("inflowLabel")}</div>
              <div className={`sumup-stat-val ${hideBalance ? "" : "up"}`}>
                {money(summary.inflow, summary.inflow > 0 ? "+" : "")}
              </div>
            </div>
            <div className="sumup-stat">
              <div className="sumup-stat-label">{t("outflowLabel")}</div>
              <div className={`sumup-stat-val ${hideBalance ? "" : "down"}`}>
                {money(summary.outflow, summary.outflow > 0 ? "-" : "")}
              </div>
            </div>
            <div className="sumup-stat">
              <div className="sumup-stat-label">{t("netFlowLabel")}</div>
              <div
                className={`sumup-stat-val ${
                  hideBalance ? "" : summary.net >= 0 ? "up" : "down"
                }`}
              >
                {money(summary.net, summary.net > 0 ? "+" : "")}
              </div>
            </div>
          </div>

          <div className="records-table-wrap ledger-modal-table-wrap">
            <table className="records-table">
              <thead>
                <tr>
                  <th aria-sort={ariaSort("date")}>
                    <button
                      type="button"
                      className="ledger-sort-btn"
                      onClick={() => toggleSort("date")}
                    >
                      <span>{t("colDate")}</span>
                      {renderSortIcon("date")}
                    </button>
                  </th>
                  <th aria-sort={ariaSort("note")}>
                    <button
                      type="button"
                      className="ledger-sort-btn"
                      onClick={() => toggleSort("note")}
                    >
                      <span>{t("colNote")}</span>
                      {renderSortIcon("note")}
                    </button>
                  </th>
                  <th aria-sort={ariaSort("type")}>
                    <button
                      type="button"
                      className="ledger-sort-btn"
                      onClick={() => toggleSort("type")}
                    >
                      <span>{t("colType")}</span>
                      {renderSortIcon("type")}
                    </button>
                  </th>
                  <th aria-sort={ariaSort("category")}>
                    <button
                      type="button"
                      className="ledger-sort-btn"
                      onClick={() => toggleSort("category")}
                    >
                      <span>{t("colCategory")}</span>
                      {renderSortIcon("category")}
                    </button>
                  </th>
                  <th aria-sort={ariaSort("wallet")}>
                    <button
                      type="button"
                      className="ledger-sort-btn"
                      onClick={() => toggleSort("wallet")}
                    >
                      <span>{t("colWallet")}</span>
                      {renderSortIcon("wallet")}
                    </button>
                  </th>
                  <th aria-sort={ariaSort("amount")} style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="ledger-sort-btn"
                      style={{ marginLeft: "auto" }}
                      onClick={() => toggleSort("amount")}
                    >
                      <span>{t("colAmount")}</span>
                      {renderSortIcon("amount")}
                    </button>
                  </th>
                  <th style={{ textAlign: "right" }}>{t("colActions")}</th>
                </tr>
              </thead>
              <tbody>
                {displayedRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="muted" style={{ textAlign: "center", padding: "28px 12px" }}>
                      {t("ledgerEmpty")}
                    </td>
                  </tr>
                ) : (
                  displayedRows.map((tx) => {
                    const isRefund = isRefundTransaction(tx);
                    const isUp = tx.type === "income" || isRefund;
                    const isDown = tx.type === "expense";
                    const colorCls = hideBalance ? "" : isUp ? "up" : isDown ? "down" : "";
                    const signedVnd = isUp ? tx.vndAmount : -tx.vndAmount;
                    const amtText = hideBalance
                      ? "******** ₫"
                      : `${isUp ? "+" : ""}${fmtVnd(signedVnd, lang)}`;
                    const displayWalletId = getDisplayWalletId(tx);
                    const wName = walletMap.get(displayWalletId) ?? displayWalletId;

                    return (
                      <tr key={tx.id}>
                        <td className="mono muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                          {tx.date}
                        </td>
                        <td style={{ fontWeight: 600 }}>{tx.note}</td>
                        <td>
                          <span className={`kind-pill ${isRefund ? "refund" : ""}`}>
                            {getTypeLabel(tx)}
                          </span>
                        </td>
                        <td className="muted">
                          {(() => {
                            const effCat = getEffectiveTransactionCategory(tx);
                            return effCat ? CAT_LABELS[effCat][lang] : "—";
                          })()}
                        </td>
                        <td>
                          <span className="card-badge">{wName}</span>
                        </td>
                        <td
                          className={`mono ${colorCls}`}
                          style={{ textAlign: "right", whiteSpace: "nowrap" }}
                        >
                          {amtText}
                        </td>
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
                            {onDuplicateTransaction && (
                              <button
                                type="button"
                                onClick={() => onDuplicateTransaction(tx)}
                                className="muted"
                                style={{ width: 30, height: 30, display: "grid", placeItems: "center" }}
                                title={t("duplicateEntry")}
                                aria-label={t("duplicateEntry")}
                              >
                                <Copy size={14} strokeWidth={1.6} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onEditTransaction(tx);
                              }}
                              className="muted"
                              style={{ width: 30, height: 30, display: "grid", placeItems: "center" }}
                              title={t("editEntryTitle")}
                              aria-label={t("editEntryTitle")}
                            >
                              <Pencil size={14} strokeWidth={1.6} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTransaction(tx.id)}
                              className="muted"
                              style={{ width: 30, height: 30, display: "grid", placeItems: "center" }}
                              title={lang === "vi" ? "Xóa giao dịch" : "Delete entry"}
                              aria-label={lang === "vi" ? "Xóa giao dịch" : "Delete entry"}
                            >
                              <Trash2 size={14} strokeWidth={1.6} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {sorted.length > PAGE_SIZE && (
            <div className="records-footer">
              <span className="mono muted" style={{ fontSize: 12 }}>
                {showAllRows
                  ? lang === "vi"
                    ? `Hiển thị tất cả ${sorted.length} mục`
                    : `Showing all ${sorted.length}`
                  : lang === "vi"
                    ? `Hiển thị ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, sorted.length)} / ${sorted.length} mục`
                    : `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, sorted.length)} of ${sorted.length}`}
              </span>
              <div className="records-pager">
                {!showAllRows && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={14} strokeWidth={1.8} />
                    </button>
                    <span className="mono" style={{ fontSize: 12, padding: "0 4px" }}>
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      aria-label="Next page"
                    >
                      <ChevronRight size={14} strokeWidth={1.8} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-secondary-light"
                  onClick={() => setShowAllRows((v) => !v)}
                >
                  {showAllRows
                    ? lang === "vi"
                      ? "25 / trang"
                      : "25 / page"
                    : t("showAllCount")}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="sheet-footer">
          <button
            type="button"
            className="btn btn-secondary-light"
            style={{ width: "100%" }}
            onClick={onClose}
          >
            {t("closeBtn")}
          </button>
        </div>
      </aside>
    </>,
    document.body
  );
}
