import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildEntryTransaction,
  buildOnboardingPayload,
  buildSumUpPayload,
} from "./domain/entryBuilders";
import { parseBankEml } from "./domain/bankEmailParser";
import {
  computeCategoryBreakdown,
  computeMonthlyStats,
  computeNetWorth,
  getDefaultEntryDateForCycle,
  getDefaultSpendingPeriodMonth,
  getSpendingPeriodWindow,
} from "./domain/finance";
import type { QuickEntryParsed } from "./domain/quickEntry";
import {
  formatCycleRange,
  formatStatementMonthLabel,
  type CardBank,
} from "./domain/statementCycle";
import type {
  CardEmailRecord,
  ExpenseCategory,
  MarketRates,
  Transaction,
  TransactionType,
} from "./domain/types";
import { useHotkeys } from "./hooks/useHotkeys";
import { I18nProvider } from "./i18n/I18nContext";
import { DEFAULT_PREFERENCES } from "./storage/db";
import { useAppStore } from "./storage/useAppStore";
import { defaultGoldHistory, defaultUsdHistory, loadMarketRates } from "./services/markets";
import { syncCardAlertsFromGmail } from "./services/gmail";
import { AuthGate } from "./components/auth/AuthGate";
import { TopNav } from "./components/layout/TopNav";
import { NetWorthHero } from "./components/hero/NetWorthHero";
import { StreetGoldCard } from "./components/hero/StreetGoldCard";
import { UsdRateCard } from "./components/hero/UsdRateCard";
import { NetWorthChart } from "./components/charts/NetWorthChart";
import { CashflowChart } from "./components/charts/CashflowChart";
import { SpendingCard } from "./components/dashboard/SpendingCard";
import { LedgerCard } from "./components/dashboard/LedgerCard";
import { WalletsCard } from "./components/dashboard/WalletsCard";
import { SavingsGoalsCard } from "./components/dashboard/SavingsGoalsCard";
import { CardRecordsBand } from "./components/records/CardRecordsBand";
import { DailyTipBand } from "./components/tips/DailyTipBand";
import { Footer } from "./components/layout/Footer";
import { EntryModal } from "./components/modals/EntryModal";
import { SumUpTodayModal } from "./components/modals/SumUpTodayModal";
import { OnboardingModal } from "./components/modals/OnboardingModal";
import { SettingsBackupModal } from "./components/modals/SettingsBackupModal";
import { StatementVerifyModal } from "./components/modals/StatementVerifyModal";
import { CommandPalette } from "./components/modals/CommandPalette";
import { LedgerModal } from "./components/modals/LedgerModal";
import {
  buildStatementAppendSync,
  buildStatementLedgerSync,
  type StatementImportMode,
  type StatementLineItem,
} from "./domain/statementReconciler";

