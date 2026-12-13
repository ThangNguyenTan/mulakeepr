import { describe, expect, it } from "vitest";
import { parseReceiptText } from "./receiptParser";
import { selectDailyTip } from "./tips";

describe("receiptParser & tips", () => {
  it("extracts total VND and merchant from Vietnamese paper receipt OCR", () => {
    const parsed = parseReceiptText(
      "HIGHLANDS COFFEE\nTra Sen Vang 55.000\nBanh Mi 35.000\nTONG CONG: 145.000 d"
    );
    expect(parsed.merchant).toBe("HIGHLANDS COFFEE");
    expect(parsed.amount).toBe(145_000);
    expect(parsed.category).toBe("Food & Dining");
  });

  it("returns deterministic daily tip for a given calendar date", () => {
    const t1 = selectDailyTip("2026-12-13");
    const t2 = selectDailyTip("2026-12-13");
    expect(t1.id).toBe(t2.id);
    expect(t1.en.title.length).toBeGreaterThan(5);
    expect(t1.vi.title.length).toBeGreaterThan(5);
  });
});
