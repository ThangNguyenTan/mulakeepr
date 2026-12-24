import { createRemoteJWKSet, jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "mk_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export interface SessionUser {
  email: string;
  name?: string;
  picture?: string;
}

export function getAllowedEmails(raw = process.env.ALLOWED_EMAIL): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string, allowed: string[]): boolean {
  if (!email || allowed.length === 0) return false;
  return allowed.includes(email.trim().toLowerCase());
}

export async function verifyGoogleIdToken(credential: string): Promise<SessionUser> {
  const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GMAIL_CLIENT_ID || "").trim();
  if (!clientId) {
    throw new Error("Server missing GOOGLE_CLIENT_ID");
  }

  const { payload } = await jwtVerify(credential, GOOGLE_JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
  });

  if (payload.email_verified !== true || typeof payload.email !== "string") {
    throw new Error("Google account email is not verified");
  }

  return {
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === "string" ? payload.name : undefined,
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
  };
}

function getSessionSecretBytes(secretOverride?: string): Uint8Array {
  const secret = (secretOverride ?? process.env.SESSION_SECRET ?? "").trim();
  if (secret.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  user: SessionUser,
  secretOverride?: string
): Promise<string> {
  const secret = getSessionSecretBytes(secretOverride);
  return new SignJWT({
    email: user.email,
    name: user.name,
    picture: user.picture,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.email)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret);
}

export async function verifySessionToken(
  token: string,
  secretOverride?: string
): Promise<SessionUser | null> {
  try {
    const secret = getSessionSecretBytes(secretOverride);
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    if (typeof payload.email !== "string" || !payload.email) return null;
    return {
      email: payload.email.trim().toLowerCase(),
      name: typeof payload.name === "string" ? payload.name : undefined,
      picture: typeof payload.picture === "string" ? payload.picture : undefined,
    };
  } catch {
    return null;
  }
}

export function parseCookies(header: string | null): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function isSecureRequest(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) return forwardedProto.split(",")[0].trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function buildSessionCookie(token: string, isSecure: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookie(isSecure: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export function extractBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token ? token : null;
}

export async function requireSession(request: Request): Promise<SessionUser | null> {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[SESSION_COOKIE] || extractBearerToken(request.headers.get("authorization"));
  if (!token) return null;

  const user = await verifySessionToken(token);
  if (!user) return null;

  const allowed = getAllowedEmails();
  if (!isEmailAllowed(user.email, allowed)) return null;

  return user;
}

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}
