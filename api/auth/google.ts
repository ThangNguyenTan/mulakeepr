import {
  buildSessionCookie,
  getAllowedEmails,
  isEmailAllowed,
  isSecureRequest,
  jsonResponse,
  signSessionToken,
  verifyGoogleIdToken,
} from "../_lib/auth.js";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as { credential?: unknown } | null;
    if (!body || typeof body.credential !== "string" || !body.credential.trim()) {
      return jsonResponse({ error: "Missing Google credential" }, 400);
    }

    const user = await verifyGoogleIdToken(body.credential.trim());
    const allowed = getAllowedEmails();
    if (!isEmailAllowed(user.email, allowed)) {
      return jsonResponse(
        { error: `Access denied for ${user.email}. This workspace is private.` },
        403
      );
    }

    const token = await signSessionToken(user);
    const cookie = buildSessionCookie(token, isSecureRequest(request));
    return jsonResponse(
      { authenticated: true, user, token },
      200,
      { "Set-Cookie": cookie }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Authentication failed";
    return jsonResponse({ error: message }, 401);
  }
}
