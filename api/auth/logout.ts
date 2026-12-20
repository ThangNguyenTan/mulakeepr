import { buildClearSessionCookie, isSecureRequest, jsonResponse } from "../_lib/auth.js";

export async function POST(request: Request): Promise<Response> {
  const cookie = buildClearSessionCookie(isSecureRequest(request));
  return jsonResponse({ ok: true }, 200, { "Set-Cookie": cookie });
}
