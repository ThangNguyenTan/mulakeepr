import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { parseBankEml } from "./domain/bankEmailParser";
import {
  computeCategoryBreakdown,
  computeMonthlyStats,
  computeNetWorth,
} from "./domain/finance";
import type {
  CardEmailRecord,
  ExpenseCategory,
  MarketRates,
  TransactionType,
  UserPreferences,
} from "./domain/types";
import { I18nProvider } from "./i18n/I18nContext";
import {
  db,
  DEFAULT_PREFERENCES,
  getPreferences,
  resetAllData,
  seedDemoData,
  seedEmptyDefaultsIfNeeded,
  setPreference,
} from "./storage/db";
import { exportBackupJson, exportTransactionsCsv, importBackupJson } from "./storage/backup";
import { loadMarketRates } from "./services/markets";
import { syncCardAlertsFromGmail } from "./services/gmail";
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

export function App() {
  const wallets = useLiveQuery(() => db.wallets.toArray(), [], []);
  const transactions = useLiveQuery(
    () => db.transactions.orderBy("createdAt").reverse().toArray(),
    [],
    []
  );
  const goals = useLiveQuery(() => db.savingsGoals.orderBy("createdAt").toArray(), [], []);
  const cardRecords = useLiveQuery(() => db.cardRecords.toArray(), [], []);
  const customTips = useLiveQuery(() => db.customTips.toArray(), [], []);
  const prefs = useLiveQuery(() => getPreferences(), [], DEFAULT_PREFERENCES);

  const [rates, setRates] = useState<MarketRates>({
    streetBuyChi: DEFAULT_PREFERENCES.streetBuyChi,
    streetSellChi: DEFAULT_PREFERENCES.streetSellChi,
    usdMarket: 26_075,
    usdStreet: DEFAULT_PREFERENCES.usdStreet,
    usdUpdatedAt: Date.now(),
    usdSource: "cached",
    goldHistory: [],
    usdHistory: [],
  });

  const [entryModal, setEntryModal] = useState<{
    open: boolean;
    type: TransactionType;
    mode: "manual" | "ocr";
  }>({ open: false, type: "expense", mode: "manual" });

  const [sumUpOpen, setSumUpOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; html: string } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Initialize local DB & show Onboarding on first empty run
  useEffect(() => {
    void (async () => {
      await seedEmptyDefaultsIfNeeded();
      const currentPrefs = await getPreferences();
      if (!currentPrefs.onboardingDone) {
        setOnboardingOpen(true);
      }
    })();
  }, []);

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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEntryModal((s) => ({ ...s, open: false }));
        setSumUpOpen(false);
        setOnboardingOpen(false);
        setSettingsOpen(false);
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setEntryModal({ open: true, type: "expense", mode: "manual" });
      } else if (e.key.toLowerCase() === "h") {
        void setPreference("hideBalance", !prefs.hideBalance);
      } else if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prefs.hideBalance]);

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

    await db.transactions.put({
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

  const handleImportEmlFiles = async (files: FileList) => {
    let added = 0;
    for (const file of Array.from(files)) {
      const text = await file.text();
      const parsed = parseBankEml(text);
      if (parsed) {
        const existing = await db.cardRecords.get(parsed.id);
        if (!existing) {
          await db.cardRecords.put(parsed);
          added++;
        }
      }
    }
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

  const handleSyncGmail = async () => {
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
      const recs = await syncCardAlertsFromGmail(prefs.gmailClientId);
      let added = 0;
      for (const r of recs) {
        const existing = await db.cardRecords.get(r.id);
        if (!existing) {
          await db.cardRecords.put(r);
          added++;
        }
      }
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
    await db.transaction("rw", [db.cardRecords, db.transactions], async () => {
      await db.cardRecords.update(rec.id, { logged: true });
      await db.transactions.put({
        id: `tx-card-${Date.now()}`,
        type: "expense",
        amount: rec.amount,
        vndAmount: rec.amount,
        walletId: rec.bank === "Cake" ? "cake" : "vpbank",
        category: rec.category,
        note: rec.merchant,
        date: rec.dateIso,
        createdAt: Date.now(),
      });
    });
    showToast(
      prefs.lang === "vi" ? `Đã ghi ${rec.merchant} vào sổ` : `Logged ${rec.merchant} to ledger`
    );
  };

  const handleApplySumUp = async (p: {
    food: number;
    transport: number;
    other: number;
    savedToday: number;
    incomeToday: number;
    liquidReconciled: number;
    note: string;
    verdictEn: string;
    verdictVi: string;
  }) => {
    const now = Date.now();
    await db.transaction("rw", [db.transactions, db.dailySummaries], async () => {
      if (p.food > 0) {
        await db.transactions.put({
          id: `su-food-${now}`,
          type: "expense",
          amount: p.food,
          vndAmount: p.food,
          walletId: "acb",
          category: "Food & Dining",
          note: p.note || "Daily Check-in: Food",
          date: todayIso,
          createdAt: now,
        });
      }
      if (p.transport > 0) {
        await db.transactions.put({
          id: `su-tr-${now}`,
          type: "expense",
          amount: p.transport,
          vndAmount: p.transport,
          walletId: "acb",
          category: "Transport",
          note: p.note || "Daily Check-in: Transport",
          date: todayIso,
          createdAt: now + 1,
        });
      }
      if (p.other > 0) {
        await db.transactions.put({
          id: `su-oth-${now}`,
          type: "expense",
          amount: p.other,
          vndAmount: p.other,
          walletId: "acb",
          category: "Shopping",
          note: p.note || "Daily Check-in: Other",
          date: todayIso,
          createdAt: now + 2,
        });
      }
      if (p.savedToday > 0) {
        await db.transactions.put({
          id: `su-save-${now}`,
          type: "savings_deposit",
          amount: p.savedToday,
          vndAmount: p.savedToday,
          walletId: "acb",
          targetWalletId: "savings",
          note: "Daily Check-in: Saved",
          date: todayIso,
          createdAt: now + 3,
        });
      }
      if (p.incomeToday > 0) {
        await db.transactions.put({
          id: `su-inc-${now}`,
          type: "income",
          amount: p.incomeToday,
          vndAmount: p.incomeToday,
          walletId: "acb",
          note: "Daily Check-in: Income",
          date: todayIso,
          createdAt: now + 4,
        });
      }

      await db.dailySummaries.put({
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
      });
    });
    showToast(prefs.lang === "vi" ? "Đã cập nhật tổng kết hôm nay" : "Daily summary saved");
  };

  return (
    <I18nProvider
      lang={prefs.lang}
      setLang={(l) => {
        void setPreference("lang", l);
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
            hideBalance={prefs.hideBalance}
            onToggleHideBalance={() => void setPreference("hideBalance", !prefs.hideBalance)}
            onOpenScan={() => setEntryModal({ open: true, type: "expense", mode: "ocr" })}
            onOpenSettings={() => setSettingsOpen(true)}
          />

          <NetWorthHero
            nw={nw}
            stats={stats}
            nwUnit={prefs.nwUnit}
            onChangeNwUnit={(u) => void setPreference("nwUnit", u)}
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
              onChangeGoldUnit={(u) => void setPreference("goldUnit", u)}
              onSaveQuote={(buy, sell) => {
                void setPreference("streetBuyChi", buy);
                void setPreference("streetSellChi", sell);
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
              onChangeUsdMode={(m) => void setPreference("usdMode", m)}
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
              onHoverTooltip={handleHoverTooltip}
              onLeaveTooltip={handleLeaveTooltip}
            />
          </section>

          <div className="dashboard-grid">
            <div className="col-left-group">
              <SpendingCard categories={categories} />
              <LedgerCard
                transactions={transactions}
                wallets={wallets}
                searchInputRef={searchRef}
                onDeleteTransaction={(id) => {
                  void db.transactions.delete(id);
                }}
              />
            </div>

            <div className="col-right-group">
              <WalletsCard
                wallets={wallets}
                transactions={transactions}
                nw={nw}
                usdMode={prefs.usdMode}
              />
              <SavingsGoalsCard
                goals={goals}
                onContribute={() =>
                  setEntryModal({ open: true, type: "savings_deposit", mode: "manual" })
                }
              />
            </div>
          </div>
        </div>
      </main>

      <CardRecordsBand
        records={cardRecords}
        onImportEmlFiles={handleImportEmlFiles}
        onSyncGmail={handleSyncGmail}
        onLogRecord={handleLogCardRecord}
      />

      <DailyTipBand
        todayIso={todayIso}
        streak={prefs.tipStreak}
        safeDailyPace={stats.safeDailyPace}
        savedTipIds={prefs.savedTipIds}
        customTips={customTips}
        onMarkDone={() => {
          void setPreference("tipStreak", prefs.tipStreak + 1);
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
          void setPreference("savedTipIds", next);
        }}
      />

      <Footer
        lastBackupAt={prefs.lastBackupAt}
        onExportJson={() => void exportBackupJson()}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <EntryModal
        open={entryModal.open}
        initialType={entryModal.type}
        initialMode={entryModal.mode}
        wallets={wallets}
        streetBuyChi={rates.streetBuyChi}
        usdRate={activeUsdRate}
        onClose={() => setEntryModal((s) => ({ ...s, open: false }))}
        onSubmitEntry={handleAddEntry}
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
        onClose={() => setSumUpOpen(false)}
        onApplySumUp={handleApplySumUp}
      />

      <OnboardingModal
        open={onboardingOpen}
        onClose={() => {
          void setPreference("onboardingDone", true);
          setOnboardingOpen(false);
        }}
        onLoadDemo={async () => {
          await seedDemoData();
          showToast(prefs.lang === "vi" ? "Đã tải dữ liệu mẫu" : "Demo data loaded");
        }}
        onFinishSetup={async (d) => {
          await db.wallets.bulkPut([
            { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: d.acbBalance },
            { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: d.cakeDebt },
            { id: "vpbank", name: "VPBank Credit", type: "credit_card", currency: "VND", initialBalance: d.vpbankDebt },
            { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: d.cashBalance },
            { id: "savings", name: "Savings Vault", type: "savings", currency: "VND", initialBalance: d.savingsBalance },
            {
              id: "street_gold",
              name: "Street Gold",
              type: "street_gold",
              currency: "CHI",
              initialBalance: d.streetGoldChi,
              costBasisVnd: d.streetGoldCostVnd,
            },
            { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: d.usdHeld },
          ]);
          await setPreference("monthlyBudget", d.monthlyBudget);
          await setPreference("monthlySavingsTarget", d.monthlySavingsTarget);
          await setPreference("onboardingDone", true);
          showToast(prefs.lang === "vi" ? "Đã lưu thiết lập ban đầu" : "Financial setup saved");
        }}
      />

      <SettingsBackupModal
        open={settingsOpen}
        prefs={prefs}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={async (updates) => {
          for (const [k, v] of Object.entries(updates)) {
            await setPreference(k as keyof UserPreferences, v as never);
          }
          showToast(prefs.lang === "vi" ? "Đã lưu cài đặt" : "Settings saved");
        }}
        onExportJson={exportBackupJson}
        onImportJson={async (txt) => {
          const count = await importBackupJson(txt);
          showToast(
            prefs.lang === "vi" ? `Đã khôi phục ${count} giao dịch` : `Restored ${count} entries`
          );
        }}
        onExportCsv={exportTransactionsCsv}
        onRerunOnboarding={() => setOnboardingOpen(true)}
        onResetAll={async () => {
          await resetAllData();
          showToast(prefs.lang === "vi" ? "Đã xóa dữ liệu cục bộ" : "Local data reset");
        }}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </I18nProvider>
  );
}
export default App;
