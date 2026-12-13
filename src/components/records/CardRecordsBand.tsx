import { useRef, useState } from "react";
import { fmtVnd } from "../../domain/format";
import type { CardEmailRecord, ExpenseCategory } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

interface CardRecordsBandProps {
  records: CardEmailRecord[];
  onImportEmlFiles: (files: FileList) => Promise<void>;
  onSyncGmail: () => Promise<void>;
  onLogRecord: (record: CardEmailRecord) => Promise<void>;
}

const CAT_LABELS: Record<ExpenseCategory, { en: string; vi: string }> = {
  "Food & Dining": { en: "Food & Dining", vi: "Ăn uống" },
  "Housing & Bills": { en: "Housing & Bills", vi: "Nhà cửa & Hóa đơn" },
  Transport: { en: "Transport", vi: "Di chuyển" },
  Shopping: { en: "Shopping", vi: "Mua sắm" },
  Health: { en: "Health", vi: "Sức khỏe" },
  Other: { en: "Other", vi: "Khác" },
};

export function CardRecordsBand({
  records,
  onImportEmlFiles,
  onSyncGmail,
  onLogRecord,
}: CardRecordsBandProps) {
  const { lang, t } = useI18n();
  const [bankFilter, setBankFilter] = useState<"all" | "Cake" | "VPBank">("all");
  const [dragover, setDragover] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const visibleRows = records.filter((r) => bankFilter === "all" || r.bank === bankFilter);
  const totalAll = records.reduce((s, r) => s + r.amount, 0);
  const totalCake = records.filter((r) => r.bank === "Cake").reduce((s, r) => s + r.amount, 0);
  const totalVpb = records.filter((r) => r.bank === "VPBank").reduce((s, r) => s + r.amount, 0);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncGmail();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <section id="cardEmailsBand" className="records-band" aria-labelledby="recordsHeading">
      <div className="container">
        <article
          className={`records-card ${dragover ? "dragover" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragover(true);
          }}
          onDragLeave={() => setDragover(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragover(false);
            if (e.dataTransfer?.files?.length) {
              void onImportEmlFiles(e.dataTransfer.files);
            }
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".eml"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files?.length) void onImportEmlFiles(e.target.files);
              e.target.value = "";
            }}
          />

          <div className="card-header">
            <div>
              <h2 id="recordsHeading" className="section-heading">
                {t("cardRecordsTitle")}
              </h2>
              <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                {t("cardRecordsSub")}
              </div>
            </div>

            <div className="records-controls">
              <div className="segmented-light" role="group" aria-label="Filter by bank">
                {(["all", "Cake", "VPBank"] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    className={bankFilter === b ? "active" : ""}
                    onClick={() => setBankFilter(b)}
                  >
                    {b === "all" ? t("filterAll") : b}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn btn-sm btn-secondary-light"
                onClick={() => fileRef.current?.click()}
              >
                {t("importEmlBtn")}
              </button>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={syncing}
                onClick={() => void handleSync()}
              >
                {syncing ? "..." : t("syncGmailBtn")}
              </button>
            </div>
          </div>

          <div className="records-stats">
            <div className="rec-stat-box">
              <div className="rec-stat-label">{t("totalCardSpend")}</div>
              <div className="rec-stat-val down">{fmtVnd(totalAll, lang)}</div>
            </div>
            <div className="rec-stat-box">
              <div className="rec-stat-label">Cake (••8811)</div>
              <div className="rec-stat-val">{fmtVnd(totalCake, lang)}</div>
            </div>
            <div className="rec-stat-box">
              <div className="rec-stat-label">VPBank Credit</div>
              <div className="rec-stat-val">{fmtVnd(totalVpb, lang)}</div>
            </div>
          </div>

          <div className="records-table-wrap">
            <table className="records-table">
              <thead>
                <tr>
                  <th>{t("colDateTime")}</th>
                  <th>{t("colCard")}</th>
                  <th>{t("colMerchant")}</th>
                  <th>{t("colCategory")}</th>
                  <th>{t("colChannel")}</th>
                  <th style={{ textAlign: "right" }}>{t("colAmount")}</th>
                  <th style={{ textAlign: "right" }}>{t("colStatus")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => (
                  <tr key={r.id}>
                    <td className="mono muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                      {r.dateTime}
                    </td>
                    <td>
                      <span className="card-badge">{r.cardLabel}</span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{r.merchant}</td>
                    <td>{CAT_LABELS[r.category][lang]}</td>
                    <td>
                      <span className="mono muted" style={{ fontSize: 12 }}>
                        {r.channel}
                      </span>
                    </td>
                    <td
                      className="mono down"
                      style={{ textAlign: "right", whiteSpace: "nowrap" }}
                    >
                      -{fmtVnd(r.amount, lang)}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {r.logged ? (
                        <span className="mono muted" style={{ fontSize: 12 }}>
                          {t("recLogged")}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary-light"
                          onClick={() => void onLogRecord(r)}
                        >
                          {t("recLogBtn")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </section>
  );
}
