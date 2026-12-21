import { z } from "zod";
import {
  backupPayloadSchema,
  cardEmailRecordSchema,
  savingsGoalSchema,
  transactionSchema,
  walletSchema,
} from "../src/domain/schemas.js";
import { jsonResponse, requireSession } from "./_lib/auth.js";
import {
  DEFAULT_WALLETS,
  ensureSchema,
  getSql,
  loadFullSnapshot,
  seedDefaultWalletsIfEmpty,
} from "./_lib/db.js";

const dailySummaryInputSchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  spentToday: z.number().nonnegative(),
  savedToday: z.number().nonnegative(),
  incomeToday: z.number().nonnegative(),
  liquidReconciled: z.number().optional(),
  note: z.string(),
  verdictEn: z.string(),
  verdictVi: z.string(),
  createdAt: z.number(),
});

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add_transaction"),
    transaction: transactionSchema,
  }),
  z.object({
    action: z.literal("update_transaction"),
    transaction: transactionSchema,
  }),
  z.object({
    action: z.literal("delete_transaction"),
    id: z.string().min(1),
  }),
  z.object({
    action: z.literal("put_wallets"),
    wallets: z.array(walletSchema),
  }),
  z.object({
    action: z.literal("set_preferences"),
    updates: z.record(z.unknown()),
  }),
  z.object({
    action: z.literal("put_card_records"),
    records: z.array(cardEmailRecordSchema),
  }),
  z.object({
    action: z.literal("update_card_record_kind"),
    id: z.string().min(1),
    kind: z.enum(["spend", "refund", "cancelled"]),
  }),
  z.object({
    action: z.literal("log_card_record"),
    recordId: z.string().min(1),
    transaction: transactionSchema,
  }),
  z.object({
    action: z.literal("unlog_card_record"),
    recordId: z.string().min(1),
    transactionId: z.string().min(1).optional(),
  }),
  z.object({
    action: z.literal("apply_sum_up"),
    transactions: z.array(transactionSchema),
    summary: dailySummaryInputSchema,
  }),
  z.object({
    action: z.literal("put_savings_goals"),
    goals: z.array(savingsGoalSchema),
    onlyIfEmpty: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("delete_savings_goal"),
    id: z.string().min(1),
  }),
  z.object({
    action: z.literal("seed_demo"),
  }),
  z.object({
    action: z.literal("import_backup"),
    payload: backupPayloadSchema,
  }),
  z.object({
    action: z.literal("reset_all"),
  }),
]);

