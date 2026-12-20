import { parseBankEml } from "../domain/bankEmailParser";
import { getSyncDateRangeForStatementMonth } from "../domain/statementCycle";
import type { CardEmailRecord } from "../domain/types";

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: {
              theme?: "outline" | "filled_black" | "filled_blue";
              size?: "large" | "medium" | "small";
              shape?: "pill" | "rectangular" | "circle" | "square";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              width?: number;
            }
          ) => void;
        };
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            hint?: string;
            callback: (resp: GoogleTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

export function requestGmailAccessToken(
  clientId: string,
  loginHint?: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const tokenClient = window.google?.accounts?.oauth2?.initTokenClient({
      client_id: clientId.trim(),
      scope: "https://www.googleapis.com/auth/gmail.readonly",
      hint: loginHint?.trim() || undefined,
      callback: (resp) => {
        if (resp.access_token) resolve(resp.access_token);
        else reject(new Error(resp.error || "OAuth canceled"));
      },
      error_callback: (err) => {
        reject(new Error(err?.message || err?.type || "OAuth popup closed"));
      },
    });

    if (!tokenClient) {
      reject(new Error("Google Identity Services script not loaded"));
      return;
    }

    tokenClient.requestAccessToken();
  });
}

function decodeBase64Url(input: string): string {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

export async function syncCardAlertsFromGmail(
  clientId: string,
  loginHint?: string,
  statementMonth?: string | "all"
): Promise<CardEmailRecord[]> {
  const token = await requestGmailAccessToken(clientId, loginHint);
  const baseQuery = "from:(no-reply@cake.vn OR customercare@care.vpb.com.vn)";
  let dateFilter = "newer_than:90d";
  if (statementMonth && statementMonth !== "all") {
    const range = getSyncDateRangeForStatementMonth(statementMonth);
    dateFilter = `after:${range.afterQuery} before:${range.beforeQuery}`;
  }
  const query = encodeURIComponent(`${baseQuery} ${dateFilter}`);

  const messageIds: string[] = [];
  let pageToken: string | undefined;
  while (messageIds.length < 200) {
    const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
    url.searchParams.set("q", decodeURIComponent(query));
    url.searchParams.set("maxResults", "100");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const listRes = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!listRes.ok) {
      throw new Error(`Gmail list error: ${listRes.status}`);
    }

    const listData = (await listRes.json()) as {
      messages?: Array<{ id: string }>;
      nextPageToken?: string;
    };

    for (const msg of listData.messages ?? []) {
      messageIds.push(msg.id);
      if (messageIds.length >= 200) break;
    }

    if (!listData.nextPageToken || messageIds.length >= 200) break;
    pageToken = listData.nextPageToken;
  }

  const records: CardEmailRecord[] = [];
  for (const id of messageIds) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=raw`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!msgRes.ok) continue;
    const msgJson = (await msgRes.json()) as { raw?: string };
    if (!msgJson.raw) continue;

    const rawEml = decodeBase64Url(msgJson.raw);
    const parsed = parseBankEml(rawEml, id);
    if (parsed) records.push(parsed);
  }

  return records;
}
