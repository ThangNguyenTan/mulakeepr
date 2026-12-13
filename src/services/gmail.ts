import { parseBankEml } from "../domain/bankEmailParser";
import type { CardEmailRecord } from "../domain/types";

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            callback: (resp: GoogleTokenResponse) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

export function requestGmailAccessToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const tokenClient = window.google?.accounts?.oauth2?.initTokenClient({
      client_id: clientId.trim(),
      scope: "https://www.googleapis.com/auth/gmail.readonly",
      callback: (resp) => {
        if (resp.access_token) resolve(resp.access_token);
        else reject(new Error(resp.error || "OAuth canceled"));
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
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

export async function syncCardAlertsFromGmail(
  clientId: string
): Promise<CardEmailRecord[]> {
  const token = await requestGmailAccessToken(clientId);
  const query = encodeURIComponent(
    "from:(no-reply@cake.vn OR customercare@care.vpb.com.vn)"
  );

  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${query}&maxResults=25`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!listRes.ok) {
    throw new Error(`Gmail list error: ${listRes.status}`);
  }

  const listData = (await listRes.json()) as {
    messages?: Array<{ id: string }>;
  };
  const records: CardEmailRecord[] = [];

  for (const msg of listData.messages ?? []) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=raw`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!msgRes.ok) continue;
    const msgJson = (await msgRes.json()) as { raw?: string };
    if (!msgJson.raw) continue;

    const rawEml = decodeBase64Url(msgJson.raw);
    const parsed = parseBankEml(rawEml, msg.id);
    if (parsed) records.push(parsed);
  }

  return records;
}
