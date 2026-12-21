import { detectRecordKind, guessExpenseCategory } from "./bankEmailParser";
import {
  CARD_CLOSING_DAY,
  computeCardCycleSummary,
  isRecordInStatementMonth,
  type CardBank,
  type CardCycleSummary,
} from "./statementCycle";
import type { CardEmailRecord, CardRecordKind, Transaction } from "./types";

export interface StatementLineItem {
  id: string;
  bank: CardBank;
  dateIso: string;
  description: string;
  amount: number;
  kind: CardRecordKind;
  rawLine: string;
}

export interface ReconciliationMatch {
  statementItem: StatementLineItem;
  emailRecord: CardEmailRecord;
  daysApart: number;
}

export interface ReconciliationReport {
  matched: ReconciliationMatch[];
  missingFromEmails: StatementLineItem[];
  extraInEmails: CardEmailRecord[];
  statementSummary: CardCycleSummary;
  emailSummary: CardCycleSummary;
  diffVnd: number;
}

const SUMMARY_LINE_RE =
  /tổng\s*cộng|tổng\s*chi|tổng\s*dư|số\s*dư\s*(?:đầu|cuối)|dư\s*nợ|hạn\s*mức|thanh\s*toán\s*tối\s*thiểu|minimum\s*payment|credit\s*limit|opening\s*balance|closing\s*balance|previous\s*balance|statement\s*balance|total\s*(?:amount|due|spend|charges)/i;

function normalizeDateToken(raw: string): string | null {
  const dmy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, "0");
    const mm = dmy[2].padStart(2, "0");
    return `${dmy[3]}-${mm}-${dd}`;
  }
  const ymd = raw.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    const mm = ymd[2].padStart(2, "0");
    const dd = ymd[3].padStart(2, "0");
    return `${ymd[1]}-${mm}-${dd}`;
  }
  return null;
}

function parseVndNumber(token: string): number {
  const digits = token.replace(/[^0-9]/g, "");
  if (!digits) return 0;
  const n = parseInt(digits, 10);
  return Number.isFinite(n) ? n : 0;
}

function splitDelimitedRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function parseBankStatementCsv(
  csvText: string,
  bank: CardBank
): StatementLineItem[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const first = lines[0];
  const delimiter = first.includes("\t")
    ? "\t"
    : (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";

  const rows = lines.map((l) => splitDelimitedRow(l, delimiter));
  const headerIdx = rows.findIndex((r) =>
    r.some((c) => /date|ngày|merchant|diễn\s*giải|nội\s*dung|amount|số\s*tiền|debit|credit/i.test(c))
  );

  let dateCol = -1;
  let descCol = -1;
  let debitCol = -1;
  let creditCol = -1;
  let amountCol = -1;
  let startRow = 0;

  if (headerIdx >= 0) {
    const hdr = rows[headerIdx];
    startRow = headerIdx + 1;
    hdr.forEach((col, idx) => {
      const c = col.toLowerCase();
      if (dateCol < 0 && /date|ngày/.test(c)) dateCol = idx;
      else if (descCol < 0 && /merchant|description|diễn\s*giải|nội\s*dung|chi\s*tiết/.test(c)) {
        descCol = idx;
      } else if (debitCol < 0 && /debit|ghi\s*nợ|chi\s*tiêu|tiền\s*ra|phát\s*sinh\s*nợ|số\s*tiền\s*nợ/.test(c)) {
        debitCol = idx;
      } else if (creditCol < 0 && /credit|ghi\s*có|hoàn|tiền\s*vào|phát\s*sinh\s*có|số\s*tiền\s*có/.test(c)) {
        creditCol = idx;
      } else if (amountCol < 0 && /amount|số\s*tiền|giá\s*trị/.test(c)) amountCol = idx;
    });
  }

  const items: StatementLineItem[] = [];
  for (let i = startRow; i < rows.length; i++) {
    const cells = rows[i];
    const joined = cells.join(" ");
    if (!joined || SUMMARY_LINE_RE.test(joined)) continue;

    let dateIso: string | null = null;
    if (dateCol >= 0 && cells[dateCol]) {
      const m = cells[dateCol].match(/\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/);
      if (m) dateIso = normalizeDateToken(m[0]);
    }
    if (!dateIso) {
      for (const cell of cells) {
        const m = cell.match(/\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/);
        if (m) {
          dateIso = normalizeDateToken(m[0]);
          if (dateIso) break;
        }
      }
    }
    if (!dateIso) continue;

    let amount = 0;
    let kind: CardRecordKind = detectRecordKind(joined);

    const debitAmt = debitCol >= 0 ? parseVndNumber(cells[debitCol] || "") : 0;
    const creditAmt = creditCol >= 0 ? parseVndNumber(cells[creditCol] || "") : 0;

    if (creditAmt > 0 && debitAmt === 0) {
      amount = creditAmt;
      if (kind === "spend") kind = "refund";
    } else if (debitAmt > 0) {
      amount = debitAmt;
    } else if (amountCol >= 0 && cells[amountCol]) {
      const rawAmt = cells[amountCol];
      amount = parseVndNumber(rawAmt);
      if (/^\s*\+/.test(rawAmt) || /\bCR\b/i.test(rawAmt)) {
        if (kind === "spend") kind = "refund";
      }
    } else {
      const amtMatch = joined.match(/([+-]?\s*\d{1,3}(?:[.,]\d{3})+|\b\d{4,10})\s*(?:VND|đ|CR)?/i);
      if (amtMatch) {
        amount = parseVndNumber(amtMatch[1]);
        if (/^\s*\+/.test(amtMatch[1]) || /\bCR\b/i.test(amtMatch[0])) {
          if (kind === "spend") kind = "refund";
        }
      }
    }

    if (amount < 1000) continue;

    const descCandidate =
      (descCol >= 0 ? cells[descCol] : "") ||
      cells.find(
        (c) =>
          c.length >= 3 &&
          !/^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/.test(c) &&
          !/^[+-]?[\d.,\s]+(?:VND|đ)?$/i.test(c)
      ) ||
      `${bank} Statement Entry`;

    const description = descCandidate.replace(/\s+/g, " ").trim().slice(0, 80);
    items.push({
      id: `stmt-${bank.toLowerCase()}-${dateIso}-${amount}-${i}`,
      bank,
      dateIso,
      description,
      amount,
      kind,
      rawLine: lines[i],
    });
  }

  return items;
}

export function parseBankStatementText(
  rawText: string,
  bank: CardBank
): StatementLineItem[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const sampleLines = trimmed.split(/\r?\n/).slice(0, 5);
  const looksLikeCsv =
    sampleLines.some((l) => (l.match(/;/g)?.length ?? 0) >= 2 || l.includes("\t")) ||
    sampleLines.some((l) => (l.match(/,/g)?.length ?? 0) >= 3 && /date|ngày|merchant|amount/i.test(l));

  if (looksLikeCsv) {
    const csvItems = parseBankStatementCsv(trimmed, bank);
    if (csvItems.length > 0) return csvItems;
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const items: StatementLineItem[] = [];
  const dateRe = /\b(\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{4}[/-]\d{1,2}[/-]\d{1,2})\b/;
  const amtRe = /([+-]?\s*\d{1,3}(?:[.,]\d{3})+|\b\d{5,10})\s*(VND|VNĐ|đ|d|CR|DR)?\b/gi;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (SUMMARY_LINE_RE.test(line)) continue;

    const dateMatch = line.match(dateRe);
    if (!dateMatch) continue;

    const dateIso = normalizeDateToken(dateMatch[1]);
    if (!dateIso) continue;

    const matches = Array.from(line.matchAll(amtRe));
    if (matches.length === 0) continue;

    // Prefer explicit signed (+/-) or CR/DR amount token (handles lines with trailing running balance)
    let picked: { raw: string; val: number; suffix: string } | null = null;
    for (let j = matches.length - 1; j >= 0; j--) {
      const m = matches[j];
      const val = parseVndNumber(m[1]);
      if (val < 1000 || val > 500_000_000) continue;
      const raw = m[1];
      const suffix = (m[2] || "").toUpperCase();
      if (/^\s*[+-]/.test(raw) || suffix === "CR" || suffix === "DR") {
        picked = { raw, val, suffix };
        break;
      }
      if (!picked) {
        picked = { raw, val, suffix };
      }
    }
    if (!picked) continue;

    let kind: CardRecordKind = detectRecordKind(line, picked.raw);
    if (kind === "spend" && picked.suffix === "CR") {
      kind = "refund";
    }

    const description = line
      .replace(new RegExp(dateRe.source, "g"), " ")
      .replace(amtRe, " ")
      .replace(/\b(?:VND|VNĐ|CR|DR)\b/gi, " ")
      .replace(/[|•*]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);

    items.push({
      id: `stmt-${bank.toLowerCase()}-${dateIso}-${picked.val}-${i}`,
      bank,
      dateIso,
      description: description || `${bank} Statement Entry`,
      amount: picked.val,
      kind,
      rawLine: line,
    });
  }

  return items;
}

function diffDaysIso(aIso: string, bIso: string): number {
  const a = Date.parse(`${aIso}T00:00:00Z`);
  const b = Date.parse(`${bIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round(Math.abs(a - b) / 86_400_000);
}

function merchantOverlapScore(a: string, b: string): number {
  const tokensA = new Set(a.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3));
  const tokensB = b.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  let hits = 0;
  for (const t of tokensB) {
    if (tokensA.has(t)) hits++;
  }
  return hits;
}

function isPolarityCompatible(stmtKind: CardRecordKind, emailKind: CardRecordKind): boolean {
  const stmtIsCredit = stmtKind === "refund" || stmtKind === "cancelled";
  const emailIsCredit = emailKind === "refund" || emailKind === "cancelled";
  return stmtIsCredit === emailIsCredit;
}

export function reconcileStatement(
  statementItems: StatementLineItem[],
  emailRecords: CardEmailRecord[],
  bank: CardBank,
  statementMonth: string | "all"
): ReconciliationReport {
  const scopedEmails = emailRecords.filter((r) => {
    if (r.bank !== bank) return false;
    if (statementMonth !== "all" && !isRecordInStatementMonth(r, statementMonth)) return false;
    return true;
  });

  const usedEmailIds = new Set<string>();
  const matched: ReconciliationMatch[] = [];
  const missingFromEmails: StatementLineItem[] = [];

  for (const item of statementItems) {
    let bestIdx = -1;
    let bestDays = 999;
    let bestOverlap = -1;

    for (let i = 0; i < scopedEmails.length; i++) {
      const rec = scopedEmails[i];
      if (usedEmailIds.has(rec.id)) continue;
      if (rec.amount !== item.amount) continue;
      if (!isPolarityCompatible(item.kind, rec.kind ?? "spend")) continue;

      const days = diffDaysIso(item.dateIso, rec.dateIso);
      if (days > 3) continue;

      const overlap = merchantOverlapScore(item.description, rec.merchant);
      if (
        days < bestDays ||
        (days === bestDays && overlap > bestOverlap)
      ) {
        bestIdx = i;
        bestDays = days;
        bestOverlap = overlap;
      }
    }

    if (bestIdx >= 0) {
      const rec = scopedEmails[bestIdx];
      usedEmailIds.add(rec.id);
      matched.push({
        statementItem: item,
        emailRecord: rec,
        daysApart: bestDays,
      });
    } else {
      missingFromEmails.push(item);
    }
  }

  const extraInEmails = scopedEmails.filter((r) => !usedEmailIds.has(r.id));
  const statementSummary = computeCardCycleSummary(statementItems);
  const emailSummary = computeCardCycleSummary(scopedEmails);

  return {
    matched,
    missingFromEmails,
    extraInEmails,
    statementSummary,
    emailSummary,
    diffVnd: statementSummary.netSpend - emailSummary.netSpend,
  };
}

export function statementItemToCardRecord(
  item: StatementLineItem,
  logged = false
): CardEmailRecord {
  const [y, m, d] = item.dateIso.split("-");
  const dateTime = y && m && d ? `${d}/${m}/${y} 12:00` : item.dateIso;
  const bank: CardBank = item.bank;
  return {
    id: `stmt-${bank.toLowerCase()}-${item.dateIso}-${item.amount}-${item.description.slice(0, 20)}`,
    bank,
    cardLabel:
      bank === "Cake"
        ? `Cake (Stmt · ${CARD_CLOSING_DAY.Cake})`
        : `VPBank Z (Stmt · ${CARD_CLOSING_DAY.VPBank})`,
    dateTime,
    dateIso: item.dateIso,
    merchant: item.description,
    category: guessExpenseCategory(item.description),
    channel: "Credit",
    amount: item.amount,
    kind: item.kind,
    logged,
  };
}

export function statementRecordToTransaction(
  rec: CardEmailRecord,
  now: number = Date.now()
): Transaction {
  const isCompensation = rec.kind === "refund" || rec.kind === "cancelled";
  const cardWalletId = rec.bank === "Cake" ? "cake" : "vpbank";
  const id = `tx-card-${rec.id}`;
  return isCompensation
    ? {
        id,
        type: "transfer",
        amount: rec.amount,
        vndAmount: rec.amount,
        walletId: "card_refund",
        targetWalletId: cardWalletId,
        note: `[${rec.kind === "cancelled" ? "Cancelled" : "Refund"}] ${rec.merchant}`,
        date: rec.dateIso,
        createdAt: now,
      }
    : {
        id,
        type: "expense",
        amount: rec.amount,
        vndAmount: rec.amount,
        walletId: cardWalletId,
        category: rec.category,
        note: rec.merchant,
        date: rec.dateIso,
        createdAt: now,
      };
}

export interface StatementLedgerSyncResult {
  cardRecordsToSave: CardEmailRecord[];
  markLoggedIds: string[];
  transactionsToAdd: Transaction[];
  spendCount: number;
  incomeCount: number;
  alreadyLoggedCount: number;
}

export function buildStatementLedgerSync(
  items: StatementLineItem[],
  source: CardBank,
  existingRecords: CardEmailRecord[],
  statementMonth: string | "all",
  now: number = Date.now()
): StatementLedgerSyncResult {
  const cardRecordsToSave: CardEmailRecord[] = [];
  const markLoggedIds: string[] = [];
  const transactionsToAdd: Transaction[] = [];
  let spendCount = 0;
  let incomeCount = 0;
  let alreadyLoggedCount = 0;

  const report = reconcileStatement(items, existingRecords, source, statementMonth);

  report.missingFromEmails.forEach((item, idx) => {
    const rec = statementItemToCardRecord(item, true);
    cardRecordsToSave.push(rec);
    transactionsToAdd.push(statementRecordToTransaction(rec, now + idx));
    if (item.kind === "refund" || item.kind === "cancelled") incomeCount++;
    else spendCount++;
  });

  report.matched.forEach((m, idx) => {
    if (m.emailRecord.logged) {
      alreadyLoggedCount++;
      return;
    }
    markLoggedIds.push(m.emailRecord.id);
    transactionsToAdd.push(statementRecordToTransaction(m.emailRecord, now + 1000 + idx));
    if (m.emailRecord.kind === "refund" || m.emailRecord.kind === "cancelled") incomeCount++;
    else spendCount++;
  });

  return {
    cardRecordsToSave,
    markLoggedIds,
    transactionsToAdd,
    spendCount,
    incomeCount,
    alreadyLoggedCount,
  };
}
