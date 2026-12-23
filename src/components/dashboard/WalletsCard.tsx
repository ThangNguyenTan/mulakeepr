import {
  Banknote,
  Coins,
  CreditCard,
  DollarSign,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { computeWalletBalance, type NetWorthSummary } from "../../domain/finance";
import { fmtVnd } from "../../domain/format";
import type { Transaction, Wallet } from "../../domain/types";
import { useI18n } from "../../i18n/I18nContext";

function getWalletIcon(type: Wallet["type"]) {
  switch (type) {
    case "bank":
      return Landmark;
    case "cash":
      return Banknote;
    case "credit_card":
      return CreditCard;
    case "savings":
      return ShieldCheck;
    case "street_gold":
      return Coins;
    case "usd":
      return DollarSign;
  }
}

interface WalletsCardProps {
  wallets: Wallet[];
  transactions: Transaction[];
  nw: NetWorthSummary;
  usdMode: "MARKET" | "STREET";
  hideBalance?: boolean;
  activeWalletId?: string | null;
  onSelectWallet?: (walletId: string) => void;
}

export function WalletsCard({
  wallets,
  transactions,
  nw,
  usdMode,
  hideBalance = false,
  activeWalletId = null,
  onSelectWallet,
}: WalletsCardProps) {
  const { lang, t } = useI18n();

  const rows = wallets.map((w) => {
    const bal = computeWalletBalance(w, transactions);
    if (w.type === "street_gold") {
      const pnl = nw.streetGoldPnlVnd;
      const pct =
        nw.streetGoldCostVnd > 0 ? ((pnl / nw.streetGoldCostVnd) * 100).toFixed(1) : "0.0";
      return {
        id: w.id,
        type: w.type,
        name: hideBalance
          ? lang === "vi"
            ? "Vàng chợ đen"
            : "Street Gold"
          : lang === "vi"
            ? `Vàng chợ đen (${bal.toFixed(2).replace(/\.00$/, "")} chỉ)`
            : `Street Gold (${bal.toFixed(2).replace(/\.00$/, "")} chi)`,
        meta: lang === "vi" ? "Giá mua chợ đen" : "Street Buy rate",
        val: hideBalance ? "******** ₫" : fmtVnd(nw.streetGoldValVnd, lang),
        sub: hideBalance
          ? "********"
          : `${pnl >= 0 ? "+" : ""}${fmtVnd(pnl, lang)} (${pct}%)`,
        subCls: hideBalance ? "" : pnl >= 0 ? "up" : "down",
      };
    }

    if (w.type === "usd") {
      return {
        id: w.id,
        type: w.type,
        name: hideBalance
          ? lang === "vi"
            ? "Tiền USD"
            : "USD Stash"
          : lang === "vi"
            ? `Tiền USD ($${bal})`
            : `USD Stash ($${bal})`,
        meta:
          lang === "vi"
            ? usdMode === "MARKET"
              ? "Tỷ giá thị trường"
              : "Tỷ giá chợ đen"
            : usdMode === "MARKET"
              ? "Market FX"
              : "Street FX",
        val: hideBalance ? "******** ₫" : fmtVnd(nw.usdValVnd, lang),
        sub: "",
        subCls: "",
      };
    }

    if (w.type === "credit_card") {
      return {
        id: w.id,
        type: w.type,
        name: w.name,
        meta: lang === "vi" ? "Dư nợ thẻ tín dụng" : "Credit Card Balance",
        val: hideBalance
          ? "******** ₫"
          : bal > 0
            ? `-${fmtVnd(bal, lang)}`
            : fmtVnd(0, lang),
        sub: "",
        subCls: hideBalance || bal <= 0 ? "" : "down",
      };
    }

    if (w.type === "savings") {
      return {
        id: w.id,
        type: w.type,
        name: lang === "vi" ? "Quỹ dự phòng" : "Emergency Fund",
        meta: lang === "vi" ? "Tiết kiệm · Dự phòng" : "Savings · Emergency Vault",
        val: hideBalance ? "******** ₫" : fmtVnd(bal, lang),
        sub: "",
        subCls: "",
      };
    }

    return {
      id: w.id,
      type: w.type,
      name: w.name,
      meta:
        w.type === "bank"
          ? lang === "vi"
            ? "Tài khoản chính"
            : "Primary Checking"
          : lang === "vi"
            ? "Ví tiền mặt"
            : "Physical Wallet",
      val: hideBalance ? "******** ₫" : fmtVnd(bal, lang),
      sub: "",
      subCls: "",
    };
  });

  const segments = [
    { labelEn: "Emergency Fund", labelVi: "Quỹ dự phòng", val: Math.max(0, nw.savingsVnd), color: "var(--cf-saved)" },
    {
      labelEn: "Street Gold",
      labelVi: "Vàng chợ đen",
      val: Math.max(0, nw.streetGoldValVnd),
      color: "var(--accent-yellow)",
    },
    { labelEn: "Cash & Bank", labelVi: "Tiền mặt/NH", val: Math.max(0, nw.liquidVnd), color: "var(--alloc-cash)" },
    { labelEn: "USD", labelVi: "USD", val: Math.max(0, nw.usdValVnd), color: "var(--alloc-usd)" },
  ];
  const total = segments.reduce((a, s) => a + s.val, 0);

  return (
    <section className="light-card" aria-labelledby="walletsHeading">
      <div className="card-header">
        <h2 id="walletsHeading" className="section-heading">
          {t("walletsTitle")}
        </h2>
        <span className="muted" style={{ fontSize: 12 }}>
          {t("valuedAtBuy")}
        </span>
      </div>

      <div>
        {rows.map((r) => {
          const Icon = getWalletIcon(r.type);
          const content = (
            <>
              <div className="asset-left">
                <span className="asset-circle light" aria-hidden="true">
                  <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <div>
                  <div className="asset-title">{r.name}</div>
                  <div className="asset-meta">{r.meta}</div>
                </div>
              </div>
              <div className="asset-right">
                <div className="asset-amount">{r.val}</div>
                {r.sub && <div className={`asset-sub ${r.subCls}`}>{r.sub}</div>}
              </div>
            </>
          );

          return onSelectWallet ? (
            <button
              key={r.id}
              type="button"
              className={`asset-row clickable ${activeWalletId === r.id ? "row-active" : ""}`}
              onClick={() => onSelectWallet(r.id)}
              aria-pressed={activeWalletId === r.id}
            >
              {content}
            </button>
          ) : (
            <div key={r.id} className="asset-row">
              {content}
            </div>
          );
        })}
      </div>

      <div className="alloc-wrap">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("assetMixTitle")}</span>
          {total > 0 && (
            <span className="mono muted" style={{ fontSize: 12 }}>
              100%
            </span>
          )}
        </div>
        {total <= 0 ? (
          <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>
            {t("noAssetMixYet")}
          </div>
        ) : (
          <>
            <div className="alloc-bar">
              {segments.map((s) => (
                <div
                  key={s.labelEn}
                  className="alloc-seg"
                  style={{ width: `${((s.val / total) * 100).toFixed(2)}%`, background: s.color }}
                />
              ))}
            </div>
            <div className="alloc-legend">
              {segments.map((s) => {
                const pct = Math.round((s.val / total) * 100);
                const lbl = lang === "vi" ? s.labelVi : s.labelEn;
                return (
                  <span key={s.labelEn} className="legend-item">
                    <span className="legend-dot" style={{ background: s.color }} />
                    {lbl} <strong className="mono">{pct}%</strong>
                  </span>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
