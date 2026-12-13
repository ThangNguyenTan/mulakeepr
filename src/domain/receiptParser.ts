import type { ExpenseCategory } from "./types";
import { guessExpenseCategory } from "./bankEmailParser";

export interface ParsedReceipt {
  merchant: string;
  amount: number;
  category: ExpenseCategory;
  confidence: number;
}

function parseVndDigits(token: string): number {
  const normalized = token.replace(/[.,\s]/g, "");
  const num = parseInt(normalized, 10);
  return Number.isFinite(num) ? num : 0;
}

export function parseReceiptText(ocrText: string): ParsedReceipt {
  const lines = ocrText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let amount = 0;
  let confidence = 65;

  // Priority 1: Explicit total line (Vietnamese or English)
  for (const line of lines) {
    if (/(TỔNG\s*CỘNG|TỔNG\s*TIỀN|THANH\s*TOÁN|TOTAL|GRAND\s*TOTAL|AMOUNT)/i.test(line)) {
      const m = line.match(/([\d]{1,3}(?:[.,]\d{3})+|\d{5,9})/);
      if (m) {
        const val = parseVndDigits(m[1]);
        if (val >= 1000) {
          amount = val;
          confidence = 94;
          break;
        }
      }
    }
  }

  // Priority 2: Largest plausible VND amount on receipt
  if (amount === 0) {
    const matches = ocrText.match(/([\d]{1,3}(?:[.,]\d{3})+)/g) || [];
    for (const m of matches) {
      const val = parseVndDigits(m);
      if (val >= 5000 && val <= 500_000_000 && val > amount) {
        amount = val;
        confidence = 82;
      }
    }
  }

  const merchant =
    lines.find((l) => l.length >= 3 && !/^[\d\s.,:/-]+$/.test(l))?.slice(0, 48) ||
    "Scanned Receipt";

  return {
    merchant,
    amount,
    category: guessExpenseCategory(merchant),
    confidence,
  };
}
