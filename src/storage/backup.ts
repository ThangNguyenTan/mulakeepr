import { backupPayloadSchema } from "../domain/schemas";
import type { CardEmailRecord, SavingsGoal, Transaction, Wallet } from "../domain/types";
import { db, setPreference } from "./db";

export interface ExportDataInput {
  wallets: Wallet[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  cardRecords: CardEmailRecord[];
}

export async function exportBackupPayloadJson(data: ExportDataInput): Promise<void> {
  const payload = {
    version: 1 as const,
    exportedAt: Date.now(),
    wallets: data.wallets,
    transactions: data.transactions,
    savingsGoals: data.savingsGoals,
    cardRecords: data.cardRecords,
  };

  const json = JSON.stringify(payload, null, 2);
  const filename = `mulakeepr-backup-${new Date().toISOString().slice(0, 10)}.json`;

  const w = window as unknown as {
    showSaveFilePicker?: (opts: unknown) => Promise<{
      createWritable: () => Promise<{
        write: (data: string) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  };

  if (w.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: "JSON Backup",
            accept: { "application/json": [".json"] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      return;
    } catch {
      // User canceled or unsupported; fall back to download
    }
  }

  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportBackupJson(): Promise<void> {
  const [wallets, transactions, savingsGoals, cardRecords] = await Promise.all([
    db.wallets.toArray(),
    db.transactions.toArray(),
    db.savingsGoals.toArray(),
    db.cardRecords.toArray(),
  ]);

  await exportBackupPayloadJson({ wallets, transactions, savingsGoals, cardRecords });
  await setPreference("lastBackupAt", Date.now());
}

export async function importBackupJson(rawText: string): Promise<number> {
  const parsed = backupPayloadSchema.parse(JSON.parse(rawText));

  await db.transaction(
    "rw",
    [db.wallets, db.transactions, db.savingsGoals, db.cardRecords],
    async () => {
      await db.wallets.clear();
      await db.transactions.clear();
      await db.savingsGoals.clear();
      await db.cardRecords.clear();

      await db.wallets.bulkPut(parsed.wallets);
      await db.transactions.bulkPut(parsed.transactions);
      await db.savingsGoals.bulkPut(parsed.savingsGoals);
      if (parsed.cardRecords.length > 0) {
        await db.cardRecords.bulkPut(parsed.cardRecords);
      }
    }
  );

  await setPreference("onboardingDone", true);
  return parsed.transactions.length;
}

export function exportTransactionsListCsv(txns: Transaction[]): void {
  const sorted = [...txns].sort((a, b) => b.date.localeCompare(a.date));
  const header = "Date,Type,Wallet,Category,Note,Amount,VND_Amount";
  const rows = sorted.map((t) =>
    [
      t.date,
      t.type,
      `"${t.walletId.replace(/"/g, '""')}"`,
      `"${(t.category || "").replace(/"/g, '""')}"`,
      `"${t.note.replace(/"/g, '""')}"`,
      t.amount,
      t.vndAmount,
    ].join(",")
  );

  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `mulakeepr-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportTransactionsCsv(): Promise<void> {
  const txns = await db.transactions.orderBy("date").reverse().toArray();
  exportTransactionsListCsv(txns);
}
