import type { CardEmailRecord, CardRecordKind, ExpenseCategory } from "./types";

export function decodeMimeBody(raw: string): string {
  let decoded = "";
  const qpRegex =
    /Content-Transfer-Encoding:\s*quoted-printable\r?\n(?:\r?\n)([\s\S]*?)(?=\r?\n--|$)/gi;
  const b64Regex =
    /Content-Transfer-Encoding:\s*base64\r?\n(?:\r?\n)([A-Za-z0-9+/\r\n=]+)/gi;

  let match: RegExpExecArray | null;
  while ((match = qpRegex.exec(raw)) !== null) {
    const unwrapped = match[1].replace(/=\r?\n/g, "");
    const bytes: number[] = [];
    for (let i = 0; i < unwrapped.length; i++) {
      if (
        unwrapped[i] === "=" &&
        /^[0-9A-Fa-f]{2}$/.test(unwrapped.slice(i + 1, i + 3))
      ) {
        bytes.push(parseInt(unwrapped.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(unwrapped.charCodeAt(i) & 0xff);
      }
    }
    decoded += " " + new TextDecoder("utf-8").decode(new Uint8Array(bytes));
  }

  while ((match = b64Regex.exec(raw)) !== null) {
    try {
      const cleaned = match[1].replace(/\s+/g, "");
      const bin = atob(cleaned);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      decoded += " " + new TextDecoder("utf-8").decode(bytes);
    } catch {
      // Ignore malformed base64 blocks
    }
  }

  const source = decoded || raw;
  return source
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function guessExpenseCategory(merchant: string): ExpenseCategory {
  const m = merchant.toLowerCase();
  if (/shopee|lazada|tiki|tiktok|uniqlo|zara/.test(m)) return "Shopping";
  if (
    /grabfood|highlands|starbucks|phở|coffee|food|kfc|lotte|pizza|bách\s*ho[áa]\s*xanh|bach\s*hoa\s*xanh|winmart|vinmart|coopmart|co\.opmart|circle\s*k|gs25|7-eleven|ministop|emart|aeon/i.test(
      m
    )
  ) {
    return "Food & Dining";
  }
  if (/grab|be\b|xanh|uber|petrol|bus|vnpay.*taxi/.test(m)) return "Transport";
  if (/evn|vnpt|viettel|fpt|internet|water|electric/.test(m)) {
    return "Housing & Bills";
  }
  if (/pharmacy|hospital|clinic|nha khoa|med/.test(m)) return "Health";
  return "Other";
}

function toIsoDate(ddmmyyyy: string): string {
  const m = ddmmyyyy.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return new Date().toISOString().slice(0, 10);
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function detectRecordKind(text: string, amountToken?: string): CardRecordKind {
  if (
    /hủy\s*giao\s*dịch|giao\s*dịch\s*(?:đã\s*)?(?:bị\s*)?hủy|cancel(?:led|ed)?|\bvoid\b|reversal|reversed|hoàn\s*tác|đảo\s*giao\s*dịch/i.test(
      text
    )
  ) {
    return "cancelled";
  }
  if (
    /hoàn\s*tiền|hoàn\s*trả|hoàn\s*phí|refund|cashback|replenish|nạp\s*tiền|thanh\s*toán\s*(?:dư\s*nợ|thẻ)|bù\s*tiền|cộng\s*tiền|credit\s*adjustment/i.test(
      text
    ) ||
    (amountToken ? /^\s*\+/.test(amountToken) : false)
  ) {
    return "refund";
  }
  return "spend";
}

export function parseBankEml(
  raw: string,
  messageId?: string
): CardEmailRecord | null {
  const text = decodeMimeBody(raw);

  // 1. Cake by VPBank alert format
  if (/cake\.vn|Cake by VPBank|Thông tin giao dịch/i.test(text)) {
    const cardMatch = text.match(/Số thẻ\s*([•*\d]+)/i);
    const typeMatch = text.match(/Giao dịch\s+(.+?)\s+Giá trị/i);
    const amtMatch = text.match(/Giá trị\s+([+-]?\s*[\d.,]+)\s*đ/i);
    const timeMatch = text.match(/Vào lúc\s+(\d{2}:\d{2}\s+\d{2}\/\d{2}\/\d{4})/i);
    const merchMatch = text.match(/Tại\s+(.+?)\s+Nguồn tiền/i);

    if (!amtMatch) return null;

    const amount = parseInt(amtMatch[1].replace(/[^0-9]/g, ""), 10);
    if (!Number.isFinite(amount) || amount <= 0) return null;

    const merchant = (merchMatch ? merchMatch[1] : "Cake Merchant").trim();
    const rawTime = timeMatch ? timeMatch[1].trim() : "13/12/2026";
    const hm = rawTime.match(/(\d{2}:\d{2})\s+(\d{2}\/\d{2}\/\d{4})/);
    const dateTime = hm ? `${hm[2]} ${hm[1]}` : rawTime;
    const dateIso = toIsoDate(dateTime);
    const channel: CardEmailRecord["channel"] = /ECOM/i.test(typeMatch?.[1] || "")
      ? "ECOM"
      : "POS";
    const last4 = cardMatch ? cardMatch[1].slice(-4) : "8811";
    const kind = detectRecordKind(
      `${typeMatch?.[1] ?? ""} ${merchant} ${text}`,
      amtMatch[1]
    );

    return {
      id: messageId || `cake-${dateTime}-${amount}-${merchant}`,
      bank: "Cake",
      cardLabel: `Cake · ••${last4}`,
      dateTime,
      dateIso,
      merchant,
      category: guessExpenseCategory(merchant),
      channel,
      amount,
      kind,
      messageId,
      logged: false,
    };
  }

  // 2. VPBank Credit Card alert format
  if (/vpb\.com\.vn|VPBank|BIẾN ĐỘNG SỐ DƯ/i.test(text)) {
    const amtMatch = text.match(/([+-]?\s*[\d.,]+)\s*VND\s*Số tiền thay đổi/i);
    const contentMatch = text.match(/Changed Amount\s+(.+?)\s+Nội dung/i);
    const timeMatch = text.match(
      /(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s*Thời gian/i
    );

    if (!amtMatch) return null;

    const amount = parseInt(amtMatch[1].replace(/[^0-9]/g, ""), 10);
    if (!Number.isFinite(amount) || amount <= 0) return null;

    const merchant = (contentMatch ? contentMatch[1] : "VPBank Transaction").trim();
    const dateTime = timeMatch ? timeMatch[1].slice(0, 16) : "11/12/2026 10:00";
    const dateIso = toIsoDate(dateTime);
    const kind = detectRecordKind(`${merchant} ${text}`, amtMatch[1]);

    return {
      id: messageId || `vpb-${dateTime}-${amount}-${merchant}`,
      bank: "VPBank",
      cardLabel: "VPBank Credit",
      dateTime,
      dateIso,
      merchant,
      category: guessExpenseCategory(merchant),
      channel: "Credit",
      amount,
      kind,
      messageId,
      logged: false,
    };
  }

  return null;
}
