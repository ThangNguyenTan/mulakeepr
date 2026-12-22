import { z } from "zod";
import {
  backupPayloadSchema,
  cardEmailRecordSchema,
  savingsGoalSchema,
  transactionSchema,
  walletSchema,
} from "../src/domain/schemas.js";
import { createDemoDataset } from "../src/domain/seedData.js";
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
    action: z.literal("apply_statement_import"),
    cardRecords: z.array(cardEmailRecordSchema),
    transactions: z.array(transactionSchema),
    markLoggedIds: z.array(z.string().min(1)).optional().default([]),
    deleteCardRecordIds: z.array(z.string().min(1)).optional().default([]),
    deleteTransactionIds: z.array(z.string().min(1)).optional().default([]),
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

      case "apply_statement_import": {
        const queries = [
          ...(data.deleteCardRecordIds.length > 0
            ? [sql`DELETE FROM card_records WHERE id = ANY(${data.deleteCardRecordIds})`]
            : []),
          ...(data.deleteTransactionIds.length > 0
            ? [sql`DELETE FROM transactions WHERE id = ANY(${data.deleteTransactionIds})`]
            : []),
          ...data.cardRecords.map(
            (r) => sql`
              INSERT INTO card_records (id, bank, card_label, date_time, date_iso, merchant, category, channel, amount, kind, message_id, logged)
              VALUES (${r.id}, ${r.bank}, ${r.cardLabel}, ${r.dateTime}, ${r.dateIso}, ${r.merchant}, ${r.category}, ${r.channel}, ${r.amount}, ${r.kind ?? "spend"}, ${r.messageId ?? null}, ${r.logged})
              ON CONFLICT (id) DO UPDATE SET
                bank = EXCLUDED.bank,
                card_label = EXCLUDED.card_label,
                date_time = EXCLUDED.date_time,
                date_iso = EXCLUDED.date_iso,
                merchant = EXCLUDED.merchant,
                category = EXCLUDED.category,
                channel = EXCLUDED.channel,
                amount = EXCLUDED.amount,
                kind = EXCLUDED.kind,
                message_id = EXCLUDED.message_id,
                logged = EXCLUDED.logged
            `
          ),
          ...data.markLoggedIds.map(
            (id) => sql`UPDATE card_records SET logged = TRUE WHERE id = ${id}`
          ),
          ...data.transactions.map(
            (t) => sql`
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
            `
          ),
        ];
        if (queries.length > 0) {
          await sql.transaction(queries);
        }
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
        const demo = createDemoDataset();

        await sql.transaction([
          sql`DELETE FROM wallets`,
          sql`DELETE FROM transactions`,
          sql`DELETE FROM savings_goals`,
          sql`DELETE FROM card_records`,
          ...demo.wallets.map(
            (w) => sql`
              INSERT INTO wallets (id, name, type, currency, initial_balance, cost_basis_vnd)
              VALUES (${w.id}, ${w.name}, ${w.type}, ${w.currency}, ${w.initialBalance}, ${w.costBasisVnd ?? null})
            `
          ),
          ...demo.transactions.map(
            (t) => sql`
              INSERT INTO transactions (id, type, amount, vnd_amount, wallet_id, target_wallet_id, category, note, date, created_at)
              VALUES (${t.id}, ${t.type}, ${t.amount}, ${t.vndAmount}, ${t.walletId}, ${t.targetWalletId ?? null}, ${t.category ?? null}, ${t.note}, ${t.date}, ${t.createdAt})
            `
          ),
          ...demo.savingsGoals.map(
            (g) => sql`
              INSERT INTO savings_goals (id, name_en, name_vi, saved, target, unit, created_at)
              VALUES (${g.id}, ${g.nameEn}, ${g.nameVi}, ${g.saved}, ${g.target}, ${g.unit}, ${g.createdAt})
            `
          ),
          ...demo.cardRecords.map(
            (r) => sql`
              INSERT INTO card_records (id, bank, card_label, date_time, date_iso, merchant, category, channel, amount, kind, message_id, logged)
              VALUES (${r.id}, ${r.bank}, ${r.cardLabel}, ${r.dateTime}, ${r.dateIso}, ${r.merchant}, ${r.category}, ${r.channel}, ${r.amount}, ${r.kind ?? "spend"}, ${null}, ${r.logged})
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
