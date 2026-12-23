import {
  ArrowDown,
  ArrowUp,
  CircleDollarSign,
  Copy,
  Pencil,
  PiggyBank,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { isDateInSpendingPeriod } from "../../domain/finance";
import { fmtVnd } from "../../domain/format";
import { formatStatementMonthLabel } from "../../domain/statementCycle";
import type { Transaction, TransactionType, Wallet } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";
import { isRefundTransaction, LedgerModal } from "../modals/LedgerModal";

interface LedgerCardProps {
  transactions: Transaction[];
  wallets: Wallet[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  hideBalance?: boolean;
  walletFilter?: string | null;
  cycleMonth?: string;
  onLogEntry?: () => void;
  onClearWalletFilter?: () => void;
  onOpenAllModal?: (initial: { filter: "all" | TransactionType; query: string }) => void;
  onDeleteTransaction: (id: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDuplicateTransaction?: (tx: Transaction) => void;
}

export function LedgerCard({
  transactions,
  wallets,
  searchInputRef,
  hideBalance = false,
  walletFilter = null,
  cycleMonth,
  onLogEntry,
  onClearWalletFilter,
  onOpenAllModal,
  onDeleteTransaction,
  onEditTransaction,
  onDuplicateTransaction,
}: LedgerCardProps) {
  const { lang, t } = useI18n();
  const [filter, setFilter] = useState<"all" | TransactionType>("all");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"cycle" | "all">(cycleMonth ? "cycle" : "all");
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (cycleMonth) {
      setScope("cycle");
    }
  }, [cycleMonth]);

  const handleOpenAll = () => {
    if (onOpenAllModal) {
      onOpenAllModal({ filter, query });
    } else {
      setModalOpen(true);
    }
  };

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const q = query.trim().toLowerCase();

  const filtered = transactions.filter((tx) => {
    if (cycleMonth && scope === "cycle" && !isDateInSpendingPeriod(tx.date, cycleMonth)) {
      return false;
    }
    if (filter !== "all" && tx.type !== filter) return false;
    if (walletFilter && tx.walletId !== walletFilter && tx.targetWalletId !== walletFilter) {
      return false;
    }
    const wName = (walletMap.get(tx.walletId) ?? tx.walletId).toLowerCase();
    const targetName = tx.targetWalletId
      ? (walletMap.get(tx.targetWalletId) ?? tx.targetWalletId).toLowerCase()
      : "";
    return !q || tx.note.toLowerCase().includes(q) || wName.includes(q) || targetName.includes(q);
  });

  const visibleTx = filtered.slice(0, 12);
  const hasFilters = filter !== "all" || Boolean(q) || Boolean(walletFilter);

  const filters: Array<{ key: "all" | TransactionType; label: string }> = [
    { key: "all", label: t("filterAll") },
    { key: "expense", label: t("filterExpense") },
    { key: "income", label: t("filterIncome") },
    { key: "savings_deposit", label: t("filterSavings") },
    { key: "asset_trade", label: t("filterAssets") },
  ];

  return (
    <section id="transactionsSection" className="light-card" aria-labelledby="ledgerHeading">
      <div className="card-header">
        <h2 id="ledgerHeading" className="section-heading">
          {t("recentLedger")}
        </h2>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {cycleMonth && (
            <div className="segmented-light" role="group" aria-label={t("cycleLabel")}>
              <button
                type="button"
                className={scope === "cycle" ? "active" : ""}
                onClick={() => setScope("cycle")}
              >
                {t("cycleLedgerScope")}
              </button>
              <button
                type="button"
                className={scope === "all" ? "active" : ""}
                onClick={() => setScope("all")}
              >
                {t("cycleAllTimeScope")}
              </button>
            </div>
          )}
          <span className="mono muted" style={{ fontSize: 13 }}>
            {filtered.length} {lang === "vi" ? "mục" : "entries"}
          </span>
          {transactions.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              onClick={handleOpenAll}
            >
              {t("showAllCount")}
            </button>
          )}
        </div>
      </div>

      <div className="ledger-controls">
        <div className="search-wrap">
          <Search size={16} strokeWidth={1.8} className="search-icon" aria-hidden="true" />
          <input
            ref={searchInputRef}
            className="search-pill"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
          />
        </div>

        <div className="filter-pills" role="group" aria-label="Filter transactions">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`filter-pill ${filter === f.key ? "active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
          {walletFilter && onClearWalletFilter && (
            <button
              type="button"
              className="wallet-filter-chip"
              onClick={onClearWalletFilter}
            >
              <span>{walletMap.get(walletFilter) ?? walletFilter}</span>
              <X size={12} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      <div>
        {visibleTx.length === 0 ? (
          <div className="empty-state">
            <div className="muted" style={{ fontSize: 13 }}>
              {cycleMonth && scope === "cycle" && !hasFilters
                ? `${t("cycleEmptyLedger")} (${formatStatementMonthLabel(cycleMonth, lang)})`
                : t("ledgerEmpty")}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {cycleMonth && scope === "cycle" && !hasFilters && onLogEntry && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary-light"
                  onClick={onLogEntry}
                >
                  {t("logEntryCta")}
                </button>
              )}
              {cycleMonth && scope === "cycle" && !hasFilters && transactions.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  onClick={() => setScope("all")}
                >
                  {t("cycleAllTimeScope")}
                </button>
              )}
              {hasFilters && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                    onClearWalletFilter?.();
                  }}
                >
                  {t("clearFilters")}
                </button>
              )}
            </div>
          </div>
        ) : (
          visibleTx.map((tx) => {
          const isRefund = isRefundTransaction(tx);
          const isUp = tx.type === "income" || isRefund;
          const isDown = tx.type === "expense";
          const colorCls = hideBalance ? "" : isUp ? "up" : isDown ? "down" : "";
          const signedVnd = isUp ? tx.vndAmount : -tx.vndAmount;
          const amtText = hideBalance
            ? "******** ₫"
            : `${isUp ? "+" : ""}${fmtVnd(signedVnd, lang)}`;
          const displayWalletId =
            isRefund && tx.targetWalletId ? tx.targetWalletId : tx.walletId;
          const wName = walletMap.get(displayWalletId) ?? displayWalletId;

          const Icon =
            tx.type === "asset_trade"
              ? CircleDollarSign
              : tx.type === "savings_deposit"
                ? PiggyBank
                : isUp
                  ? ArrowUp
                  : ArrowDown;

          return (
            <div key={tx.id} className="asset-row">
              <div className="asset-left">
                <span className="asset-circle light" aria-hidden="true">
                  <Icon size={15} strokeWidth={1.7} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="asset-title">{tx.note}</div>
                  <div className="asset-meta">
                    {wName} · {tx.date}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div className="asset-right">
                  <div className={`asset-amount ${colorCls}`}>{amtText}</div>
                  {tx.type === "asset_trade" && (
                    <div className="asset-sub muted">
                      {hideBalance ? "***" : tx.amount} {lang === "vi" ? "chỉ" : "chi"}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                  {onDuplicateTransaction && (
                    <button
                      type="button"
                      onClick={() => onDuplicateTransaction(tx)}
                      className="row-action-btn"
                      title={t("duplicateEntry")}
                      aria-label={t("duplicateEntry")}
                    >
                      <Copy size={14} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditTransaction(tx)}
                    className="row-action-btn"
                    title={t("editEntryTitle")}
                    aria-label={t("editEntryTitle")}
                  >
                    <Pencil size={14} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTransaction(tx.id)}
                    className="row-action-btn"
                    title={lang === "vi" ? "Xóa giao dịch" : "Delete entry"}
                    aria-label="Delete entry"
                  >
                    <Trash2 size={14} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })
        )}

        {filtered.length > 12 && (
          <div style={{ paddingTop: 12, display: "flex", justifyContent: "center" }}>
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              onClick={handleOpenAll}
            >
              {`${t("showAllCount")} (${filtered.length})`}
            </button>
          </div>
        )}
      </div>

      {!onOpenAllModal && (
        <LedgerModal
          open={modalOpen}
          transactions={transactions}
          wallets={wallets}
          hideBalance={hideBalance}
          initialTypeFilter={filter}
          initialQuery={query}
          initialWalletFilter={walletFilter}
          onClose={() => setModalOpen(false)}
          onDeleteTransaction={onDeleteTransaction}
          onEditTransaction={onEditTransaction}
          onDuplicateTransaction={onDuplicateTransaction}
        />
      )}
    </section>
  );
}
