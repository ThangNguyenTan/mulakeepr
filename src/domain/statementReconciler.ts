import { detectRecordKind, guessExpenseCategory } from "./bankEmailParser";
import {
  CARD_CLOSING_DAY,
  computeCardCycleSummary,
  getStatementMonthForDate,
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

const MINUS_SIGN_RE = /^\s*[-\u2212\u2013]/;
const SIGNED_AMOUNT_RE = /^\s*[+\-\u2212\u2013]/;

const SUMMARY_LINE_RE =
  /tổng\s*(?:cộng|chi|dư|thanh\s*toán|phát\s*sinh|nợ|có|giao\s*dịch)|(?:tổng\s*)?dư\s*nợ\s*(?:đầu|cuối|kỳ|sao\s*kê|hiện\s*tại|tính\s*đến)|số\s*dư\s*(?:đầu|cuối)|hạn\s*mức|thanh\s*toán\s*tối\s*thiểu|kỳ\s*sao\s*kê|statement\s*period|từ\s*ngày.*đến\s*ngày|ngày\s*(?:sao\s*kê|đến\s*hạn|lập\s*sao\s*kê)|minimum\s*payment|credit\s*limit|opening\s*balance|closing\s*balance|previous\s*balance|beginning\s*balance|ending\s*balance|new\s*balance|statement\s*balance|payment\s*due\s*date|statement\s*date|due\s*date|total\s*(?:amount|due|spend|charges|payment|credit|debit|fee|interest)/i;

const TABLE_HEADER_RE =
  /ngày\s*giao\s*dịch.*(?:số\s*tiền|diễn\s*giải|nội\s*dung)|transaction\s*date.*(?:amount|description)/i;

const DATE_TOKEN_RE =
  /\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}[/.-]\d{1,2}[/.-]\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2})\b/g;

const AMT_RE =
  /(?<![/\dA-Za-z])([+\-\u2212\u2013]\s*(?:\d{1,3}(?:[.,]\d{3})+|\d{3,10})|\d{1,3}(?:[.,]\d{3})+|\d{5,10})(?![/\d])\s*(?:(VND|CR|DR|d)\b|(VNĐ|đ))?/gi;

