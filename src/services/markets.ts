import type { MarketRates } from "../domain/types";
import { db } from "../storage/db";

const FX_PRIMARY = "https://open.exchangerate-api.com/v6/latest/USD";
const FX_FALLBACK = "https://api.exchangerate.fun/latest?base=USD";
const CACHE_KEY = "markets_v1";
const ONE_HOUR_MS = 60 * 60 * 1000;

export function defaultGoldHistory(streetBuyChi: number) {
  return [
    { day: "07 Dec", street: streetBuyChi - 200_000 },
    { day: "08 Dec", street: streetBuyChi - 160_000 },
    { day: "09 Dec", street: streetBuyChi - 80_000 },
    { day: "10 Dec", street: streetBuyChi - 110_000 },
    { day: "11 Dec", street: streetBuyChi - 60_000 },
    { day: "12 Dec", street: streetBuyChi - 70_000 },
    { day: "13 Dec", street: streetBuyChi },
  ];
}

export function defaultUsdHistory(market: number, street: number) {
  return [
    { day: "07 Dec", market: Math.round(market - 135), street: Math.round(street - 140) },
    { day: "08 Dec", market: Math.round(market - 95), street: Math.round(street - 110) },
    { day: "09 Dec", market: Math.round(market - 65), street: Math.round(street - 80) },
    { day: "10 Dec", market: Math.round(market - 80), street: Math.round(street - 90) },
    { day: "11 Dec", market: Math.round(market - 45), street: Math.round(street - 50) },
    { day: "12 Dec", market: Math.round(market - 30), street: Math.round(street - 30) },
    { day: "13 Dec", market: Math.round(market), street: Math.round(street) },
  ];
}

async function fetchLiveUsdVnd(): Promise<number | null> {
  for (const url of [FX_PRIMARY, FX_FALLBACK]) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = (await res.json()) as { rates?: { VND?: number } };
      const vnd = json?.rates?.VND;
      if (typeof vnd === "number" && vnd > 15_000) {
        return Math.round(vnd);
      }
    } catch {
      // Try next provider
    }
  }
  return null;
}

async function fetchCustomGoldQuote(
  customUrl: string
): Promise<{ buy: number; sell: number } | null> {
  if (!customUrl.trim()) return null;
  try {
    const res = await fetch(customUrl.trim());
    if (!res.ok) return null;
    const json = (await res.json()) as { buy?: number; sell?: number };
    if (typeof json.buy === "number" && typeof json.sell === "number") {
      return { buy: json.buy, sell: json.sell };
    }
  } catch {
    // Ignore unreachable custom URL
  }
  return null;
}

export async function loadMarketRates(opts: {
  streetBuyChi: number;
  streetSellChi: number;
  usdStreet: number;
  customGoldFeedUrl?: string;
  forceRefresh?: boolean;
}): Promise<MarketRates> {
  const cached = await db.marketCache.get(CACHE_KEY);
  const now = Date.now();

  let usdMarket = cached?.payload.usdMarket ?? 26_075;
  let usdSource: "live" | "cached" = "cached";
  let usdUpdatedAt = cached?.updatedAt ?? now;

  if (opts.forceRefresh || !cached || now - cached.updatedAt > ONE_HOUR_MS) {
    const liveUsd = await fetchLiveUsdVnd();
    if (liveUsd) {
      usdMarket = liveUsd;
      usdSource = "live";
      usdUpdatedAt = now;
    }
  }

  let streetBuyChi = opts.streetBuyChi;
  let streetSellChi = opts.streetSellChi;
  if (opts.customGoldFeedUrl) {
    const customGold = await fetchCustomGoldQuote(opts.customGoldFeedUrl);
    if (customGold) {
      streetBuyChi = customGold.buy;
      streetSellChi = customGold.sell;
    }
  }

  const payload: MarketRates = {
    streetBuyChi,
    streetSellChi,
    usdMarket,
    usdStreet: opts.usdStreet,
    usdUpdatedAt,
    usdSource,
    goldHistory: defaultGoldHistory(streetBuyChi),
    usdHistory: defaultUsdHistory(usdMarket, opts.usdStreet),
  };

  await db.marketCache.put({ key: CACHE_KEY, payload, updatedAt: usdUpdatedAt });
  return payload;
}
