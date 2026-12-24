import { useCallback, useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { backupPayloadSchema } from "../domain/schemas";
import type {
  CardEmailRecord,
  CardRecordKind,
  CustomTip,
  DailySummary,
  SavingsGoal,
  Transaction,
  UserPreferences,
  Wallet,
} from "../domain/types";
import {
  exportBackupJson,
  exportBackupPayloadJson,
  exportTransactionsCsv,
  exportTransactionsListCsv,
  importBackupJson,
} from "./backup";
import {
  fetchCloudSnapshot,
  fetchSession,
  IS_CLOUD_MODE,
  mutateCloudData,
  signInWithGoogleCredential,
  signOutCloud,
  type AuthUser,
  type CloudSnapshot,
} from "./cloud";
import {
  db,
  DEFAULT_PREFERENCES,
  getPreferences,
  resetAllData,
  seedDemoData,
  seedEmptyDefaultsIfNeeded,
  setPreference,
} from "./db";

export type AuthState = "loading" | "unauthenticated" | "authenticated";

const EMPTY_SNAPSHOT: CloudSnapshot = {
  wallets: [],
  transactions: [],
  savingsGoals: [],
  cardRecords: [],
  dailySummaries: [],
  customTips: [],
  preferences: {},
};

export function useAppStore() {
  const localWallets = useLiveQuery(
    () => (IS_CLOUD_MODE ? Promise.resolve([] as Wallet[]) : db.wallets.toArray()),
    [],
    [] as Wallet[]
  );
  const localTransactions = useLiveQuery(
    () =>
      IS_CLOUD_MODE
        ? Promise.resolve([] as Transaction[])
        : db.transactions.orderBy("createdAt").reverse().toArray(),
    [],
    [] as Transaction[]
  );
  const localGoals = useLiveQuery(
    () =>
      IS_CLOUD_MODE
        ? Promise.resolve([] as SavingsGoal[])
        : db.savingsGoals.orderBy("createdAt").toArray(),
    [],
    [] as SavingsGoal[]
  );
  const localCardRecords = useLiveQuery(
    () => (IS_CLOUD_MODE ? Promise.resolve([] as CardEmailRecord[]) : db.cardRecords.toArray()),
    [],
    [] as CardEmailRecord[]
  );
  const localCustomTips = useLiveQuery(
    () => (IS_CLOUD_MODE ? Promise.resolve([] as CustomTip[]) : db.customTips.toArray()),
    [],
    [] as CustomTip[]
  );
  const localPrefs = useLiveQuery(
    () => (IS_CLOUD_MODE ? Promise.resolve(DEFAULT_PREFERENCES) : getPreferences()),
    [],
    DEFAULT_PREFERENCES
  );

  const [authState, setAuthState] = useState<AuthState>(
    IS_CLOUD_MODE ? "loading" : "authenticated"
  );
  const [user, setUser] = useState<AuthUser | undefined>(undefined);
  const [dataLoading, setDataLoading] = useState<boolean>(true);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudData, setCloudData] = useState<CloudSnapshot>(EMPTY_SNAPSHOT);

  // Initialize local DB or check Cloud session
  useEffect(() => {
    if (!IS_CLOUD_MODE) {
      void (async () => {
        await seedEmptyDefaultsIfNeeded();
        setDataLoading(false);
      })();
      return;
    }

    let canceled = false;
    void (async () => {
      const session = await fetchSession();
      if (canceled) return;
      if (!session.authenticated || !session.user) {
        setAuthState("unauthenticated");
        setDataLoading(false);
        return;
      }

      setUser(session.user);
      setAuthState("authenticated");
      try {
        const snapshot = await fetchCloudSnapshot();
        if (!canceled) {
          setCloudData(snapshot);
          setCloudError(null);
        }
      } catch (err) {
        if (!canceled) {
          setCloudError(err instanceof Error ? err.message : "Failed to load cloud data");
        }
      } finally {
        if (!canceled) setDataLoading(false);
      }
    })();

    return () => {
      canceled = true;
    };
  }, []);

  const retryCloudLoad = useCallback(async () => {
    if (!IS_CLOUD_MODE) return;
    setDataLoading(true);
    setCloudError(null);
    try {
      const snapshot = await fetchCloudSnapshot();
      setCloudData(snapshot);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : "Failed to load cloud data");
    } finally {
      setDataLoading(false);
    }
  }, []);

  const signInWithGoogle = useCallback(async (credential: string) => {
    const authedUser = await signInWithGoogleCredential(credential);
    const snapshot = await fetchCloudSnapshot();
    setUser(authedUser);
    setCloudData(snapshot);
    setCloudError(null);
    setAuthState("authenticated");
    setDataLoading(false);
  }, []);

  const signOut = useCallback(async () => {
    await signOutCloud();
    setUser(undefined);
    setCloudData(EMPTY_SNAPSHOT);
    setCloudError(null);
    setAuthState("unauthenticated");
  }, []);

  const prefs: UserPreferences = IS_CLOUD_MODE
    ? {
        ...DEFAULT_PREFERENCES,
        ...cloudData.preferences,
        gmailClientId:
          cloudData.preferences.gmailClientId || DEFAULT_PREFERENCES.gmailClientId,
      }
    : localPrefs;

  const wallets = IS_CLOUD_MODE ? cloudData.wallets : localWallets;
  const transactions = IS_CLOUD_MODE ? cloudData.transactions : localTransactions;
  const goals = IS_CLOUD_MODE ? cloudData.savingsGoals : localGoals;
  const cardRecords = IS_CLOUD_MODE ? cloudData.cardRecords : localCardRecords;
  const customTips = IS_CLOUD_MODE ? cloudData.customTips : localCustomTips;

  const setPrefs = useCallback(async (updates: Partial<UserPreferences>) => {
    if (!IS_CLOUD_MODE) {
      for (const [k, v] of Object.entries(updates)) {
        await setPreference(k as keyof UserPreferences, v as never);
      }
      return;
    }
    setCloudData((cur) => ({
      ...cur,
      preferences: { ...cur.preferences, ...updates },
    }));
    const res = await mutateCloudData({ action: "set_preferences", updates });
    setCloudData(res.snapshot);
  }, []);

  const setPref = useCallback(
    async <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
      await setPrefs({ [key]: value } as Partial<UserPreferences>);
    },
    [setPrefs]
  );

  const addTransaction = useCallback(async (tx: Transaction) => {
    if (!IS_CLOUD_MODE) {
      await db.transactions.put(tx);
      return;
    }
    const res = await mutateCloudData({ action: "add_transaction", transaction: tx });
    setCloudData(res.snapshot);
  }, []);

  const deleteTransaction = useCallback(async (id: string) => {
    if (!IS_CLOUD_MODE) {
      await db.transactions.delete(id);
      return;
    }
    const res = await mutateCloudData({ action: "delete_transaction", id });
    setCloudData(res.snapshot);
  }, []);

  const updateTransaction = useCallback(async (tx: Transaction) => {
    if (!IS_CLOUD_MODE) {
      await db.transactions.put(tx);
      return;
    }
    const res = await mutateCloudData({ action: "update_transaction", transaction: tx });
    setCloudData(res.snapshot);
  }, []);

  const importCardRecords = useCallback(async (records: CardEmailRecord[]): Promise<number> => {
    if (!IS_CLOUD_MODE) {
      let added = 0;
      for (const r of records) {
        const existing = await db.cardRecords.get(r.id);
        if (!existing) {
          await db.cardRecords.put(r);
          added++;
        }
      }
      return added;
    }
    if (records.length === 0) return 0;
    const res = await mutateCloudData({ action: "put_card_records", records });
    setCloudData(res.snapshot);
    return res.added ?? 0;
  }, []);

  const updateCardRecordKind = useCallback(async (id: string, kind: CardRecordKind) => {
    if (!IS_CLOUD_MODE) {
      await db.cardRecords.update(id, { kind });
      return;
    }
    const res = await mutateCloudData({
      action: "update_card_record_kind",
      id,
      kind,
    });
    setCloudData(res.snapshot);
  }, []);

  const findLoggedCardTransactionId = (
    txns: Transaction[],
    rec: CardEmailRecord
  ): string | undefined => {
    const deterministicId = `tx-card-${rec.id}`;
    const exact = txns.find((t) => t.id === deterministicId);
    if (exact) return exact.id;

    const cardWalletId = rec.bank === "Cake" ? "cake" : "vpbank";
    const match = txns.find(
      (tx) =>
        tx.date === rec.dateIso &&
        tx.amount === rec.amount &&
        (tx.walletId === cardWalletId || tx.targetWalletId === cardWalletId) &&
        (tx.note === rec.merchant ||
          tx.note === `[Refund] ${rec.merchant}` ||
          tx.note === `[Cancelled] ${rec.merchant}`)
    );
    return match?.id;
  };

  const logCardRecord = useCallback(async (rec: CardEmailRecord) => {
    const isCompensation = rec.kind === "refund" || rec.kind === "cancelled";
    const cardWalletId = rec.bank === "Cake" ? "cake" : "vpbank";
    const txId = `tx-card-${rec.id}`;
    const tx: Transaction = isCompensation
      ? {
          id: txId,
          type: "transfer",
          amount: rec.amount,
          vndAmount: rec.amount,
          walletId: "card_refund",
          targetWalletId: cardWalletId,
          category: rec.category,
          note: `[${rec.kind === "cancelled" ? "Cancelled" : "Refund"}] ${rec.merchant}`,
          date: rec.dateIso,
          createdAt: Date.now(),
        }
      : {
          id: txId,
          type: "expense",
          amount: rec.amount,
          vndAmount: rec.amount,
          walletId: cardWalletId,
          category: rec.category,
          note: rec.merchant,
          date: rec.dateIso,
          createdAt: Date.now(),
        };
    if (!IS_CLOUD_MODE) {
      await db.transaction("rw", [db.cardRecords, db.transactions], async () => {
        await db.cardRecords.update(rec.id, { logged: true });
        await db.transactions.put(tx);
      });
      return;
    }
    const res = await mutateCloudData({
      action: "log_card_record",
      recordId: rec.id,
      transaction: tx,
    });
    setCloudData(res.snapshot);
  }, []);

  const unlogCardRecord = useCallback(
    async (rec: CardEmailRecord) => {
      if (!IS_CLOUD_MODE) {
        await db.transaction("rw", [db.cardRecords, db.transactions], async () => {
          const allTx = await db.transactions.toArray();
          const txId = findLoggedCardTransactionId(allTx, rec);
          await db.cardRecords.update(rec.id, { logged: false });
          if (txId) {
            await db.transactions.delete(txId);
          }
        });
        return;
      }
      const txId = findLoggedCardTransactionId(transactions, rec);
      const res = await mutateCloudData({
        action: "unlog_card_record",
        recordId: rec.id,
        transactionId: txId,
      });
      setCloudData(res.snapshot);
    },
    [transactions]
  );

  const applyStatementImport = useCallback(
    async (payload: {
      cardRecords: CardEmailRecord[];
      transactions: Transaction[];
      markLoggedIds?: string[];
      deleteCardRecordIds?: string[];
      deleteTransactionIds?: string[];
    }) => {
      if (!IS_CLOUD_MODE) {
        await db.transaction("rw", [db.cardRecords, db.transactions], async () => {
          if (payload.deleteCardRecordIds?.length) {
            await db.cardRecords.bulkDelete(payload.deleteCardRecordIds);
          }
          if (payload.deleteTransactionIds?.length) {
            await db.transactions.bulkDelete(payload.deleteTransactionIds);
          }
          if (payload.cardRecords.length > 0) {
            await db.cardRecords.bulkPut(payload.cardRecords);
          }
          for (const id of payload.markLoggedIds ?? []) {
            await db.cardRecords.update(id, { logged: true });
          }
          if (payload.transactions.length > 0) {
            await db.transactions.bulkPut(payload.transactions);
          }
        });
        return;
      }
      const res = await mutateCloudData({
        action: "apply_statement_import",
        cardRecords: payload.cardRecords,
        transactions: payload.transactions,
        markLoggedIds: payload.markLoggedIds ?? [],
        deleteCardRecordIds: payload.deleteCardRecordIds ?? [],
        deleteTransactionIds: payload.deleteTransactionIds ?? [],
      });
      setCloudData(res.snapshot);
    },
    []
  );

  const applySumUp = useCallback(
    async (txns: Transaction[], summary: DailySummary) => {
      if (!IS_CLOUD_MODE) {
        await db.transaction("rw", [db.transactions, db.dailySummaries], async () => {
          if (txns.length > 0) await db.transactions.bulkPut(txns);
          await db.dailySummaries.put(summary);
        });
        return;
      }
      const res = await mutateCloudData({
        action: "apply_sum_up",
        transactions: txns,
        summary,
      });
      setCloudData(res.snapshot);
    },
    []
  );

  const saveGoal = useCallback(async (goal: SavingsGoal) => {
    if (!IS_CLOUD_MODE) {
      await db.savingsGoals.put(goal);
      return;
    }
    const res = await mutateCloudData({
      action: "put_savings_goals",
      goals: [goal],
    });
    setCloudData(res.snapshot);
  }, []);

  const deleteGoal = useCallback(async (id: string) => {
    if (!IS_CLOUD_MODE) {
      await db.savingsGoals.delete(id);
      return;
    }
    const res = await mutateCloudData({
      action: "delete_savings_goal",
      id,
    });
    setCloudData(res.snapshot);
  }, []);

  const finishOnboarding = useCallback(
    async (params: {
      wallets: Wallet[];
      prefUpdates: Partial<UserPreferences>;
      starterGoals: SavingsGoal[];
    }) => {
      if (!IS_CLOUD_MODE) {
        await db.wallets.bulkPut(params.wallets);
        for (const [k, v] of Object.entries(params.prefUpdates)) {
          await setPreference(k as keyof UserPreferences, v as never);
        }
        if ((await db.savingsGoals.count()) === 0 && params.starterGoals.length > 0) {
          await db.savingsGoals.bulkPut(params.starterGoals);
        }
        return;
      }

      await mutateCloudData({ action: "put_wallets", wallets: params.wallets });
      if (params.starterGoals.length > 0) {
        await mutateCloudData({
          action: "put_savings_goals",
          goals: params.starterGoals,
          onlyIfEmpty: true,
        });
      }
      const res = await mutateCloudData({
        action: "set_preferences",
        updates: params.prefUpdates,
      });
      setCloudData(res.snapshot);
    },
    []
  );

  const loadDemo = useCallback(async () => {
    if (!IS_CLOUD_MODE) {
      await seedDemoData();
      return;
    }
    const res = await mutateCloudData({ action: "seed_demo" });
    setCloudData(res.snapshot);
  }, []);

  const resetAll = useCallback(async () => {
    if (!IS_CLOUD_MODE) {
      await resetAllData();
      return;
    }
    const res = await mutateCloudData({ action: "reset_all" });
    setCloudData(res.snapshot);
  }, []);

  const exportJson = useCallback(async () => {
    if (!IS_CLOUD_MODE) {
      await exportBackupJson();
      return;
    }
    await exportBackupPayloadJson({
      wallets,
      transactions,
      savingsGoals: goals,
      cardRecords,
    });
    await setPref("lastBackupAt", Date.now());
  }, [wallets, transactions, goals, cardRecords, setPref]);

  const importJson = useCallback(async (rawText: string): Promise<number> => {
    if (!IS_CLOUD_MODE) {
      return importBackupJson(rawText);
    }
    const payload = backupPayloadSchema.parse(JSON.parse(rawText));
    const res = await mutateCloudData({ action: "import_backup", payload });
    setCloudData(res.snapshot);
    return res.importedCount ?? payload.transactions.length;
  }, []);

  const exportCsv = useCallback(async () => {
    if (!IS_CLOUD_MODE) {
      await exportTransactionsCsv();
      return;
    }
    exportTransactionsListCsv(transactions);
  }, [transactions]);

  return {
    cloudMode: IS_CLOUD_MODE,
    authState,
    user,
    dataLoading,
    cloudError,
    retryCloudLoad,
    wallets,
    transactions,
    goals,
    cardRecords,
    customTips,
    prefs,
    signInWithGoogle,
    signOut,
    setPref,
    setPrefs,
    addTransaction,
    deleteTransaction,
    updateTransaction,
    importCardRecords,
    updateCardRecordKind,
    logCardRecord,
    unlogCardRecord,
    applyStatementImport,
    applySumUp,
    saveGoal,
    deleteGoal,
    finishOnboarding,
    loadDemo,
    resetAll,
    exportJson,
    importJson,
    exportCsv,
  };
}
