import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseBankEml } from "./domain/bankEmailParser";
import {
  computeCategoryBreakdown,
  computeMonthlyStats,
  computeNetWorth,
} from "./domain/finance";
import type {
  CardEmailRecord,
  DailySummary,
  ExpenseCategory,
  MarketRates,
  SavingsGoal,
  Transaction,
  TransactionType,
} from "./domain/types";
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
import type { CardBank } from "./domain/statementCycle";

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
    if (store.authState !== "authenticated" || store.dataLoading) return;
    if (!prefs.onboardingDone) {
      setOnboardingOpen(true);
    }
  }, [store.authState, store.dataLoading, prefs.onboardingDone]);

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

  // Keyboard shortcuts: N (new entry), H (hide balance), / (search), Esc (close modals)
  useEffect(() => {
    if (store.authState !== "authenticated") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEntryModal((s) => ({ ...s, open: false }));
        setSumUpOpen(false);
        setOnboardingOpen(false);
        setSettingsOpen(false);
        setVerifyStmt((s) => ({ ...s, open: false }));
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setEntryModal({ open: true, type: "expense", mode: "manual" });
      } else if (e.key.toLowerCase() === "h") {
        void store.setPref("hideBalance", !prefs.hideBalance);
      } else if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [store.authState, store.setPref, prefs.hideBalance]);

  const handleHoverTooltip = useCallback((evt: React.MouseEvent, html: string) => {
    const pad = 14;
    const x = Math.min(window.innerWidth - 220, evt.clientX + pad);
    const y = Math.max(pad, evt.clientY - 72);
    setTooltip({ x: Math.max(pad, x), y, html });
  }, []);

  const handleLeaveTooltip = useCallback(() => setTooltip(null), []);

  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);

  const nw = useMemo(
    () => computeNetWorth(wallets, transactions, rates, prefs.usdMode),
    [wallets, transactions, rates, prefs.usdMode]
  );

  const stats = useMemo(
    () =>
      computeMonthlyStats(
        transactions,
        monthPrefix,
        prefs.monthlyBudget,
        today.getDate(),
        new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
      ),
    [transactions, monthPrefix, prefs.monthlyBudget]
  );

  const categories = useMemo(
    () => computeCategoryBreakdown(transactions, monthPrefix),
    [transactions, monthPrefix]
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
    const amount =
      payload.type === "asset_trade"
        ? Number((payload.amountVnd / Math.max(1, rates.streetBuyChi)).toFixed(3))
        : payload.amountVnd;

    await store.addTransaction({
      id: `tx-${Date.now()}`,
      type: payload.type,
      amount,
      vndAmount: payload.amountVnd,
      walletId: payload.walletId,
      targetWalletId: payload.targetWalletId,
      category: payload.category,
      note: payload.note,
      date: payload.date,
      createdAt: Date.now(),
    });
    showToast(prefs.lang === "vi" ? "Đã thêm giao dịch vào sổ" : "Entry added to ledger");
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
    const amount =
      payload.type === "asset_trade"
        ? Number((payload.amountVnd / Math.max(1, rates.streetBuyChi)).toFixed(3))
        : payload.amountVnd;

    await store.updateTransaction({
      ...existing,
      type: payload.type,
      amount,
      vndAmount: payload.amountVnd,
      walletId: payload.walletId,
      targetWalletId: payload.targetWalletId,
      category: payload.category,
      note: payload.note,
      date: payload.date,
    });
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
    const now = Date.now();
    const walletId = p.walletId || "acb";
    const txns: Transaction[] = [];
    if (p.food > 0) {
      txns.push({
        id: `su-food-${now}`,
        type: "expense",
        amount: p.food,
        vndAmount: p.food,
        walletId,
        category: "Food & Dining",
        note: p.note || "Daily Check-in: Food",
        date: todayIso,
        createdAt: now,
      });
    }
    if (p.transport > 0) {
      txns.push({
        id: `su-tr-${now}`,
        type: "expense",
        amount: p.transport,
        vndAmount: p.transport,
        walletId,
        category: "Transport",
        note: p.note || "Daily Check-in: Transport",
        date: todayIso,
        createdAt: now + 1,
      });
    }
    if (p.other > 0) {
      txns.push({
        id: `su-oth-${now}`,
        type: "expense",
        amount: p.other,
        vndAmount: p.other,
        walletId,
        category: p.otherCategory || "Shopping",
        note: p.note || "Daily Check-in: Other",
        date: todayIso,
        createdAt: now + 2,
      });
    }
    if (p.savedToday > 0) {
      txns.push({
        id: `su-save-${now}`,
        type: "savings_deposit",
        amount: p.savedToday,
        vndAmount: p.savedToday,
        walletId,
        targetWalletId: "savings",
        note: "Daily Check-in: Saved",
        date: todayIso,
        createdAt: now + 3,
      });
    }
    if (p.incomeToday > 0) {
      txns.push({
        id: `su-inc-${now}`,
        type: "income",
        amount: p.incomeToday,
        vndAmount: p.incomeToday,
        walletId,
        note: "Daily Check-in: Income",
        date: todayIso,
        createdAt: now + 4,
      });
    }

    const summary: DailySummary = {
      id: `su-${todayIso}`,
      date: todayIso,
      spentToday: p.food + p.transport + p.other,
      savedToday: p.savedToday,
      incomeToday: p.incomeToday,
      liquidReconciled: p.liquidReconciled,
      note: p.note,
      verdictEn: p.verdictEn,
      verdictVi: p.verdictVi,
      createdAt: now,
    };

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

      <header className="hero-band">
        <div className="container">
          <TopNav
            theme={prefs.theme}
            onToggleTheme={() =>
              void store.setPref("theme", prefs.theme === "dark" ? "light" : "dark")
            }
            hideBalance={prefs.hideBalance}
            onToggleHideBalance={() => void store.setPref("hideBalance", !prefs.hideBalance)}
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
          <section className="analytics-grid" aria-label="Analytics">
            <NetWorthChart
              currentNetWorthVnd={nw.totalVnd}
              hideBalance={prefs.hideBalance}
              onHoverTooltip={handleHoverTooltip}
              onLeaveTooltip={handleLeaveTooltip}
            />
            <CashflowChart
              currentSpent={stats.spentMonth}
              currentSaved={stats.savedMonth}
              currentIncome={stats.incomeMonth}
              monthlyBudget={prefs.monthlyBudget}
              hideBalance={prefs.hideBalance}
              onHoverTooltip={handleHoverTooltip}
              onLeaveTooltip={handleLeaveTooltip}
            />
          </section>

          <div className="dashboard-grid">
            <div className="col-left-group">
              <SpendingCard categories={categories} hideBalance={prefs.hideBalance} />
              <LedgerCard
                transactions={transactions}
                wallets={wallets}
                searchInputRef={searchRef}
                hideBalance={prefs.hideBalance}
                onDeleteTransaction={(id) => void handleDeleteTransaction(id)}
                onEditTransaction={(tx) =>
                  setEntryModal({ open: true, type: tx.type, mode: "manual", editingTx: tx })
                }
              />
            </div>

            <div className="col-right-group">
              <WalletsCard
                wallets={wallets}
                transactions={transactions}
                nw={nw}
                usdMode={prefs.usdMode}
                hideBalance={prefs.hideBalance}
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
        hideBalance={prefs.hideBalance}
        onImportEmlFiles={handleImportEmlFiles}
        onSyncGmail={handleSyncGmail}
        onLogRecord={handleLogCardRecord}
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
        initialTransaction={entryModal.editingTx ?? null}
        onClose={() => setEntryModal((s) => ({ ...s, open: false }))}
        onSubmitEntry={entryModal.editingTx ? handleUpdateEntry : handleAddEntry}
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
          const now = Date.now();
          const starterGoals: SavingsGoal[] = [
            {
              id: "g-emergency",
              nameEn: "Emergency Fund",
              nameVi: "Quỹ dự phòng",
              saved: d.savingsBalance,
              target: Math.max(
                d.savingsBalance + d.monthlySavingsTarget * 3,
                d.monthlySavingsTarget * 6,
                30_000_000
              ),
              unit: "VND",
              createdAt: now,
            },
          ];
          if (d.goldGoalChi > 0 || d.streetGoldChi > 0) {
            starterGoals.push({
              id: "g-gold",
              nameEn: "Gold Accumulation",
              nameVi: "Tích lũy Vàng",
              saved: d.streetGoldChi,
              target: Math.max(d.goldGoalChi, d.streetGoldChi, 1),
              unit: "CHI",
              createdAt: now + 1,
            });
          }

          await store.finishOnboarding({
            wallets: [
              { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: d.acbBalance },
              { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: d.cakeDebt },
              { id: "vpbank", name: "VPBank Credit", type: "credit_card", currency: "VND", initialBalance: d.vpbankDebt },
              { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: d.cashBalance },
              { id: "savings", name: "Emergency Fund", type: "savings", currency: "VND", initialBalance: d.savingsBalance },
              {
                id: "street_gold",
                name: "Street Gold",
                type: "street_gold",
                currency: "CHI",
                initialBalance: d.streetGoldChi,
                costBasisVnd: d.streetGoldCostVnd,
              },
              { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: d.usdHeld },
            ],
            prefUpdates: {
              streetBuyChi: d.streetBuyChi,
              ...(d.streetBuyChi >= prefs.streetSellChi
                ? { streetSellChi: d.streetBuyChi + 370_000 }
                : {}),
              monthlyBudget: d.monthlyBudget,
              monthlySavingsTarget: d.monthlySavingsTarget,
              onboardingDone: true,
            },
            starterGoals,
          });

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
        onMarkKind={async (id, kind) => {
          await store.updateCardRecordKind(id, kind);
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
