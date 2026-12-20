import { jsonResponse, requireSession } from "../_lib/auth.js";

export async function GET(request: Request): Promise<Response> {
  const user = await requireSession(request);
  if (!user) {
    return jsonResponse({ authenticated: false }, 401);
  }
  return jsonResponse({ authenticated: true, user }, 200);
}
