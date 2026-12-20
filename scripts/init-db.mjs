#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL.trim();
  for (const file of [".env.local", ".env"]) {
    const p = path.join(process.cwd(), file);
    if (!fs.existsSync(p)) continue;
    const match = fs.readFileSync(p, "utf8").match(/^DATABASE_URL=(.+)$/m);
    if (match) return match[1].trim().replace(/^["']|["']$/g, "");
  }
  return "";
}

const DEFAULT_WALLETS = [
  ["acb", "ACB", "bank", "VND", 0, null],
  ["cake", "Cake Credit", "credit_card", "VND", 0, null],
  ["vpbank", "VPBank Credit", "credit_card", "VND", 0, null],
  ["cash", "VND Cash", "cash", "VND", 0, null],
  ["savings", "Savings Vault", "savings", "VND", 0, null],
  ["street_gold", "Street Gold", "street_gold", "CHI", 0, 0],
  ["usd", "USD Stash", "usd", "USD", 0, null],
];

async function main() {
  const url = loadDatabaseUrl();
  if (!url) {
    throw new Error("Missing DATABASE_URL in environment or .env.local");
  }

  const sql = neon(url);

  await sql`
    CREATE TABLE IF NOT EXISTS wallets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      currency TEXT NOT NULL,
      initial_balance DOUBLE PRECISION NOT NULL DEFAULT 0,
      cost_basis_vnd DOUBLE PRECISION
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      amount DOUBLE PRECISION NOT NULL,
      vnd_amount DOUBLE PRECISION NOT NULL,
      wallet_id TEXT NOT NULL,
      target_wallet_id TEXT,
      category TEXT,
      note TEXT NOT NULL,
      date TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY,
      name_en TEXT NOT NULL,
      name_vi TEXT NOT NULL,
      saved DOUBLE PRECISION NOT NULL DEFAULT 0,
      target DOUBLE PRECISION NOT NULL,
      unit TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS card_records (
      id TEXT PRIMARY KEY,
      bank TEXT NOT NULL,
      card_label TEXT NOT NULL,
      date_time TEXT NOT NULL,
      date_iso TEXT NOT NULL,
      merchant TEXT NOT NULL,
      category TEXT NOT NULL,
      channel TEXT NOT NULL,
      amount DOUBLE PRECISION NOT NULL,
      message_id TEXT,
      logged BOOLEAN NOT NULL DEFAULT FALSE
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS daily_summaries (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      spent_today DOUBLE PRECISION NOT NULL,
      saved_today DOUBLE PRECISION NOT NULL,
      income_today DOUBLE PRECISION NOT NULL,
      liquid_reconciled DOUBLE PRECISION,
      note TEXT NOT NULL DEFAULT '',
      verdict_en TEXT NOT NULL,
      verdict_vi TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS custom_tips (
      id TEXT PRIMARY KEY,
      title_en TEXT NOT NULL,
      title_vi TEXT NOT NULL,
      yield_text TEXT NOT NULL,
      time_text TEXT NOT NULL,
      steps_en JSONB NOT NULL,
      steps_vi JSONB NOT NULL,
      created_at BIGINT NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS preferences (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL
    )
  `;

  const [{ cnt }] = await sql`SELECT COUNT(*)::int AS cnt FROM wallets`;
  if (cnt === 0) {
    await sql.transaction(
      DEFAULT_WALLETS.map(
        ([id, name, type, currency, initialBalance, costBasisVnd]) => sql`
          INSERT INTO wallets (id, name, type, currency, initial_balance, cost_basis_vnd)
          VALUES (${id}, ${name}, ${type}, ${currency}, ${initialBalance}, ${costBasisVnd})
          ON CONFLICT (id) DO NOTHING
        `
      )
    );
  }

  console.log("MulaKeepr Postgres schema & default wallets ready.");
}

main().catch((err) => {
  console.error("DB init failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
