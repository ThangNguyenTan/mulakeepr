import { ChevronLeft, ChevronRight, FileCheck2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fmtCompact, fmtVnd } from "../../domain/format";
import {
  CARD_CLOSING_DAY,
  computeCardCycleSummary,
  formatCycleRange,
  formatStatementMonthLabel,
  getDefaultStatementMonth,
  getStatementWindow,
  isRecordInStatementMonth,
  shiftStatementMonth,
  type CardBank,
} from "../../domain/statementCycle";
import type { CardEmailRecord, CardRecordKind, ExpenseCategory } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface CardRecordsBandProps {
  records: CardEmailRecord[];
  todayIso: string;
  activeCycleMonth?: string;
  hideBalance?: boolean;
  onImportEmlFiles: (files: FileList) => Promise<void>;
  onSyncGmail: (statementMonth: string | "all") => Promise<void>;
  onLogRecord: (record: CardEmailRecord) => Promise<void>;
  onLogAllPending?: (records: CardEmailRecord[]) => Promise<void>;
  onUnlogRecord: (record: CardEmailRecord) => Promise<void>;
  onUpdateKind: (id: string, kind: CardRecordKind) => Promise<void>;
  onOpenVerifyStatement: (month: string | "all", bank: CardBank) => void;
}

const CAT_LABELS: Record<ExpenseCategory, { en: string; vi: string }> = {
  "Food & Dining": { en: "Food & Dining", vi: "Ăn uống" },
  "Housing & Bills": { en: "Housing & Bills", vi: "Nhà cửa & Hóa đơn" },
  Transport: { en: "Transport", vi: "Di chuyển" },
  Shopping: { en: "Shopping", vi: "Mua sắm" },
  Health: { en: "Health", vi: "Sức khỏe" },
  Other: { en: "Other", vi: "Khác" },
};

const PAGE_SIZE = 10;

const NEXT_KIND: Record<CardRecordKind, CardRecordKind> = {
  spend: "refund",
  refund: "cancelled",
  cancelled: "spend",
};