export async function GET(request: Request): Promise<Response> {
  const user = await requireSession(request);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  try {
    await ensureSchema();
    await seedDefaultWalletsIfEmpty();
    const snapshot = await loadFullSnapshot();
    return jsonResponse(snapshot, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database load failed";
    return jsonResponse({ error: message }, 500);
  }
}

export async function POST(request: Request): Promise<Response> {
  const user = await requireSession(request);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "Content-Type must be application/json" }, 415);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: "Invalid request payload", issues: parsed.error.issues }, 400);
  }

  try {
    await ensureSchema();
    const sql = getSql();
    const data = parsed.data;
    let added: number | undefined;
    let importedCount: number | undefined;

    switch (data.action) {
      case "add_transaction": {
        const t = data.transaction;
        await sql`
          INSERT INTO transactions (id, type, amount, vnd_amount, wallet_id, target_wallet_id, category, note, date, created_at)
          VALUES (${t.id}, ${t.type}, ${t.amount}, ${t.vndAmount}, ${t.walletId}, ${t.targetWalletId ?? null}, ${t.category ?? null}, ${t.note}, ${t.date}, ${t.createdAt})
          ON CONFLICT (id) DO UPDATE SET
            type = EXCLUDED.type,
            amount = EXCLUDED.amount,
            vnd_amount = EXCLUDED.vnd_amount,
            wallet_id = EXCLUDED.wallet_id,
            target_wallet_id = EXCLUDED.target_wallet_id,
            category = EXCLUDED.category,
            note = EXCLUDED.note,
            date = EXCLUDED.date,
            created_at = EXCLUDED.created_at
        `;
        break;
      }

      case "update_transaction": {
        const t = data.transaction;
        await sql`
          UPDATE transactions
          SET type = ${t.type},
              amount = ${t.amount},
              vnd_amount = ${t.vndAmount},
              wallet_id = ${t.walletId},
              target_wallet_id = ${t.targetWalletId ?? null},
              category = ${t.category ?? null},
              note = ${t.note},
              date = ${t.date}
          WHERE id = ${t.id}
        `;
        break;
      }

      case "delete_transaction": {
        await sql`DELETE FROM transactions WHERE id = ${data.id}`;
        break;
      }

      case "put_wallets": {
        if (data.wallets.length > 0) {
          await sql.transaction(
            data.wallets.map(
              (w) => sql`
                INSERT INTO wallets (id, name, type, currency, initial_balance, cost_basis_vnd)
                VALUES (${w.id}, ${w.name}, ${w.type}, ${w.currency}, ${w.initialBalance}, ${w.costBasisVnd ?? null})
                ON CONFLICT (id) DO UPDATE SET
                  name = EXCLUDED.name,
                  type = EXCLUDED.type,
                  currency = EXCLUDED.currency,
                  initial_balance = EXCLUDED.initial_balance,
                  cost_basis_vnd = EXCLUDED.cost_basis_vnd
              `
            )
          );
        }
        break;
      }

      case "set_preferences": {
        const entries = Object.entries(data.updates);
        if (entries.length > 0) {
          await sql.transaction(
            entries.map(
              ([key, value]) => sql`
                INSERT INTO preferences (key, value)
                VALUES (${key}, ${JSON.stringify(value)}::jsonb)
                ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
              `
            )
          );
        }
        break;
      }

      case "put_card_records": {
        added = 0;
        for (const r of data.records) {
          const inserted = (await sql`
            INSERT INTO card_records (id, bank, card_label, date_time, date_iso, merchant, category, channel, amount, kind, message_id, logged)
            VALUES (${r.id}, ${r.bank}, ${r.cardLabel}, ${r.dateTime}, ${r.dateIso}, ${r.merchant}, ${r.category}, ${r.channel}, ${r.amount}, ${r.kind ?? "spend"}, ${r.messageId ?? null}, ${r.logged})
            ON CONFLICT (id) DO NOTHING
            RETURNING id
          `) as Array<{ id: string }>;
          if (inserted.length > 0) added++;
        }
        break;
      }

      case "update_card_record_kind": {
        await sql`
          UPDATE card_records
          SET kind = ${data.kind}
          WHERE id = ${data.id}
        `;
        break;
      }

      case "log_card_record": {
        const t = data.transaction;
        await sql.transaction([
          sql`UPDATE card_records SET logged = TRUE WHERE id = ${data.recordId}`,
          sql`
            INSERT INTO transactions (id, type, amount, vnd_amount, wallet_id, target_wallet_id, category, note, date, created_at)
            VALUES (${t.id}, ${t.type}, ${t.amount}, ${t.vndAmount}, ${t.walletId}, ${t.targetWalletId ?? null}, ${t.category ?? null}, ${t.note}, ${t.date}, ${t.createdAt})
            ON CONFLICT (id) DO NOTHING
          `,
        ]);
        break;
      }

      case "unlog_card_record": {
        const queries = [
          sql`UPDATE card_records SET logged = FALSE WHERE id = ${data.recordId}`,
        ];
        if (data.transactionId) {
          queries.push(sql`DELETE FROM transactions WHERE id = ${data.transactionId}`);
        }
        await sql.transaction(queries);
        break;
      }

      case "apply_sum_up": {
        const s = data.summary;
        await sql.transaction([
          ...data.transactions.map(
            (t) => sql`
              INSERT INTO transactions (id, type, amount, vnd_amount, wallet_id, target_wallet_id, category, note, date, created_at)
              VALUES (${t.id}, ${t.type}, ${t.amount}, ${t.vndAmount}, ${t.walletId}, ${t.targetWalletId ?? null}, ${t.category ?? null}, ${t.note}, ${t.date}, ${t.createdAt})
              ON CONFLICT (id) DO UPDATE SET
                amount = EXCLUDED.amount,
                vnd_amount = EXCLUDED.vnd_amount,
                note = EXCLUDED.note
            `
          ),
          sql`
            INSERT INTO daily_summaries (id, date, spent_today, saved_today, income_today, liquid_reconciled, note, verdict_en, verdict_vi, created_at)
            VALUES (${s.id}, ${s.date}, ${s.spentToday}, ${s.savedToday}, ${s.incomeToday}, ${s.liquidReconciled ?? null}, ${s.note}, ${s.verdictEn}, ${s.verdictVi}, ${s.createdAt})
            ON CONFLICT (id) DO UPDATE SET
              spent_today = EXCLUDED.spent_today,
              saved_today = EXCLUDED.saved_today,
              income_today = EXCLUDED.income_today,
              liquid_reconciled = EXCLUDED.liquid_reconciled,
              note = EXCLUDED.note,
              verdict_en = EXCLUDED.verdict_en,
              verdict_vi = EXCLUDED.verdict_vi,
              created_at = EXCLUDED.created_at
          `,
        ]);
        break;
      }

      case "put_savings_goals": {
        if (data.onlyIfEmpty) {
          const rows = (await sql`SELECT COUNT(*)::int AS cnt FROM savings_goals`) as Array<{
            cnt: number;
          }>;
          if ((rows[0]?.cnt ?? 0) > 0) break;
        }
        if (data.goals.length > 0) {
          await sql.transaction(
            data.goals.map(
              (g) => sql`
                INSERT INTO savings_goals (id, name_en, name_vi, saved, target, unit, target_date, created_at)
                VALUES (${g.id}, ${g.nameEn}, ${g.nameVi}, ${g.saved}, ${g.target}, ${g.unit}, ${g.targetDate ?? null}, ${g.createdAt})
                ON CONFLICT (id) DO UPDATE SET
                  name_en = EXCLUDED.name_en,
                  name_vi = EXCLUDED.name_vi,
                  saved = EXCLUDED.saved,
                  target = EXCLUDED.target,
                  unit = EXCLUDED.unit,
                  target_date = EXCLUDED.target_date,
                  created_at = EXCLUDED.created_at
              `
            )
          );
        }
        break;
      }

      case "delete_savings_goal": {
        await sql`DELETE FROM savings_goals WHERE id = ${data.id}`;
        break;
      }

      case "seed_demo": {
        const now = Date.now();
        const demoWallets = [
          { id: "acb", name: "ACB", type: "bank", currency: "VND", initialBalance: 47_695_000, costBasisVnd: null },
          { id: "cake", name: "Cake Credit", type: "credit_card", currency: "VND", initialBalance: 0, costBasisVnd: null },
          { id: "vpbank", name: "VPBank Credit", type: "credit_card", currency: "VND", initialBalance: 0, costBasisVnd: null },
          { id: "cash", name: "VND Cash", type: "cash", currency: "VND", initialBalance: 2_700_000, costBasisVnd: null },
          { id: "savings", name: "Emergency Fund", type: "savings", currency: "VND", initialBalance: 71_000_000, costBasisVnd: null },
          { id: "street_gold", name: "Street Gold", type: "street_gold", currency: "CHI", initialBalance: 4.0, costBasisVnd: 49_675_000 },
          { id: "usd", name: "USD Stash", type: "usd", currency: "USD", initialBalance: 250, costBasisVnd: null },
        ];
        const demoTxns = [
          { id: "demo-1", type: "expense", amount: 145_000, vndAmount: 145_000, walletId: "acb", targetWalletId: null, category: "Food & Dining", note: "Highlands & Lunch", date: "2026-12-13", createdAt: now - 1000 },
          { id: "demo-2", type: "income", amount: 3_500_000, vndAmount: 3_500_000, walletId: "acb", targetWalletId: null, category: null, note: "UI Audit Freelance", date: "2026-12-12", createdAt: now - 2000 },
          { id: "demo-3", type: "asset_trade", amount: 0.5, vndAmount: 6_875_000, walletId: "acb", targetWalletId: "street_gold", category: null, note: "Bought 0.5 chi Street Gold", date: "2026-12-11", createdAt: now - 3000 },
          { id: "demo-4", type: "savings_deposit", amount: 5_000_000, vndAmount: 5_000_000, walletId: "acb", targetWalletId: "savings", category: null, note: "Emergency Fund Deposit", date: "2026-12-10", createdAt: now - 4000 },
          { id: "demo-5", type: "expense", amount: 1_150_000, vndAmount: 1_150_000, walletId: "acb", targetWalletId: null, category: "Housing & Bills", note: "Electricity & Fiber", date: "2026-12-08", createdAt: now - 5000 },
          { id: "demo-6", type: "transfer", amount: 1_500_000, vndAmount: 1_500_000, walletId: "acb", targetWalletId: "cash", category: null, note: "ATM Cash Withdrawal", date: "2026-12-06", createdAt: now - 6000 },
        ];
        const demoGoals = [
          { id: "g-emergency", nameEn: "Emergency Fund", nameVi: "Quỹ dự phòng", saved: 50_000_000, target: 60_000_000, unit: "VND", createdAt: now - 3000 },
          { id: "g-gold", nameEn: "Gold Accumulation", nameVi: "Tích lũy Vàng", saved: 4.5, target: 5.0, unit: "CHI", createdAt: now - 2000 },
          { id: "g-trip", nameEn: "Da Nang Trip", nameVi: "Du lịch Đà Nẵng", saved: 6_000_000, target: 10_000_000, unit: "VND", createdAt: now - 1000 },
        ];
        const demoCards = [
          { id: "demo-rec-1", bank: "Cake", cardLabel: "Cake · ••8811", dateTime: "13/12/2026 07:33", dateIso: "2026-12-13", merchant: "Shopee VN", category: "Shopping", channel: "ECOM", amount: 1_777_930, kind: "spend", logged: true },
          { id: "demo-rec-2", bank: "VPBank", cardLabel: "VPBank Credit", dateTime: "11/12/2026 10:00", dateIso: "2026-12-11", merchant: "Grab* Ride", category: "Transport", channel: "Credit", amount: 61_540, kind: "spend", logged: true },
          { id: "demo-rec-3", bank: "Cake", cardLabel: "Cake · ••8811", dateTime: "09/12/2026 19:15", dateIso: "2026-12-09", merchant: "Highlands Coffee", category: "Food & Dining", channel: "POS", amount: 115_000, kind: "spend", logged: false },
        ];

        await sql.transaction([
          sql`DELETE FROM wallets`,
          sql`DELETE FROM transactions`,
          sql`DELETE FROM savings_goals`,
          sql`DELETE FROM card_records`,
          ...demoWallets.map(
            (w) => sql`
              INSERT INTO wallets (id, name, type, currency, initial_balance, cost_basis_vnd)
              VALUES (${w.id}, ${w.name}, ${w.type}, ${w.currency}, ${w.initialBalance}, ${w.costBasisVnd})
            `
          ),
          ...demoTxns.map(
            (t) => sql`
              INSERT INTO transactions (id, type, amount, vnd_amount, wallet_id, target_wallet_id, category, note, date, created_at)
              VALUES (${t.id}, ${t.type}, ${t.amount}, ${t.vndAmount}, ${t.walletId}, ${t.targetWalletId}, ${t.category}, ${t.note}, ${t.date}, ${t.createdAt})
            `
          ),
          ...demoGoals.map(
            (g) => sql`
              INSERT INTO savings_goals (id, name_en, name_vi, saved, target, unit, created_at)
              VALUES (${g.id}, ${g.nameEn}, ${g.nameVi}, ${g.saved}, ${g.target}, ${g.unit}, ${g.createdAt})
            `
          ),
          ...demoCards.map(
            (r) => sql`
              INSERT INTO card_records (id, bank, card_label, date_time, date_iso, merchant, category, channel, amount, kind, message_id, logged)
              VALUES (${r.id}, ${r.bank}, ${r.cardLabel}, ${r.dateTime}, ${r.dateIso}, ${r.merchant}, ${r.category}, ${r.channel}, ${r.amount}, ${r.kind}, ${null}, ${r.logged})
            `
          ),
          sql`
            INSERT INTO preferences (key, value) VALUES ('onboardingDone', 'true'::jsonb)
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
          `,
          sql`
            INSERT INTO preferences (key, value) VALUES ('tipStreak', '4'::jsonb)
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
          `,
          sql`
            INSERT INTO preferences (key, value) VALUES ('monthlyBudget', '15000000'::jsonb)
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
          `,
          sql`
            INSERT INTO preferences (key, value) VALUES ('monthlySavingsTarget', '10000000'::jsonb)
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
          `,
        ]);
        break;
      }

      case "import_backup": {
        const p = data.payload;
        await sql.transaction([
          sql`DELETE FROM wallets`,
          sql`DELETE FROM transactions`,
          sql`DELETE FROM savings_goals`,
          sql`DELETE FROM card_records`,
          ...p.wallets.map(
            (w) => sql`
              INSERT INTO wallets (id, name, type, currency, initial_balance, cost_basis_vnd)
              VALUES (${w.id}, ${w.name}, ${w.type}, ${w.currency}, ${w.initialBalance}, ${w.costBasisVnd ?? null})
            `
          ),
          ...p.transactions.map(
            (t) => sql`
              INSERT INTO transactions (id, type, amount, vnd_amount, wallet_id, target_wallet_id, category, note, date, created_at)
              VALUES (${t.id}, ${t.type}, ${t.amount}, ${t.vndAmount}, ${t.walletId}, ${t.targetWalletId ?? null}, ${t.category ?? null}, ${t.note}, ${t.date}, ${t.createdAt})
            `
          ),
          ...p.savingsGoals.map(
            (g) => sql`
              INSERT INTO savings_goals (id, name_en, name_vi, saved, target, unit, target_date, created_at)
              VALUES (${g.id}, ${g.nameEn}, ${g.nameVi}, ${g.saved}, ${g.target}, ${g.unit}, ${g.targetDate ?? null}, ${g.createdAt})
            `
          ),
          ...p.cardRecords.map(
            (r) => sql`
              INSERT INTO card_records (id, bank, card_label, date_time, date_iso, merchant, category, channel, amount, kind, message_id, logged)
              VALUES (${r.id}, ${r.bank}, ${r.cardLabel}, ${r.dateTime}, ${r.dateIso}, ${r.merchant}, ${r.category}, ${r.channel}, ${r.amount}, ${r.kind ?? "spend"}, ${r.messageId ?? null}, ${r.logged})
            `
          ),
          sql`
            INSERT INTO preferences (key, value) VALUES ('onboardingDone', 'true'::jsonb)
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
          `,
        ]);
        importedCount = p.transactions.length;
        break;
      }

      case "reset_all": {
        await sql.transaction([
          sql`DELETE FROM wallets`,
          sql`DELETE FROM transactions`,
          sql`DELETE FROM savings_goals`,
          sql`DELETE FROM card_records`,
          sql`DELETE FROM daily_summaries`,
          sql`DELETE FROM custom_tips`,
          sql`DELETE FROM preferences`,
          ...DEFAULT_WALLETS.map(
            (w) => sql`
              INSERT INTO wallets (id, name, type, currency, initial_balance, cost_basis_vnd)
              VALUES (${w.id}, ${w.name}, ${w.type}, ${w.currency}, ${w.initialBalance}, ${w.costBasisVnd ?? null})
            `
          ),
        ]);
        break;
      }
    }

    const snapshot = await loadFullSnapshot();
    return jsonResponse({ ok: true, added, importedCount, snapshot }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database write failed";
    return jsonResponse({ error: message }, 500);
  }
}