function isValidDayMonth(day: number, month: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

function normalizeDateToken(raw: string): string | null {
  const dmy4 = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy4) {
    const day = Number(dmy4[1]);
    const month = Number(dmy4[2]);
    if (!isValidDayMonth(day, month)) return null;
    return `${dmy4[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const ymd4 = raw.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/);
  if (ymd4) {
    const month = Number(ymd4[2]);
    const day = Number(ymd4[3]);
    if (!isValidDayMonth(day, month)) return null;
    return `${ymd4[1]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const dmy2 = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2})$/);
  if (dmy2) {
    const day = Number(dmy2[1]);
    const month = Number(dmy2[2]);
    if (!isValidDayMonth(day, month)) return null;
    return `20${dmy2[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

function extractFirstDateIso(line: string): string | null {
  for (const m of line.matchAll(DATE_TOKEN_RE)) {
    const iso = normalizeDateToken(m[1]);
    if (iso) return iso;
  }
  return null;
}

function pickAmountToken(
  lineWithoutDates: string
): { raw: string; val: number; suffix: string } | null {
  const matches = Array.from(lineWithoutDates.matchAll(AMT_RE));
  if (matches.length === 0) return null;

  let picked: { raw: string; val: number; suffix: string } | null = null;
  for (let j = matches.length - 1; j >= 0; j--) {
    const m = matches[j];
    const raw = m[1];
    const suffix = (m[2] || m[3] || "").toUpperCase();
    const val = parseVndNumber(raw);
    if (val > 500_000_000) continue;
    const isValidSize =
      val >= 1000 || (val >= 100 && (SIGNED_AMOUNT_RE.test(raw) || Boolean(suffix)));
    if (!isValidSize) continue;

    if (SIGNED_AMOUNT_RE.test(raw) || suffix === "CR" || suffix === "DR") {
      return { raw, val, suffix };
    }
    if (!picked) {
      picked = { raw, val, suffix };
    }
  }
  return picked;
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
    if (!joined || SUMMARY_LINE_RE.test(joined) || TABLE_HEADER_RE.test(joined)) continue;

    let dateIso: string | null = null;
    if (dateCol >= 0 && cells[dateCol]) {
      dateIso = extractFirstDateIso(cells[dateCol]);
    }
    if (!dateIso) {
      for (const cell of cells) {
        dateIso = extractFirstDateIso(cell);
        if (dateIso) break;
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
      kind = "spend";
    } else if (amountCol >= 0 && cells[amountCol]) {
      const rawAmt = cells[amountCol];
      amount = parseVndNumber(rawAmt);
      if (MINUS_SIGN_RE.test(rawAmt) || /\bDR\b/i.test(rawAmt)) {
        kind = "spend";
      } else {
        kind = kind === "cancelled" ? "cancelled" : "refund";
      }
    } else {
      const picked = pickAmountToken(joined.replace(DATE_TOKEN_RE, " "));
      if (picked) {
        amount = picked.val;
        if (MINUS_SIGN_RE.test(picked.raw) || picked.suffix === "DR") {
          kind = "spend";
        } else {
          kind = kind === "cancelled" ? "cancelled" : "refund";
        }
      }
    }

    if (amount < 100) continue;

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

  // Coalesce wrapped multi-line statement rows (common in Cake / VPBank PDFs)
  const coalescedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    let cur = lines[i];
    if (SUMMARY_LINE_RE.test(cur) || TABLE_HEADER_RE.test(cur)) continue;

    const dateIso = extractFirstDateIso(cur);
    if (dateIso) {
      let lookahead = 0;
      while (
        !pickAmountToken(cur.replace(DATE_TOKEN_RE, " ")) &&
        lookahead < 3 &&
        i + 1 < lines.length
      ) {
        const next = lines[i + 1];
        if (
          SUMMARY_LINE_RE.test(next) ||
          TABLE_HEADER_RE.test(next) ||
          extractFirstDateIso(next)
        ) {
          break;
        }
        cur = `${cur} ${next}`;
        i++;
        lookahead++;
      }
    }
    coalescedLines.push(cur);
  }

  const items: StatementLineItem[] = [];
  for (let i = 0; i < coalescedLines.length; i++) {
    const line = coalescedLines[i];
    if (SUMMARY_LINE_RE.test(line) || TABLE_HEADER_RE.test(line)) continue;

    const dateIso = extractFirstDateIso(line);
    if (!dateIso) continue;

    const lineWithoutDates = line.replace(DATE_TOKEN_RE, " ");
    const picked = pickAmountToken(lineWithoutDates);
    if (!picked) continue;

    let kind: CardRecordKind;
    if (MINUS_SIGN_RE.test(picked.raw) || picked.suffix === "DR") {
      kind = "spend";
    } else {
      const detected = detectRecordKind(line, picked.raw);
      kind = detected === "cancelled" ? "cancelled" : "refund";
    }

    const description = lineWithoutDates
      .replace(AMT_RE, " ")
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
      .replace(/(?:\b(?:VND|CR|DR)\b|VNĐ|₫|đ)/gi, " ")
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
  logged = false,
  occurrenceIndex = 0
): CardEmailRecord {
  const [y, m, d] = item.dateIso.split("-");
  const dateTime = y && m && d ? `${d}/${m}/${y} 12:00` : item.dateIso;
  const bank: CardBank = item.bank;
  const baseId = `stmt-${bank.toLowerCase()}-${item.dateIso}-${item.kind}-${item.amount}-${item.description.slice(0, 20)}`;
  return {
    id: occurrenceIndex > 0 ? `${baseId}-${occurrenceIndex + 1}` : baseId,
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

export function statementItemsToCardRecords(
  items: StatementLineItem[],
  logged = true
): CardEmailRecord[] {
  const seenCounts = new Map<string, number>();
  return items.map((item) => {
    const key = `${item.bank}-${item.dateIso}-${item.kind}-${item.amount}-${item.description.slice(0, 20)}`;
    const count = seenCounts.get(key) ?? 0;
    seenCounts.set(key, count + 1);
    return statementItemToCardRecord(item, logged, count);
  });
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
        category: rec.category,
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

export type StatementImportMode = "replace" | "append";

export interface StatementLedgerSyncResult {
  cardRecordsToSave: CardEmailRecord[];
  transactionsToAdd: Transaction[];
  deleteCardRecordIds: string[];
  deleteTransactionIds: string[];
  removedCardRecords: CardEmailRecord[];
  removedTransactions: Transaction[];
  spendCount: number;
  refundCount: number;
  wipedMailCount: number;
  replacedStatementCount: number;
  skippedExistingCount: number;
}

export function buildStatementLedgerSync(
  items: StatementLineItem[],
  source: CardBank,
  existingRecords: CardEmailRecord[],
  existingTransactions: Transaction[],
  statementMonth: string | "all",
  now: number = Date.now()
): StatementLedgerSyncResult {
  const coveredMonths = new Set<string>(
    items.map((item) => getStatementMonthForDate(item.dateIso, source))
  );
  if (statementMonth !== "all") {
    coveredMonths.add(statementMonth);
  }

  const removedCardRecords: CardEmailRecord[] = [];
  const preservedTxIds = new Set<string>();
  let wipedMailCount = 0;
  let replacedStatementCount = 0;

  for (const r of existingRecords) {
    if (r.bank !== source) continue;
    if (!r.id.startsWith("stmt-")) {
      removedCardRecords.push(r);
      wipedMailCount++;
    } else if (coveredMonths.has(getStatementMonthForDate(r.dateIso, source))) {
      removedCardRecords.push(r);
      replacedStatementCount++;
    } else {
      preservedTxIds.add(`tx-card-${r.id}`);
    }
  }

  const cardWalletId = source === "Cake" ? "cake" : "vpbank";
  const txIdsToDelete = new Set<string>();

  for (const rec of removedCardRecords) {
    const deterministicId = `tx-card-${rec.id}`;
    for (const tx of existingTransactions) {
      if (tx.id === deterministicId) {
        txIdsToDelete.add(tx.id);
      } else if (
        tx.date === rec.dateIso &&
        tx.amount === rec.amount &&
        (tx.walletId === cardWalletId || tx.targetWalletId === cardWalletId) &&
        (tx.note === rec.merchant ||
          tx.note === `[Refund] ${rec.merchant}` ||
          tx.note === `[Cancelled] ${rec.merchant}`)
      ) {
        txIdsToDelete.add(tx.id);
      }
    }
  }

  for (const tx of existingTransactions) {
    if (
      tx.id.startsWith("tx-card-") &&
      (tx.walletId === cardWalletId || tx.targetWalletId === cardWalletId) &&
      !preservedTxIds.has(tx.id)
    ) {
      txIdsToDelete.add(tx.id);
    }
  }

  const removedTransactions = existingTransactions.filter((t) => txIdsToDelete.has(t.id));
  const deleteCardRecordIds = removedCardRecords.map((r) => r.id);
  const deleteTransactionIds = removedTransactions.map((t) => t.id);

  const cardRecordsToSave = statementItemsToCardRecords(items, true);
  const transactionsToAdd = cardRecordsToSave.map((rec, idx) =>
    statementRecordToTransaction(rec, now + idx)
  );

  let spendCount = 0;
  let refundCount = 0;
  for (const rec of cardRecordsToSave) {
    if (rec.kind === "refund" || rec.kind === "cancelled") {
      refundCount++;
    } else {
      spendCount++;
    }
  }

  return {
    cardRecordsToSave,
    transactionsToAdd,
    deleteCardRecordIds,
    deleteTransactionIds,
    removedCardRecords,
    removedTransactions,
    spendCount,
    refundCount,
    wipedMailCount,
    replacedStatementCount,
    skippedExistingCount: 0,
  };
}

export function buildStatementAppendSync(
  items: StatementLineItem[],
  source: CardBank,
  existingRecords: CardEmailRecord[],
  now: number = Date.now()
): StatementLedgerSyncResult {
  const existingCounts = new Map<string, number>();
  const usedIds = new Set(existingRecords.map((r) => r.id));

  for (const r of existingRecords) {
    if (r.bank !== source) continue;
    const isCredit = r.kind === "refund" || r.kind === "cancelled";
    const key = `${r.dateIso}|${isCredit ? "credit" : "spend"}|${r.amount}`;
    existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
  }

  const cardRecordsToSave: CardEmailRecord[] = [];
  const transactionsToAdd: Transaction[] = [];
  let spendCount = 0;
  let refundCount = 0;
  let skippedExistingCount = 0;

  for (const item of items) {
    const isCredit = item.kind === "refund" || item.kind === "cancelled";
    const key = `${item.dateIso}|${isCredit ? "credit" : "spend"}|${item.amount}`;
    const remaining = existingCounts.get(key) ?? 0;
    if (remaining > 0) {
      existingCounts.set(key, remaining - 1);
      skippedExistingCount++;
      continue;
    }

    let occ = 0;
    let rec = statementItemToCardRecord(item, true, occ);
    while (usedIds.has(rec.id)) {
      occ++;
      rec = statementItemToCardRecord(item, true, occ);
    }
    usedIds.add(rec.id);

    cardRecordsToSave.push(rec);
    transactionsToAdd.push(statementRecordToTransaction(rec, now + transactionsToAdd.length));
    if (isCredit) refundCount++;
    else spendCount++;
  }

  return {
    cardRecordsToSave,
    transactionsToAdd,
    deleteCardRecordIds: [],
    deleteTransactionIds: [],
    removedCardRecords: [],
    removedTransactions: [],
    spendCount,
    refundCount,
    wipedMailCount: 0,
    replacedStatementCount: 0,
    skippedExistingCount,
  };
}
