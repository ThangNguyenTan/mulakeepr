// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET as getData } from "../data.js";
import { GET as getMe } from "../auth/me.js";
import {
  buildSessionCookie,
  getAllowedEmails,
  isEmailAllowed,
  parseCookies,
  SESSION_COOKIE,
  signSessionToken,
  verifySessionToken,
} from "./auth.js";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";

describe("cloud auth & API security", () => {
  it("signs and verifies session tokens and rejects tampered tokens", async () => {
    const token = await signSessionToken(
      { email: "Owner@Example.com", name: "Owner" },
      TEST_SECRET
    );
    const verified = await verifySessionToken(token, TEST_SECRET);
    expect(verified).toEqual({
      email: "owner@example.com",
      name: "Owner",
      picture: undefined,
    });

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(await verifySessionToken(tampered, TEST_SECRET)).toBeNull();
    expect(await verifySessionToken(token, "wrong-secret-0123456789abcdef0123456789")).toBeNull();
  });

  it("enforces case-insensitive allowlist and fails closed when empty", () => {
    const allowed = getAllowedEmails("UserOne@gmail.com, usertwo@gmail.com ");
    expect(allowed).toEqual(["userone@gmail.com", "usertwo@gmail.com"]);
    expect(isEmailAllowed("userone@gmail.com", allowed)).toBe(true);
    expect(isEmailAllowed("USERONE@GMAIL.COM", allowed)).toBe(true);
    expect(isEmailAllowed("attacker@gmail.com", allowed)).toBe(false);
    expect(isEmailAllowed("userone@gmail.com", [])).toBe(false);
  });

  it("parses cookies and builds HttpOnly SameSite=Lax cookies", () => {
    const cookieStr = buildSessionCookie("abc.def.ghi", true);
    expect(cookieStr).toContain(`${SESSION_COOKIE}=abc.def.ghi`);
    expect(cookieStr).toContain("HttpOnly");
    expect(cookieStr).toContain("SameSite=Lax");
    expect(cookieStr).toContain("Secure");

    const parsed = parseCookies(`foo=1; ${SESSION_COOKIE}=abc%2Edef; bar=hello`);
    expect(parsed.foo).toBe("1");
    expect(parsed[SESSION_COOKIE]).toBe("abc.def");
    expect(parsed.bar).toBe("hello");
  });

  it("returns 401 for unauthenticated /api/auth/me and /api/data requests", async () => {
    const meRes = await getMe(new Request("https://app.example.com/api/auth/me"));
    expect(meRes.status).toBe(401);

    const dataRes = await getData(new Request("https://app.example.com/api/data"));
    expect(dataRes.status).toBe(401);
  });

  it("accepts valid Authorization Bearer token fallback for cross-site iframes", async () => {
    const prevSecret = process.env.SESSION_SECRET;
    const prevAllowed = process.env.ALLOWED_EMAIL;
    process.env.SESSION_SECRET = TEST_SECRET;
    process.env.ALLOWED_EMAIL = "owner@example.com";

    try {
      const validToken = await signSessionToken(
        { email: "owner@example.com", name: "Owner" },
        TEST_SECRET
      );
      const okRes = await getMe(
        new Request("https://app.example.com/api/auth/me", {
          headers: { Authorization: `Bearer ${validToken}` },
        })
      );
      expect(okRes.status).toBe(200);
      const okBody = (await okRes.json()) as { authenticated: boolean; user?: { email: string } };
      expect(okBody.authenticated).toBe(true);
      expect(okBody.user?.email).toBe("owner@example.com");

      const tamperedRes = await getMe(
        new Request("https://app.example.com/api/auth/me", {
          headers: { Authorization: `Bearer ${validToken.slice(0, -4)}xxxx` },
        })
      );
      expect(tamperedRes.status).toBe(401);

      const outsiderToken = await signSessionToken(
        { email: "outsider@example.com", name: "Outsider" },
        TEST_SECRET
      );
      const outsiderRes = await getMe(
        new Request("https://app.example.com/api/auth/me", {
          headers: { Authorization: `Bearer ${outsiderToken}` },
        })
      );
      expect(outsiderRes.status).toBe(401);
    } finally {
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
      if (prevAllowed === undefined) delete process.env.ALLOWED_EMAIL;
      else process.env.ALLOWED_EMAIL = prevAllowed;
    }
  });
});
