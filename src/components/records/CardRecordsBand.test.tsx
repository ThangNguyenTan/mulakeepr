import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nContext";
import type { CardEmailRecord } from "../../domain/types";
import { CardRecordsBand } from "./CardRecordsBand";

describe("CardRecordsBand", () => {
  it("renders + Log for unlogged rows and Unlog for logged rows", () => {
    const onLogRecord = vi.fn().mockResolvedValue(undefined);
    const onUnlogRecord = vi.fn().mockResolvedValue(undefined);

    const records: CardEmailRecord[] = [
      {
        id: "rec-unlogged",
        bank: "Cake",
        cardLabel: "Cake · ••8811",
        dateTime: "19/12/2026 08:04",
        dateIso: "2026-12-19",
        merchant: "GRAB*UNLOGGED",
        category: "Transport",
        channel: "ECOM",
        amount: 68000,
        kind: "spend",
        logged: false,
      },
      {
        id: "rec-logged",
        bank: "VPBank",
        cardLabel: "VPBank Credit",
        dateTime: "20/12/2026 19:22",
        dateIso: "2026-12-20",
        merchant: "SHOPEE*LOGGED",
        category: "Shopping",
        channel: "ECOM",
        amount: 189000,
        kind: "spend",
        logged: true,
      },
    ];

    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <CardRecordsBand
          records={records}
          todayIso="2026-12-21"
          onImportEmlFiles={vi.fn().mockResolvedValue(undefined)}
          onSyncGmail={vi.fn().mockResolvedValue(undefined)}
          onLogRecord={onLogRecord}
          onUnlogRecord={onUnlogRecord}
          onUpdateKind={vi.fn().mockResolvedValue(undefined)}
          onOpenVerifyStatement={vi.fn()}
        />
      </I18nProvider>
    );

    const logBtn = screen.getByRole("button", { name: "+ Log" });
    const unlogBtn = screen.getByRole("button", { name: "Unlog" });

    fireEvent.click(logBtn);
    expect(onLogRecord).toHaveBeenCalledTimes(1);
    expect(onLogRecord).toHaveBeenCalledWith(records[0]);

    fireEvent.click(unlogBtn);
    expect(onUnlogRecord).toHaveBeenCalledTimes(1);
    expect(onUnlogRecord).toHaveBeenCalledWith(records[1]);
  });

  it("renders Log all pending when >= 2 unlogged rows are visible", () => {
    const onLogAllPending = vi.fn().mockResolvedValue(undefined);
    const records: CardEmailRecord[] = [
      {
        id: "r1",
        bank: "Cake",
        cardLabel: "Cake · ••8811",
        dateTime: "19/12/2026 08:04",
        dateIso: "2026-12-19",
        merchant: "GRAB*1",
        category: "Transport",
        channel: "ECOM",
        amount: 50000,
        kind: "spend",
        logged: false,
      },
      {
        id: "r2",
        bank: "VPBank",
        cardLabel: "VPBank Credit",
        dateTime: "20/12/2026 09:00",
        dateIso: "2026-12-20",
        merchant: "SHOPEE*2",
        category: "Shopping",
        channel: "ECOM",
        amount: 120000,
        kind: "spend",
        logged: false,
      },
    ];

    render(
      <I18nProvider lang="en" setLang={vi.fn()}>
        <CardRecordsBand
          records={records}
          todayIso="2026-12-21"
          onImportEmlFiles={vi.fn().mockResolvedValue(undefined)}
          onSyncGmail={vi.fn().mockResolvedValue(undefined)}
          onLogRecord={vi.fn().mockResolvedValue(undefined)}
          onLogAllPending={onLogAllPending}
          onUnlogRecord={vi.fn().mockResolvedValue(undefined)}
          onUpdateKind={vi.fn().mockResolvedValue(undefined)}
          onOpenVerifyStatement={vi.fn()}
        />
      </I18nProvider>
    );

    const batchBtn = screen.getByRole("button", { name: /Log all pending \(2\)/i });
    fireEvent.click(batchBtn);
    expect(onLogAllPending).toHaveBeenCalledTimes(1);
    expect(onLogAllPending).toHaveBeenCalledWith([records[1], records[0]]);
  });
});