export function CardRecordsBand({
  records,
  todayIso,
  activeCycleMonth,
  hideBalance = false,
  onImportEmlFiles,
  onSyncGmail,
  onLogRecord,
  onLogAllPending,
  onUnlogRecord,
  onUpdateKind,
  onOpenVerifyStatement,
}: CardRecordsBandProps) {
  const { lang, t } = useI18n();
  const defaultMonth = getDefaultStatementMonth(todayIso);
  const [selectedMonth, setSelectedMonth] = useState<string | "all">(
    activeCycleMonth ?? defaultMonth
  );

  useEffect(() => {
    if (activeCycleMonth) {
      setSelectedMonth(activeCycleMonth);
    }
  }, [activeCycleMonth]);
  const [bankFilter, setBankFilter] = useState<"all" | "Cake" | "VPBank">("all");
  const [page, setPage] = useState(1);
  const [showAllRows, setShowAllRows] = useState(false);
  const [dragover, setDragover] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);

  const scrollTableToTop = () => {
    const el = tableWrapRef.current;
    if (!el) return;
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      el.scrollTop = 0;
    }
  };

  useEffect(() => {
    setPage(1);
    setShowAllRows(false);
  }, [selectedMonth, bankFilter]);

  const monthRecords =
    selectedMonth === "all"
      ? records
      : records.filter((r) => isRecordInStatementMonth(r, selectedMonth));

  const visibleRows = monthRecords
    .filter((r) => bankFilter === "all" || r.bank === bankFilter)
    .slice()
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso) || b.dateTime.localeCompare(a.dateTime));

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const displayedRows = showAllRows
    ? visibleRows
    : visibleRows.slice(startIdx, startIdx + PAGE_SIZE);
  const pendingRows = visibleRows.filter((r) => !r.logged);

  const summaryAll = computeCardCycleSummary(monthRecords);
  const summaryCake = computeCardCycleSummary(monthRecords.filter((r) => r.bank === "Cake"));
  const summaryVpb = computeCardCycleSummary(monthRecords.filter((r) => r.bank === "VPBank"));

  const activeMonthStr = selectedMonth === "all" ? defaultMonth : selectedMonth;
  const cakeWin = getStatementWindow(activeMonthStr, "Cake");
  const vpbWin = getStatementWindow(activeMonthStr, "VPBank");

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncGmail(selectedMonth);
    } finally {
      setSyncing(false);
    }
  };

  const kindLabel = (kind: CardRecordKind) => {
    if (kind === "refund") return t("kindRefund");
    if (kind === "cancelled") return t("kindCancelled");
    return t("kindSpend");
  };

  return (
    <section id="cardEmailsBand" className="records-band" aria-labelledby="recordsHeading">
      <div className="container">
        <article
          className={`records-card ${dragover ? "dragover" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragover(true);
          }}
          onDragLeave={() => setDragover(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragover(false);
            if (e.dataTransfer?.files?.length) {
              void onImportEmlFiles(e.dataTransfer.files);
            }
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".eml"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files?.length) void onImportEmlFiles(e.target.files);
              e.target.value = "";
            }}
          />

          <div className="card-header">
            <div>
              <h2 id="recordsHeading" className="section-heading">
                {t("cardRecordsTitle")}
              </h2>
              <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                {t("cardRecordsSub")}
              </div>
            </div>

            <div className="records-controls">
              <div className="month-stepper" role="group" aria-label="Statement month">
                <button
                  type="button"
                  className="month-step-btn"
                  aria-label="Previous statement month"
                  onClick={() => setSelectedMonth(shiftStatementMonth(activeMonthStr, -1))}
                >
                  <ChevronLeft size={15} strokeWidth={1.8} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="month-step-label"
                  onClick={() =>
                    setSelectedMonth((cur) => (cur === "all" ? defaultMonth : cur))
                  }
                >
                  {selectedMonth === "all"
                    ? t("allMonths")
                    : formatStatementMonthLabel(selectedMonth, lang)}
                </button>
                <button
                  type="button"
                  className="month-step-btn"
                  aria-label="Next statement month"
                  onClick={() => setSelectedMonth(shiftStatementMonth(activeMonthStr, 1))}
                >
                  <ChevronRight size={15} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>

              {selectedMonth !== "all" && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  onClick={() => setSelectedMonth("all")}
                >
                  {t("allMonths")}
                </button>
              )}

              <div className="segmented-light" role="group" aria-label="Filter by bank">
                {(["all", "Cake", "VPBank"] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    className={bankFilter === b ? "active" : ""}
                    onClick={() => setBankFilter(b)}
                  >
                    {b === "all" ? t("filterAll") : b}
                  </button>
                ))}
              </div>

              {onLogAllPending && pendingRows.length >= 2 && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary-light"
                  onClick={() => void onLogAllPending(pendingRows)}
                >
                  {t("logAllPending")} ({pendingRows.length})
                </button>
              )}

              <button
                type="button"
                className="btn btn-sm btn-secondary-light"
                onClick={() =>
                  onOpenVerifyStatement(
                    selectedMonth,
                    bankFilter === "VPBank" ? "VPBank" : "Cake"
                  )
                }
              >
                <FileCheck2 size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>{t("verifyStmtBtn")}</span>
              </button>

              <button
                type="button"
                className="btn btn-sm btn-secondary-light"
                onClick={() => fileRef.current?.click()}
              >
                {t("importEmlBtn")}
              </button>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={syncing}
                onClick={() => void handleSync()}
              >
                {syncing ? "..." : t("syncGmailBtn")}
              </button>
            </div>
          </div>

          <div className="records-stats">
            <div className="rec-stat-box">
              <div className="rec-stat-label">{t("totalCardSpend")}</div>
              <div className={`rec-stat-val ${hideBalance ? "" : summaryAll.netSpend >= 0 ? "down" : "up"}`}>
                {hideBalance ? "******** ₫" : fmtVnd(summaryAll.netSpend, lang)}
              </div>
              <div className="rec-stat-sub">
                {hideBalance && summaryAll.compensated > 0 ? (
                  <span className="up">{t("compensatedLabel")} ******** ₫</span>
                ) : summaryAll.compensated > 0 ? (
                  <span className="up">
                    {t("compensatedLabel")} +{fmtCompact(summaryAll.compensated)} ₫
                  </span>
                ) : selectedMonth === "all" ? (
                  t("allMonths")
                ) : (
                  formatStatementMonthLabel(selectedMonth, lang)
                )}
              </div>
            </div>

            <div className="rec-stat-box">
              <div className="rec-stat-label">
                Cake · {t("closesDay")} {CARD_CLOSING_DAY.Cake}
              </div>
              <div className="rec-stat-val">
                {hideBalance ? "******** ₫" : fmtVnd(summaryCake.netSpend, lang)}
              </div>
              <div className="rec-stat-sub">
                {summaryCake.compensated > 0 ? (
                  <span className="up">
                    {t("compensatedLabel")}{" "}
                    {hideBalance ? "******** ₫" : `+${fmtCompact(summaryCake.compensated)} ₫`}
                  </span>
                ) : (
                  selectedMonth !== "all" && formatCycleRange(cakeWin.startIso, cakeWin.endIso, lang)
                )}
              </div>
            </div>

            <div className="rec-stat-box">
              <div className="rec-stat-label">
                VPBank Z · {t("closesDay")} {CARD_CLOSING_DAY.VPBank}
              </div>
              <div className="rec-stat-val">
                {hideBalance ? "******** ₫" : fmtVnd(summaryVpb.netSpend, lang)}
              </div>
              <div className="rec-stat-sub">
                {summaryVpb.compensated > 0 ? (
                  <span className="up">
                    {t("compensatedLabel")}{" "}
                    {hideBalance ? "******** ₫" : `+${fmtCompact(summaryVpb.compensated)} ₫`}
                  </span>
                ) : (
                  selectedMonth !== "all" && formatCycleRange(vpbWin.startIso, vpbWin.endIso, lang)
                )}
              </div>
            </div>
          </div>

          <div ref={tableWrapRef} className="records-table-wrap">
            <table className="records-table">
              <thead>
                <tr>
                  <th>{t("colDateTime")}</th>
                  <th>{t("colCard")}</th>
                  <th>{t("colMerchant")}</th>
                  <th>{t("colCategory")}</th>
                  <th>{t("colChannel")}</th>
                  <th style={{ textAlign: "right" }}>{t("colAmount")}</th>
                  <th style={{ textAlign: "right" }}>{t("colStatus")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="muted" style={{ textAlign: "center", padding: "28px 12px" }}>
                      {t("noCardRecordsCycle")}
                    </td>
                  </tr>
                ) : (
                  displayedRows.map((r) => {
                    const kind: CardRecordKind = r.kind ?? "spend";
                    const isCredit = kind === "refund" || kind === "cancelled";
                    return (
                      <tr key={r.id}>
                        <td className="mono muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                          {r.dateTime}
                        </td>
                        <td>
                          <span className="card-badge">{r.cardLabel}</span>
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span
                              style={{
                                fontWeight: 600,
                                textDecoration: kind === "cancelled" ? "line-through" : "none",
                                opacity: kind === "cancelled" ? 0.72 : 1,
                              }}
                            >
                              {r.merchant}
                            </span>
                            <button
                              type="button"
                              className={`kind-pill ${kind}`}
                              onClick={() => void onUpdateKind(r.id, NEXT_KIND[kind])}
                              title="Click to cycle: Spend → Refund → Cancelled"
                            >
                              {kindLabel(kind)}
                            </button>
                          </div>
                        </td>
                        <td>{CAT_LABELS[r.category][lang]}</td>
                        <td>
                          <span className="mono muted" style={{ fontSize: 12 }}>
                            {r.channel}
                          </span>
                        </td>
                        <td
                          className={`mono ${hideBalance ? "" : isCredit ? "up" : "down"}`}
                          style={{ textAlign: "right", whiteSpace: "nowrap" }}
                        >
                          {hideBalance ? "******** ₫" : `${isCredit ? "+" : "-"}${fmtVnd(r.amount, lang)}`}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {r.logged ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-light"
                              onClick={() => void onUnlogRecord(r)}
                            >
                              {t("recUnlogBtn")}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary-light"
                              onClick={() => void onLogRecord(r)}
                            >
                              {t("recLogBtn")}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {visibleRows.length > PAGE_SIZE && (
            <div className="records-footer">
              <span className="mono muted" style={{ fontSize: 12 }}>
                {showAllRows
                  ? lang === "vi"
                    ? `Hiển thị tất cả ${visibleRows.length} mục`
                    : `Showing all ${visibleRows.length}`
                  : lang === "vi"
                    ? `Hiển thị ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, visibleRows.length)} / ${visibleRows.length} mục`
                    : `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, visibleRows.length)} of ${visibleRows.length}`}
              </span>

              <div className="records-pager">
                {!showAllRows && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        scrollTableToTop();
                      }}
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={14} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                    <span className="mono" style={{ fontSize: 12, padding: "0 4px" }}>
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                        scrollTableToTop();
                      }}
                      aria-label="Next page"
                    >
                      <ChevronRight size={14} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  className="btn btn-sm btn-secondary-light"
                  onClick={() => {
                    setShowAllRows((v) => !v);
                    scrollTableToTop();
                  }}
                >
                  {showAllRows
                    ? lang === "vi"
                      ? "10 / trang"
                      : "10 / page"
                    : lang === "vi"
                      ? "Xem tất cả"
                      : "Show all"}
                </button>
              </div>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
