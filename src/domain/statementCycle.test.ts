import { describe, expect, it } from "vitest";
import {
  formatCycleRange,
  formatStatementMonthLabel,
  getDefaultStatementMonth,
  getStatementMonthForDate,
  getStatementWindow,
  getSyncDateRangeForStatementMonth,
  isRecordInStatementMonth,
  shiftStatementMonth,
} from "./statementCycle";

describe("statementCycle (Cake 20th, VPBank Z 27th)", () => {
  it("computes statement windows with Cake closing on 20th and VPBank closing on 27th", () => {
    expect(getStatementWindow("2026-12", "Cake")).toEqual({
      startIso: "2026-11-21",
      endIso: "2026-12-20",
      closingDay: 20,
    });
    expect(getStatementWindow("2026-12", "VPBank")).toEqual({
      startIso: "2026-11-28",
      endIso: "2026-12-27",
      closingDay: 27,
    });
  });

  it("handles year rollovers and February length cleanly", () => {
    expect(shiftStatementMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftStatementMonth("2027-01", -1)).toBe("2026-12");

    expect(getStatementWindow("2027-01", "Cake")).toEqual({
      startIso: "2026-12-21",
      endIso: "2027-01-20",
      closingDay: 20,
    });
    expect(getStatementWindow("2026-03", "VPBank")).toEqual({
      startIso: "2026-02-28",
      endIso: "2026-03-27",
      closingDay: 27,
    });
  });

  it("assigns transactions on vs after closing day to the right statement month", () => {
    expect(getStatementMonthForDate("2026-12-20", "Cake")).toBe("2026-12");
    expect(getStatementMonthForDate("2026-12-21", "Cake")).toBe("2027-01");

    expect(getStatementMonthForDate("2026-12-27", "VPBank")).toBe("2026-12");
    expect(getStatementMonthForDate("2026-12-28", "VPBank")).toBe("2027-01");

    expect(isRecordInStatementMonth({ bank: "Cake", dateIso: "2026-12-21" }, "2026-12")).toBe(
      false
    );
    expect(isRecordInStatementMonth({ bank: "Cake", dateIso: "2026-12-21" }, "2027-01")).toBe(
      true
    );
    expect(isRecordInStatementMonth({ bank: "VPBank", dateIso: "2026-12-25" }, "2026-12")).toBe(
      true
    );
  });

  it("computes Gmail search range union with timezone safety buffers", () => {
    expect(getSyncDateRangeForStatementMonth("2026-12")).toEqual({
      startIso: "2026-11-21",
      endIso: "2026-12-27",
      afterQuery: "2026/11/20",
      beforeQuery: "2026/12/29",
    });
  });

  it("picks default statement month and formats cycle labels", () => {
    expect(getDefaultStatementMonth("2026-12-14")).toBe("2026-12");
    expect(getDefaultStatementMonth("2026-12-28")).toBe("2027-01");

    expect(formatCycleRange("2026-11-21", "2026-12-20", "en")).toBe("21 Nov – 20 Dec");
    expect(formatCycleRange("2026-11-21", "2026-12-20", "vi")).toBe("21/11 – 20/12");
    expect(formatStatementMonthLabel("2026-12", "en")).toBe("Dec 2026");
    expect(formatStatementMonthLabel("2026-12", "vi")).toBe("Thg 12/2026");
  });
});
