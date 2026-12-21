import type { ExpenseCategory, TransactionType, Wallet } from "./types";

export interface QuickEntryParsed {
  type: TransactionType;
  amountVnd: number;
  walletId: string;
  targetWalletId?: string;
  category?: ExpenseCategory;
  note: string;
}

const AMOUNT_TOKEN_RE = /^([+-])?(\d+(?:[.,]\d+)?)(k|m|tr)?$/i;

const WALLET_ALIASES: Array<{ match: RegExp; id: string }> = [
  { match: /^(acb)$/i, id: "acb" },
  { match: /^(cake)$/i, id: "cake" },
  { match: /^(vpbank|vpb|vp)$/i, id: "vpbank" },
  { match: /^(cash|tienmat)$/i, id: "cash" },
];

const CATEGORY_RULES: Array<{ category: ExpenseCategory; re: RegExp }> = [
  {
    category: "Food & Dining",
    re: /\b(coffee|cafe|highlands|phở|pho|lunch|dinner|breakfast|food|cơm|com|bún|bun|trà|tra|tea|drink|ăn|an)\b/i,
  },
  {
    category: "Transport",
    re: /\b(grab|xanh|be|taxi|uber|gas|xăng|xang|parking|xe|bus|metro)\b/i,
  },
  {
    category: "Housing & Bills",
    re: /\b(rent|electric|water|fiber|wifi|internet|bill|điện|dien|nước|nuoc|nhà|nha)\b/i,
  },
  {
    category: "Shopping",
    re: /\b(shopee|lazada|tiki|uniqlo|mall|shop|mua|clothes|gear)\b/i,
  },
  {
    category: "Health",
    re: /\b(gym|pharmacy|doctor|clinic|thuốc|thuoc|khám|kham|health)\b/i,
  },
];

function parseAmountToken(token: string): { sign?: "+" | "-"; amountVnd: number } | null {
  const m = token.trim().match(AMOUNT_TOKEN_RE);
  if (!m) return null;

  const sign = m[1] === "+" || m[1] === "-" ? m[1] : undefined;
  const rawNum = Number(m[2].replace(",", "."));
  if (!Number.isFinite(rawNum) || rawNum <= 0) return null;

  const suffix = (m[3] ?? "").toLowerCase();
  const mult = suffix === "k" ? 1_000 : suffix === "m" || suffix === "tr" ? 1_000_000 : 1;
  const amountVnd = Math.round(rawNum * mult);
  if (amountVnd < 1000) return null;

  return { sign, amountVnd };
}

function inferCategory(note: string): ExpenseCategory {
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(note)) return rule.category;
  }
  return "Other";
}

export function parseQuickEntry(
  input: string,
  wallets: Wallet[]
): QuickEntryParsed | null {
  const tokens = input.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  let amountInfo: { sign?: "+" | "-"; amountVnd: number } | null = null;
  let amountIdx = -1;

  for (let i = 0; i < tokens.length; i++) {
    const parsed = parseAmountToken(tokens[i]);
    if (parsed) {
      amountInfo = parsed;
      amountIdx = i;
      break;
    }
  }

  if (!amountInfo) return null;

  const walletIds = new Set(wallets.map((w) => w.id));
  let walletId = walletIds.has("acb") ? "acb" : wallets[0]?.id ?? "acb";
  const noteTokens: string[] = [];
  let isSavings = false;
  let isIncomeHint = false;

  for (let i = 0; i < tokens.length; i++) {
    if (i === amountIdx) continue;
    const tok = tokens[i];
    const lower = tok.toLowerCase();

    const alias = WALLET_ALIASES.find((a) => a.match.test(lower));
    if (alias && walletIds.has(alias.id)) {
      walletId = alias.id;
      continue;
    }

    if (/^(save|saving|savings|vault)$/i.test(lower)) {
      isSavings = true;
    } else if (/^(salary|freelance|income|bonus|lương|thưởng)$/i.test(lower)) {
      isIncomeHint = true;
    }

    noteTokens.push(tok);
  }

  let type: TransactionType = "expense";
  if (amountInfo.sign === "+") {
    type = "income";
  } else if (amountInfo.sign === "-") {
    type = "expense";
  } else if (isSavings) {
    type = "savings_deposit";
  } else if (isIncomeHint) {
    type = "income";
  }

  const note =
    noteTokens.join(" ").trim() ||
    (type === "savings_deposit"
      ? "Savings Deposit"
      : type === "income"
        ? "Income"
        : "Quick Expense");

  return {
    type,
    amountVnd: amountInfo.amountVnd,
    walletId,
    targetWalletId: type === "savings_deposit" ? "savings" : undefined,
    category: type === "expense" ? inferCategory(note) : undefined,
    note,
  };
}
