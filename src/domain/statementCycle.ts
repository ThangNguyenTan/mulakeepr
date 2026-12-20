import type { CardEmailRecord } from "./types";

export type CardBank = "Cake" | "VPBank";

export const CARD_CLOSING_DAY: Record<CardBank, number> = {
  Cake: 20,
  VPBank: 27,
};

function daysInUtcMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function formatUtcIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseMonth(statementMonth: string): { year: number; month: number } {
  const m = statementMonth.match(/^(\d{4})-(\d{2})$/);
  if (!m) {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
  }
  return { year: Number(m[1]), month: Number(m[2]) };
}

export function shiftStatementMonth(statementMonth: string, deltaMonths: number): string {
  const { year, month } = parseMonth(statementMonth);
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getStatementWindow(
  statementMonth: string,
  bank: CardBank
): { startIso: string; endIso: string; closingDay: number } {
  const closingDay = CARD_CLOSING_DAY[bank];
  const { year, month } = parseMonth(statementMonth);

  const endDay = Math.min(closingDay, daysInUtcMonth(year, month));
  const endDate = new Date(Date.UTC(year, month - 1, endDay));

  const prevMonthStr = shiftStatementMonth(statementMonth, -1);
  const prev = parseMonth(prevMonthStr);
  const prevEndDay = Math.min(closingDay, daysInUtcMonth(prev.year, prev.month));
  const startDate = new Date(Date.UTC(prev.year, prev.month - 1, prevEndDay + 1));

  return {
    startIso: formatUtcIso(startDate),
    endIso: formatUtcIso(endDate),
    closingDay,
  };
}

export function getStatementMonthForDate(dateIso: string, bank: CardBank): string {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateIso.slice(0, 7);

  const monthStr = `${m[1]}-${m[2]}`;
  const day = Number(m[3]);
  return day <= CARD_CLOSING_DAY[bank] ? monthStr : shiftStatementMonth(monthStr, 1);
}

export function getDefaultStatementMonth(todayIso: string): string {
  const m = todayIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return todayIso.slice(0, 7);

  const monthStr = `${m[1]}-${m[2]}`;
  const day = Number(m[3]);
  return day > CARD_CLOSING_DAY.VPBank ? shiftStatementMonth(monthStr, 1) : monthStr;
}

export function isRecordInStatementMonth(
  rec: Pick<CardEmailRecord, "bank" | "dateIso">,
  statementMonth: string
): boolean {
  return getStatementMonthForDate(rec.dateIso, rec.bank) === statementMonth;
}

export function getSyncDateRangeForStatementMonth(statementMonth: string): {
  startIso: string;
  endIso: string;
  afterQuery: string;
  beforeQuery: string;
} {
  const cakeWin = getStatementWindow(statementMonth, "Cake");
  const vpbWin = getStatementWindow(statementMonth, "VPBank");

  const startIso = cakeWin.startIso <= vpbWin.startIso ? cakeWin.startIso : vpbWin.startIso;
  const endIso = cakeWin.endIso >= vpbWin.endIso ? cakeWin.endIso : vpbWin.endIso;

  const startDate = new Date(`${startIso}T00:00:00Z`);
  startDate.setUTCDate(startDate.getUTCDate() - 1);

  const endDate = new Date(`${endIso}T00:00:00Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 2);

  return {
    startIso,
    endIso,
    afterQuery: formatUtcIso(startDate).replace(/-/g, "/"),
    beforeQuery: formatUtcIso(endDate).replace(/-/g, "/"),
  };
}

const EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatCycleRange(
  startIso: string,
  endIso: string,
  lang: "en" | "vi"
): string {
  const s = startIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const e = endIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!s || !e) return `${startIso} – ${endIso}`;

  if (lang === "vi") {
    return `${Number(s[3])}/${Number(s[2])} – ${Number(e[3])}/${Number(e[2])}`;
  }
  return `${Number(s[3])} ${EN_MONTHS[Number(s[2]) - 1]} – ${Number(e[3])} ${EN_MONTHS[Number(e[2]) - 1]}`;
}

export interface CardCycleSummary {
  grossSpend: number;
  compensated: number;
  netSpend: number;
  refundCount: number;
  cancelledCount: number;
}

export function computeCardCycleSummary(
  records: Array<Pick<CardEmailRecord, "amount" | "kind">>
): CardCycleSummary {
  let grossSpend = 0;
  let compensated = 0;
  let refundCount = 0;
  let cancelledCount = 0;

  for (const r of records) {
    const kind = r.kind ?? "spend";
    if (kind === "refund") {
      compensated += r.amount;
      refundCount++;
    } else if (kind === "cancelled") {
      compensated += r.amount;
      cancelledCount++;
    } else {
      grossSpend += r.amount;
    }
  }

  return {
    grossSpend,
    compensated,
    netSpend: grossSpend - compensated,
    refundCount,
    cancelledCount,
  };
}

export function formatStatementMonthLabel(
  statementMonth: string,
  lang: "en" | "vi"
): string {
  const { year, month } = parseMonth(statementMonth);
  if (lang === "vi") {
    return `Thg ${month}/${year}`;
  }
  return `${EN_MONTHS[month - 1]} ${year}`;
}
