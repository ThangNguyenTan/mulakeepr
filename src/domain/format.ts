export function fmtNum(n: number, lang: "en" | "vi" = "en"): string {
  const loc = lang === "vi" ? "vi-VN" : "en-US";
  return Math.round(n).toLocaleString(loc);
}

export function fmtVnd(n: number, lang: "en" | "vi" = "en"): string {
  return `${fmtNum(n, lang)} ₫`;
}

export function fmtCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1")}M`;
  }
  if (abs >= 1_000) {
    return `${Math.round(n / 1_000)}k`;
  }
  return `${Math.round(n)}`;
}

export function parseFormattedNumber(raw: string): number {
  const cleaned = String(raw || "").replace(/,/g, "").trim();
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : NaN;
}

export function formatWithCommas(raw: string, allowDecimal: boolean): string {
  const cleaned = String(raw || "").replace(/[^0-9.]/g, "");
  if (!cleaned) return "";
  if (!allowDecimal) {
    const digits = cleaned.replace(/\./g, "");
    return digits ? Number(digits).toLocaleString("en-US") : "";
  }
  const parts = cleaned.split(".");
  const intPart = parts[0] ? Number(parts[0]).toLocaleString("en-US") : "0";
  if (parts.length === 1) return parts[0] ? intPart : "";
  return `${intPart}.${parts.slice(1).join("").slice(0, 3)}`;
}