export function App() {
  const store = useAppStore();
  const { wallets, transactions, goals, cardRecords, customTips, prefs } = store;

  const [rates, setRates] = useState<MarketRates>({
    streetBuyChi: DEFAULT_PREFERENCES.streetBuyChi,
    streetSellChi: DEFAULT_PREFERENCES.streetSellChi,
    usdMarket: 26_075,
    usdStreet: DEFAULT_PREFERENCES.usdStreet,
    usdUpdatedAt: Date.now(),
    usdSource: "cached",
    goldHistory: defaultGoldHistory(DEFAULT_PREFERENCES.streetBuyChi),
    usdHistory: defaultUsdHistory(26_075, DEFAULT_PREFERENCES.usdStreet),
  });

  const [entryModal, setEntryModal] = useState<{
    open: boolean;
    type: TransactionType;
    mode: "manual" | "ocr";
    editingTx?: Transaction;
  }>({ open: false, type: "expense", mode: "manual" });

  const [sumUpOpen, setSumUpOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [ledgerModal, setLedgerModal] = useState<{
    open: boolean;
    filter: "all" | TransactionType;
    query: string;
  }>({ open: false, filter: "all", query: "" });
  const [walletFilter, setWalletFilter] = useState<string | null>(null);
  const [verifyStmt, setVerifyStmt] = useState<{
    open: boolean;
    month: string | "all";
    bank: CardBank;
  }>({ open: false, month: "all", bank: "Cake" });
  const [toast, setToast] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; html: string } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (
      message: string,
      opts?: { actionLabel?: string; onAction?: () => void; duration?: number }
    ) => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      setToast({ message, actionLabel: opts?.actionLabel, onAction: opts?.onAction });
      toastTimer.current = setTimeout(() => setToast(null), opts?.duration ?? 2800);
    },
    []
  );

  // Open Onboarding on first empty run once authenticated & data is loaded
  useEffect(() => {
    if (store.authState !== "authenticated" || store.dataLoading || store.cloudError) return;
    if (!prefs.onboardingDone) {
      setOnboardingOpen(true);
    }
  }, [store.authState, store.dataLoading, store.cloudError, prefs.onboardingDone]);

  // Sync document theme attribute with user preference
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);

  // Load live / cached market rates
  useEffect(() => {
    void loadMarketRates({
      streetBuyChi: prefs.streetBuyChi,
      streetSellChi: prefs.streetSellChi,
      usdStreet: prefs.usdStreet,
      customGoldFeedUrl: prefs.customGoldFeedUrl,
    }).then(setRates);
  }, [prefs.streetBuyChi, prefs.streetSellChi, prefs.usdStreet, prefs.customGoldFeedUrl]);

  useHotkeys({
    enabled: store.authState === "authenticated",
    onEscape: () => {
      setEntryModal((s) => ({ ...s, open: false }));
      setSumUpOpen(false);
      setOnboardingOpen(false);
      setSettingsOpen(false);
      setCommandOpen(false);
      setVerifyStmt((s) => ({ ...s, open: false }));
    },
    onToggleCommandPalette: () => setCommandOpen((o) => !o),
    onNewEntry: () => setEntryModal({ open: true, type: "expense", mode: "manual" }),
    onSumUpToday: () => setSumUpOpen(true),
    onToggleHideBalance: () => void store.setPref("hideBalance", !prefs.hideBalance),
    onToggleTheme: () => void store.setPref("theme", prefs.theme === "dark" ? "light" : "dark"),
    onFocusSearch: () => searchRef.current?.focus(),
    onOpenShortcuts: () => setCommandOpen(true),
  });

  const handleHoverTooltip = useCallback((evt: React.MouseEvent, html: string) => {
    const pad = 14;
    const x = Math.min(window.innerWidth - 220, evt.clientX + pad);
    const y = Math.max(pad, evt.clientY - 72);
    setTooltip({ x: Math.max(pad, x), y, html });
  }, []);

  const handleLeaveTooltip = useCallback(() => setTooltip(null), []);

  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const currentCycleMonth = getDefaultSpendingPeriodMonth(todayIso);
  const activeCycleMonth = /^\d{4}-\d{2}$/.test(prefs.activeCycleMonth)
    ? prefs.activeCycleMonth
    : currentCycleMonth;
  const activeEntryDate = getDefaultEntryDateForCycle(activeCycleMonth, todayIso);
  const activeCycleLabel = formatStatementMonthLabel(activeCycleMonth, prefs.lang);

  const nw = useMemo(
    () => computeNetWorth(wallets, transactions, rates, prefs.usdMode),
    [wallets, transactions, rates, prefs.usdMode]
  );

  const stats = useMemo(
    () =>
      computeMonthlyStats(
        transactions,
        activeCycleMonth,
        prefs.monthlyBudget,
        today.getDate(),
        new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate(),
        todayIso
      ),
    [transactions, activeCycleMonth, prefs.monthlyBudget, todayIso]
  );

  const categories = useMemo(
    () => computeCategoryBreakdown(transactions, activeCycleMonth),
    [transactions, activeCycleMonth]
  );

  const handleChangeCycleMonth = useCallback(
    (nextMonth: string) => {
      void store.setPref("activeCycleMonth", nextMonth === currentCycleMonth ? "" : nextMonth);
      const win = getSpendingPeriodWindow(nextMonth);
      const label = formatStatementMonthLabel(nextMonth, prefs.lang);
      const range = formatCycleRange(win.startIso, win.endIso, prefs.lang);
      showToast(
        prefs.lang === "vi"
          ? `Đã chuyển sang kỳ quyết toán ${label} (${range})`
          : `Switched to settlement cycle ${label} (${range})`
      );
    },
    [store, currentCycleMonth, prefs.lang, showToast]
  );

  const activeUsdRate = prefs.usdMode === "MARKET" ? rates.usdMarket : rates.usdStreet;

  const handleAddEntry = async (payload: {
    type: TransactionType;
    amountVnd: number;
    walletId: string;
    targetWalletId?: string;
    category?: ExpenseCategory;
    note: string;
    date: string;
  }) => {
    await store.addTransaction(buildEntryTransaction(payload, rates.streetBuyChi));
    showToast(prefs.lang === "vi" ? "Đã thêm giao dịch vào sổ" : "Entry added to ledger");
  };

  const handleQuickAdd = async (parsed: QuickEntryParsed) => {
    await handleAddEntry({
      ...parsed,
      date: activeEntryDate,
    });
  };

  const handleDuplicateTransaction = async (tx: Transaction) => {
    const clone: Transaction = {
      ...tx,
      id: `tx-${Date.now()}`,
      date: activeEntryDate,
      createdAt: Date.now(),
    };
    await store.addTransaction(clone);
    showToast(prefs.lang === "vi" ? "Đã nhân bản giao dịch" : "Entry duplicated", {
      actionLabel: prefs.lang === "vi" ? "Hoàn tác" : "Undo",
      duration: 5500,
      onAction: () => void store.deleteTransaction(clone.id),
    });
  };

  const handleUpdateEntry = async (payload: {
    type: TransactionType;
    amountVnd: number;
    walletId: string;
    targetWalletId?: string;
    category?: ExpenseCategory;
    note: string;
    date: string;
  }) => {
    const existing = entryModal.editingTx;
    if (!existing) {
      await handleAddEntry(payload);
      return;
    }
    await store.updateTransaction(
      buildEntryTransaction(payload, rates.streetBuyChi, Date.now(), existing)
    );
    showToast(prefs.lang === "vi" ? "Đã cập nhật giao dịch" : "Entry updated");
  };

  const handleDeleteTransaction = async (id: string) => {
    const tx = transactions.find((t) => t.id === id);
    if (!tx) return;
    await store.deleteTransaction(id);
    showToast(prefs.lang === "vi" ? "Đã xóa giao dịch" : "Entry deleted", {
      actionLabel: prefs.lang === "vi" ? "Hoàn tác" : "Undo",
      duration: 6500,
      onAction: () => {
        void store.addTransaction(tx).then(() => {
          showToast(prefs.lang === "vi" ? "Đã khôi phục giao dịch" : "Entry restored");
        });
      },
    });
  };

  const handleImportEmlFiles = async (files: FileList) => {
    const parsedRecords: CardEmailRecord[] = [];
    for (const file of Array.from(files)) {
      const text = await file.text();
      const parsed = parseBankEml(text);
      if (parsed) parsedRecords.push(parsed);
    }
    const added = await store.importCardRecords(parsedRecords);
    showToast(
      added > 0
        ? prefs.lang === "vi"
          ? `Đã thêm ${added} giao dịch từ .eml`
          : `Imported ${added} card record(s)`
        : prefs.lang === "vi"
          ? "Không có giao dịch mới"
          : "No new records found"
    );
  };

  const handleSyncGmail = async (statementMonth: string | "all" = "all") => {
    if (!prefs.gmailClientId.trim()) {
      setSettingsOpen(true);
      showToast(
        prefs.lang === "vi"
          ? "Hãy dán Google OAuth Client ID trong Cài đặt trước"
          : "Add your Google OAuth Client ID in Settings first"
      );
      return;
    }
    try {
      const loginHint = (import.meta.env.VITE_GMAIL_HINT ?? "").trim() || undefined;
      const recs = await syncCardAlertsFromGmail(prefs.gmailClientId, loginHint, statementMonth);
      const added = await store.importCardRecords(recs);
      showToast(
        prefs.lang === "vi"
          ? `Đã đồng bộ ${added} giao dịch từ Gmail`
          : `Synced ${added} new record(s) from Gmail`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gmail sync failed");
    }
  };

  const handleLogCardRecord = async (rec: CardEmailRecord) => {
    await store.logCardRecord(rec);
    showToast(
      prefs.lang === "vi" ? `Đã ghi ${rec.merchant} vào sổ` : `Logged ${rec.merchant} to ledger`
    );
  };

  const handleUnlogCardRecord = async (rec: CardEmailRecord) => {
    await store.unlogCardRecord(rec);
    showToast(
      prefs.lang === "vi"
        ? `Đã bỏ ghi ${rec.merchant} khỏi sổ`
        : `Removed ${rec.merchant} from ledger`
    );
  };

  const handleLogAllPending = async (pending: CardEmailRecord[]) => {
    for (const rec of pending) {
      await store.logCardRecord(rec);
    }
    showToast(
      prefs.lang === "vi"
        ? `Đã ghi ${pending.length} giao dịch thẻ vào sổ`
        : `Logged ${pending.length} pending card record(s)`
    );
  };

  const handleApplySumUp = async (p: {
    food: number;
    transport: number;
    other: number;
    otherCategory: ExpenseCategory;
    walletId: string;
    savedToday: number;
    incomeToday: number;
    liquidReconciled: number;
    note: string;
    verdictEn: string;
    verdictVi: string;
  }) => {
    const { transactions: txns, summary } = buildSumUpPayload(p, activeEntryDate);
    await store.applySumUp(txns, summary);
    showToast(prefs.lang === "vi" ? "Đã cập nhật tổng kết hôm nay" : "Daily summary saved");
  };

  if (store.cloudMode && store.authState !== "authenticated") {
    return (
      <I18nProvider
        lang={prefs.lang}
        setLang={(l) => {
          void store.setPref("lang", l);
        }}
      >
        <AuthGate
          loading={store.authState === "loading"}
          onGoogleCredential={store.signInWithGoogle}
        />
      </I18nProvider>
    );
  }

  if (store.cloudMode && store.cloudError) {
    return (
      <I18nProvider
        lang={prefs.lang}
        setLang={(l) => {
          void store.setPref("lang", l);
        }}
      >
        <main className="auth-gate">
          <section className="auth-card" aria-label="Cloud connection error">
            <h1 className="auth-title">
              {prefs.lang === "vi" ? "Không thể tải dữ liệu đám mây" : "Unable to load cloud data"}
            </h1>
            <div className="auth-error">{store.cloudError}</div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", width: "100%" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void store.retryCloudLoad()}
              >
                {prefs.lang === "vi" ? "Thử lại" : "Retry"}
              </button>
              <button
                type="button"
                className="btn btn-outline-light"
                onClick={() => void store.signOut()}
              >
                {prefs.lang === "vi" ? "Đăng xuất" : "Sign out"}
              </button>
            </div>
          </section>
        </main>
      </I18nProvider>
    );
  }

  return (
    <I18nProvider
      lang={prefs.lang}
      setLang={(l) => {
        void store.setPref("lang", l);
      }}
    >
      {tooltip && (
        <div
          className="chart-tooltip"
          style={{ left: tooltip.x, top: tooltip.y, opacity: 1 }}
          dangerouslySetInnerHTML={{ __html: tooltip.html }}
        />
      )}

      <header id="top" className="hero-band">
        <div className="container">
          <TopNav
            theme={prefs.theme}
            onToggleTheme={() =>
              void store.setPref("theme", prefs.theme === "dark" ? "light" : "dark")
            }
            hideBalance={prefs.hideBalance}
            onToggleHideBalance={() => void store.setPref("hideBalance", !prefs.hideBalance)}
            onOpenCommandPalette={() => setCommandOpen(true)}
            onOpenScan={() => setEntryModal({ open: true, type: "expense", mode: "ocr" })}
            onOpenSettings={() => setSettingsOpen(true)}
            onSignOut={store.cloudMode ? () => void store.signOut() : undefined}
            userEmail={store.user?.email}
          />

          <NetWorthHero
            nw={nw}
            stats={stats}
            nwUnit={prefs.nwUnit}
            onChangeNwUnit={(u) => void store.setPref("nwUnit", u)}
            hideBalance={prefs.hideBalance}
            activeUsdRate={activeUsdRate}
            streetBuyChi={rates.streetBuyChi}
            monthlyBudget={prefs.monthlyBudget}
            monthlySavingsTarget={prefs.monthlySavingsTarget}
            todayIso={todayIso}
            activeCycleMonth={activeCycleMonth}
            currentCycleMonth={currentCycleMonth}
            onChangeCycleMonth={handleChangeCycleMonth}
            onResetToCurrentCycle={() => handleChangeCycleMonth(currentCycleMonth)}
            onLogEntry={() => setEntryModal({ open: true, type: "expense", mode: "manual" })}
            onTransferSavings={() =>
              setEntryModal({ open: true, type: "savings_deposit", mode: "manual" })
            }
            onSumUpToday={() => setSumUpOpen(true)}
          />

          <section id="marketsSection" className="hero-markets">
            <StreetGoldCard
              streetBuyChi={rates.streetBuyChi}
              streetSellChi={rates.streetSellChi}
              goldUnit={prefs.goldUnit}
              goldHistory={rates.goldHistory}
              onChangeGoldUnit={(u) => void store.setPref("goldUnit", u)}
              onSaveQuote={(buy, sell) => {
                void store.setPrefs({ streetBuyChi: buy, streetSellChi: sell });
                showToast(
                  prefs.lang === "vi" ? "Đã cập nhật giá vàng chợ đen" : "Street gold quote updated"
                );
              }}
              onHoverTooltip={handleHoverTooltip}
              onLeaveTooltip={handleLeaveTooltip}
            />

            <UsdRateCard
              usdMarket={rates.usdMarket}
              usdStreet={rates.usdStreet}
              usdSource={rates.usdSource}
              usdMode={prefs.usdMode}
              usdHistory={rates.usdHistory}
              onChangeUsdMode={(m) => void store.setPref("usdMode", m)}
              onHoverTooltip={handleHoverTooltip}
              onLeaveTooltip={handleLeaveTooltip}
            />
          </section>
        </div>
      </header>

      <main className="white-band">
        <div className="container">
          {store.dataLoading && (
            <div className="loading-banner" role="status">
              {prefs.lang === "vi"
                ? "Đang tải sổ tài chính của bạn..."
                : "Loading your financial ledger..."}
            </div>
          )}
          <section id="analyticsSection" className="analytics-grid" aria-label="Analytics">
            <NetWorthChart
              currentNetWorthVnd={nw.totalVnd}
              transactions={transactions}
              todayIso={todayIso}
              hideBalance={prefs.hideBalance}
              onHoverTooltip={handleHoverTooltip}
              onLeaveTooltip={handleLeaveTooltip}
            />
            <CashflowChart
              currentSpent={stats.spentMonth}
              currentSaved={stats.savedMonth}
              currentIncome={stats.incomeMonth}
              monthlyBudget={prefs.monthlyBudget}
              transactions={transactions}
              todayIso={todayIso}
              anchorMonth={activeCycleMonth}
              hideBalance={prefs.hideBalance}
              onHoverTooltip={handleHoverTooltip}
              onLeaveTooltip={handleLeaveTooltip}
            />
          </section>

          <div className="dashboard-grid">
            <div className="col-left-group">
              <SpendingCard
                categories={categories}
                hideBalance={prefs.hideBalance}
                cycleLabel={activeCycleLabel}
                onLogEntry={() => setEntryModal({ open: true, type: "expense", mode: "manual" })}
              />
              <LedgerCard
                transactions={transactions}
                wallets={wallets}
                searchInputRef={searchRef}
                hideBalance={prefs.hideBalance}
                walletFilter={walletFilter}
                cycleMonth={activeCycleMonth}
                onLogEntry={() => setEntryModal({ open: true, type: "expense", mode: "manual" })}
                onClearWalletFilter={() => setWalletFilter(null)}
                onOpenAllModal={({ filter, query }) =>
                  setLedgerModal({ open: true, filter, query })
                }
                onDeleteTransaction={(id) => void handleDeleteTransaction(id)}
                onEditTransaction={(tx) =>
                  setEntryModal({ open: true, type: tx.type, mode: "manual", editingTx: tx })
                }
                onDuplicateTransaction={(tx) => void handleDuplicateTransaction(tx)}
              />
            </div>

            <div className="col-right-group">
              <WalletsCard
                wallets={wallets}
                transactions={transactions}
                nw={nw}
                usdMode={prefs.usdMode}
                hideBalance={prefs.hideBalance}
                activeWalletId={walletFilter}
                onSelectWallet={(id) => {
                  setWalletFilter((prev) => (prev === id ? null : id));
                  document
                    .getElementById("transactionsSection")
                    ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                }}
              />
              <SavingsGoalsCard
                goals={goals}
                savingsVnd={nw.savingsVnd}
                streetGoldChi={nw.streetGoldChi}
                todayIso={todayIso}
                hideBalance={prefs.hideBalance}
                onContribute={() =>
                  setEntryModal({ open: true, type: "savings_deposit", mode: "manual" })
                }
                onSaveGoal={async (goal) => {
                  await store.saveGoal(goal);
                  showToast(prefs.lang === "vi" ? "Đã lưu mục tiêu" : "Savings goal saved");
                }}
                onDeleteGoal={async (id) => {
                  const goal = goals.find((g) => g.id === id);
                  await store.deleteGoal(id);
                  showToast(prefs.lang === "vi" ? "Đã xóa mục tiêu" : "Savings goal removed", {
                    actionLabel: prefs.lang === "vi" ? "Hoàn tác" : "Undo",
                    duration: 6500,
                    onAction: goal
                      ? () => {
                          void store.saveGoal(goal).then(() => {
                            showToast(
                              prefs.lang === "vi"
                                ? "Đã khôi phục mục tiêu"
                                : "Savings goal restored"
                            );
                          });
                        }
                      : undefined,
                  });
                }}
              />
            </div>
          </div>
        </div>
      </main>

      <CardRecordsBand
        records={cardRecords}
        todayIso={todayIso}
        activeCycleMonth={activeCycleMonth}
        hideBalance={prefs.hideBalance}
        onImportEmlFiles={handleImportEmlFiles}
        onSyncGmail={handleSyncGmail}
        onLogRecord={handleLogCardRecord}
        onLogAllPending={handleLogAllPending}
        onUnlogRecord={handleUnlogCardRecord}
        onUpdateKind={async (id, kind) => {
          await store.updateCardRecordKind(id, kind);
        }}
        onOpenVerifyStatement={(month, bank) => {
          setVerifyStmt({ open: true, month, bank });
        }}
      />

      <DailyTipBand
        todayIso={todayIso}
        streak={prefs.tipStreak}
        safeDailyPace={stats.safeDailyPace}
        hasBudget={prefs.monthlyBudget > 0}
        savedTipIds={prefs.savedTipIds}
        customTips={customTips}
        hideBalance={prefs.hideBalance}
        onMarkDone={() => {
          void store.setPref("tipStreak", prefs.tipStreak + 1);
          void handleAddEntry({
            type: "income",
            amountVnd: 150_000,
            walletId: "acb",
            note: prefs.lang === "vi" ? "Hoàn thành mẹo 100k+" : "Daily 100k+ Tip Completed",
            date: todayIso,
          });
        }}
        onToggleSaveTip={(tipId) => {
          const next = prefs.savedTipIds.includes(tipId)
            ? prefs.savedTipIds.filter((id) => id !== tipId)
            : [...prefs.savedTipIds, tipId];
          void store.setPref("savedTipIds", next);
        }}
      />

      <Footer
        lastBackupAt={prefs.lastBackupAt}
        hasTransactions={transactions.length > 0}
        onExportJson={() => void store.exportJson()}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcuts={() => setCommandOpen(true)}
      />

      <CommandPalette
        open={commandOpen}
        wallets={wallets}
        theme={prefs.theme}
        hideBalance={prefs.hideBalance}
        onClose={() => setCommandOpen(false)}
        onQuickAdd={handleQuickAdd}
        onOpenNewEntry={() => setEntryModal({ open: true, type: "expense", mode: "manual" })}
        onOpenSumUp={() => setSumUpOpen(true)}
        onOpenScan={() => setEntryModal({ open: true, type: "expense", mode: "ocr" })}
        onToggleHideBalance={() => void store.setPref("hideBalance", !prefs.hideBalance)}
        onToggleTheme={() =>
          void store.setPref("theme", prefs.theme === "dark" ? "light" : "dark")
        }
        onToggleLang={() => void store.setPref("lang", prefs.lang === "en" ? "vi" : "en")}
        onExportJson={() => void store.exportJson()}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <EntryModal
        open={entryModal.open}
        initialType={entryModal.type}
        initialMode={entryModal.mode}
        wallets={wallets}
        streetBuyChi={rates.streetBuyChi}
        usdRate={activeUsdRate}
        defaultDate={activeEntryDate}
        initialTransaction={entryModal.editingTx ?? null}
        onClose={() => setEntryModal((s) => ({ ...s, open: false }))}
        onSubmitEntry={entryModal.editingTx ? handleUpdateEntry : handleAddEntry}
      />

      <LedgerModal
        open={ledgerModal.open}
        transactions={transactions}
        wallets={wallets}
        hideBalance={prefs.hideBalance}
        initialTypeFilter={ledgerModal.filter}
        initialQuery={ledgerModal.query}
        initialWalletFilter={walletFilter}
        activeCycleMonth={activeCycleMonth}
        onClose={() => setLedgerModal((s) => ({ ...s, open: false }))}
        onDeleteTransaction={(id) => void handleDeleteTransaction(id)}
        onEditTransaction={(tx) =>
          setEntryModal({ open: true, type: tx.type, mode: "manual", editingTx: tx })
        }
        onDuplicateTransaction={(tx) => void handleDuplicateTransaction(tx)}
      />

      <SumUpTodayModal
        open={sumUpOpen}
        currentLiquidVnd={nw.liquidVnd}
        spentMonth={stats.spentMonth}
        savedMonth={stats.savedMonth}
        monthlyBudget={prefs.monthlyBudget}
        safeDailyPace={stats.safeDailyPace}
        daysLeft={stats.daysLeft}
        goldValVnd={nw.streetGoldValVnd}
        currentNetWorthVnd={nw.totalVnd}
        wallets={wallets}
        hideBalance={prefs.hideBalance}
        onClose={() => setSumUpOpen(false)}
        onApplySumUp={handleApplySumUp}
      />

      <OnboardingModal
        open={onboardingOpen}
        wallets={wallets}
        streetBuyChi={rates.streetBuyChi}
        activeUsdRate={activeUsdRate}
        monthlyBudget={prefs.monthlyBudget}
        monthlySavingsTarget={prefs.monthlySavingsTarget}
        onClose={() => {
          void store.setPref("onboardingDone", true);
          setOnboardingOpen(false);
        }}
        onLoadDemo={async () => {
          const hasData =
            wallets.some((w) => w.initialBalance !== 0) ||
            transactions.length > 0 ||
            goals.length > 0 ||
            cardRecords.length > 0;
          if (
            hasData &&
            !window.confirm(
              prefs.lang === "vi"
                ? "Tải dữ liệu mẫu sẽ thay thế toàn bộ ví, giao dịch, mục tiêu và sao kê hiện có. Tiếp tục?"
                : "Loading demo data will replace your existing wallets, transactions, goals, and card records. Continue?"
            )
          ) {
            return false;
          }
          await store.loadDemo();
          showToast(prefs.lang === "vi" ? "Đã tải dữ liệu mẫu" : "Demo data loaded");
          return true;
        }}
        onFinishSetup={async (d) => {
          await store.finishOnboarding(buildOnboardingPayload(d, prefs.streetSellChi));
          showToast(prefs.lang === "vi" ? "Đã lưu thiết lập ban đầu" : "Financial setup saved");
        }}
      />

      <SettingsBackupModal
        open={settingsOpen}
        prefs={prefs}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={async (updates) => {
          await store.setPrefs(updates);
          showToast(prefs.lang === "vi" ? "Đã lưu cài đặt" : "Settings saved");
        }}
        onExportJson={store.exportJson}
        onImportJson={async (txt) => {
          const count = await store.importJson(txt);
          showToast(
            prefs.lang === "vi" ? `Đã khôi phục ${count} giao dịch` : `Restored ${count} entries`
          );
        }}
        onExportCsv={store.exportCsv}
        onRerunOnboarding={() => setOnboardingOpen(true)}
        onResetAll={async () => {
          await store.resetAll();
          showToast(
            prefs.lang === "vi"
              ? "Đã đặt lại dữ liệu"
              : store.cloudMode
                ? "Cloud data reset"
                : "Local data reset"
          );
        }}
      />

      <StatementVerifyModal
        open={verifyStmt.open}
        records={cardRecords}
        todayIso={todayIso}
        initialBank={verifyStmt.bank}
        initialMonth={verifyStmt.month}
        hideBalance={prefs.hideBalance}
        onClose={() => setVerifyStmt((s) => ({ ...s, open: false }))}
        onImportRecords={async (recs) => {
          const added = await store.importCardRecords(recs);
          showToast(
            prefs.lang === "vi"
              ? `Đã nhập ${added} giao dịch từ sao kê`
              : `Imported ${added} record(s) from statement`
          );
          return added;
        }}
        onSyncStatementToLedger={async (
          items: StatementLineItem[],
          bank: CardBank,
          statementMonth: string,
          mode: StatementImportMode = "replace"
        ) => {
          const sync =
            mode === "append"
              ? buildStatementAppendSync(items, bank, cardRecords)
              : buildStatementLedgerSync(
                  items,
                  bank,
                  cardRecords,
                  transactions,
                  statementMonth
                );
          if (
            sync.cardRecordsToSave.length > 0 ||
            sync.deleteCardRecordIds.length > 0 ||
            sync.deleteTransactionIds.length > 0
          ) {
            await store.applyStatementImport({
              cardRecords: sync.cardRecordsToSave,
              transactions: sync.transactionsToAdd,
              deleteCardRecordIds: sync.deleteCardRecordIds,
              deleteTransactionIds: sync.deleteTransactionIds,
            });
          }
          const loggedCount = sync.cardRecordsToSave.length;
          if (loggedCount > 0 || sync.wipedMailCount > 0) {
            const addedRecordIds = sync.cardRecordsToSave.map((r) => r.id);
            const addedTxIds = sync.transactionsToAdd.map((tx) => tx.id);
            const toastMsg =
              mode === "append"
                ? prefs.lang === "vi"
                  ? `Đã thêm ${loggedCount} giao dịch ${bank} còn thiếu`
                  : `Appended ${loggedCount} missing ${bank} item(s) to ledger`
                : prefs.lang === "vi"
                  ? sync.wipedMailCount > 0
                    ? `Đã nhập ${loggedCount} mục sao kê ${bank} & xóa ${sync.wipedMailCount} email cũ`
                    : `Đã nhập ${loggedCount} mục sao kê ${bank} vào sổ`
                  : sync.wipedMailCount > 0
                    ? `Applied ${loggedCount} ${bank} statement item(s) & wiped ${sync.wipedMailCount} old mail record(s)`
                    : `Applied ${loggedCount} ${bank} statement item(s) to ledger`;
            showToast(toastMsg, {
              actionLabel: prefs.lang === "vi" ? "Hoàn tác" : "Undo",
              duration: 6500,
              onAction: () => {
                void store
                  .applyStatementImport({
                    deleteCardRecordIds: addedRecordIds,
                    deleteTransactionIds: addedTxIds,
                    cardRecords: sync.removedCardRecords,
                    transactions: sync.removedTransactions,
                  })
                  .then(() => {
                    showToast(
                      prefs.lang === "vi"
                        ? "Đã hoàn tác nhập sao kê"
                        : "Statement import reverted"
                    );
                  });
              },
            });
          }
          return {
            loggedCount,
            spendCount: sync.spendCount,
            refundCount: sync.refundCount,
            wipedMailCount: sync.wipedMailCount,
            replacedStatementCount: sync.replacedStatementCount,
            skippedExistingCount: sync.skippedExistingCount,
            mode,
          };
        }}
        onMarkKind={async (id, kind) => {
          await store.updateCardRecordKind(id, kind);
          if (kind === "cancelled") {
            const rec = cardRecords.find((r) => r.id === id);
            if (rec?.logged) {
              await store.unlogCardRecord(rec);
            }
          }
          showToast(
            prefs.lang === "vi" ? "Đã cập nhật trạng thái giao dịch" : "Card record updated"
          );
        }}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                const action = toast.onAction;
                if (toastTimer.current) clearTimeout(toastTimer.current);
                setToast(null);
                action?.();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </I18nProvider>
  );
}
export default App;
