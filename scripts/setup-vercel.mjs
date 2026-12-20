#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const ROOT = process.cwd();
const IS_WIN = process.platform === "win32";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function runVercel(args, opts = {}) {
  const res = spawnSync("npx", ["--yes", "vercel", ...args], {
    cwd: ROOT,
    shell: IS_WIN,
    encoding: "utf8",
    stdio: opts.capture ? ["pipe", "pipe", "pipe"] : "inherit",
    input: opts.stdinValue,
  });
  return res;
}

function parseEnvList(rawOutput) {
  const keys = new Set();
  for (const line of (rawOutput || "").split(/\r?\n/)) {
    const m = line.trim().match(/^([A-Z0-9_]+)\s+/);
    if (m) keys.add(m[1]);
  }
  return keys;
}

async function upsertVercelEnv(name, value, target, existingKeys) {
  if (existingKeys.has(name)) {
    runVercel(["env", "rm", name, target, "--yes"], { capture: true });
  }
  const addRes = runVercel(["env", "add", name, target], {
    capture: true,
    stdinValue: `${value}\n`,
  });
  if (addRes.status !== 0) {
    throw new Error(`Failed to set ${name} for ${target}: ${addRes.stderr || addRes.stdout}`);
  }
}

async function main() {
  console.log("\n=== MulaKeepr Cloud Setup (Vercel + Neon Postgres + Google Auth) ===\n");

  const localEnv = {
    ...loadEnvFile(path.join(ROOT, ".env")),
    ...loadEnvFile(path.join(ROOT, ".env.local")),
  };
  const rl = readline.createInterface({ input, output });

  try {
    let clientId = (
      process.env.VITE_GMAIL_CLIENT_ID ||
      localEnv.VITE_GMAIL_CLIENT_ID ||
      localEnv.GOOGLE_CLIENT_ID ||
      ""
    ).trim();
    let allowedEmail = (
      process.env.ALLOWED_EMAIL ||
      localEnv.ALLOWED_EMAIL ||
      localEnv.VITE_GMAIL_HINT ||
      ""
    ).trim();

    if (!clientId) {
      clientId = (await rl.question("Google OAuth Client ID: ")).trim();
    } else {
      console.log(`Using Google Client ID from local env: ${clientId}`);
    }

    if (!allowedEmail) {
      allowedEmail = (await rl.question("Allowed Gmail address (owner): ")).trim();
    } else {
      console.log(`Using Allowed Email from local env: ${allowedEmail}`);
    }

    if (!clientId || !allowedEmail) {
      throw new Error("Both Google OAuth Client ID and Allowed Email are required.");
    }

    console.log("\n1. Checking Vercel authentication...");
    const whoami = runVercel(["whoami"], { capture: true });
    if (whoami.status !== 0) {
      console.log("Opening Vercel login...");
      const login = runVercel(["login"]);
      if (login.status !== 0) throw new Error("Vercel login failed.");
    } else {
      console.log(`Logged in to Vercel as: ${whoami.stdout.trim().split(/\r?\n/).pop()}`);
    }

    console.log("\n2. Linking Vercel project...");
    const link = runVercel(["link", "--yes"]);
    if (link.status !== 0) throw new Error("Vercel link failed.");

    const lsProd = runVercel(["env", "ls", "production"], { capture: true });
    const lsPrev = runVercel(["env", "ls", "preview"], { capture: true });
    const prodKeys = parseEnvList(lsProd.stdout);
    const prevKeys = parseEnvList(lsPrev.stdout);

    if (!prodKeys.has("DATABASE_URL")) {
      const localDbUrl = (process.env.DATABASE_URL || localEnv.DATABASE_URL || "").trim();
      if (localDbUrl.startsWith("postgres")) {
        console.log("\n3. Uploading DATABASE_URL from local env to Vercel...");
        await upsertVercelEnv("DATABASE_URL", localDbUrl, "production", prodKeys);
        await upsertVercelEnv("DATABASE_URL", localDbUrl, "preview", prevKeys);
      } else {
        console.log("\n3. Provisioning Neon Postgres via Vercel Marketplace...");
        const neonRes = runVercel(["integration", "add", "neon"]);
        const refreshedLs = runVercel(["env", "ls", "production"], { capture: true });
        const refreshedKeys = parseEnvList(refreshedLs.stdout);

        if (neonRes.status !== 0 || !refreshedKeys.has("DATABASE_URL")) {
          console.log(
            "\nCould not auto-detect DATABASE_URL from Neon integration. You can create a free DB at https://neon.tech and paste the connection string below."
          );
          const dbUrl = (await rl.question("Paste Neon DATABASE_URL (postgresql://...): ")).trim();
          if (!dbUrl.startsWith("postgres")) {
            throw new Error("Valid PostgreSQL DATABASE_URL is required.");
          }
          await upsertVercelEnv("DATABASE_URL", dbUrl, "production", prodKeys);
          await upsertVercelEnv("DATABASE_URL", dbUrl, "preview", prevKeys);
        } else {
          console.log("Neon Postgres DATABASE_URL provisioned.");
        }
      }
    } else {
      console.log("\n3. DATABASE_URL already configured on Vercel.");
    }

    console.log("\n4. Uploading MulaKeepr environment variables (production & preview)...");
    const localSecret = (process.env.SESSION_SECRET || localEnv.SESSION_SECRET || "").trim();
    const sessionSecret =
      localSecret.length >= 32 ? localSecret : crypto.randomBytes(48).toString("hex");
    const envVars = {
      VITE_CLOUD_MODE: "true",
      VITE_GMAIL_CLIENT_ID: clientId,
      VITE_GMAIL_HINT: allowedEmail,
      GOOGLE_CLIENT_ID: clientId,
      ALLOWED_EMAIL: allowedEmail,
    };

    for (const [key, val] of Object.entries(envVars)) {
      await upsertVercelEnv(key, val, "production", prodKeys);
      await upsertVercelEnv(key, val, "preview", prevKeys);
    }

    if (!prodKeys.has("SESSION_SECRET")) {
      await upsertVercelEnv("SESSION_SECRET", sessionSecret, "production", prodKeys);
    }
    if (!prevKeys.has("SESSION_SECRET")) {
      await upsertVercelEnv("SESSION_SECRET", sessionSecret, "preview", prevKeys);
    }

    console.log("\n5. Deploying MulaKeepr to Vercel Production...");
    const deploy = runVercel(["--prod", "--yes"], { capture: true });
    process.stdout.write(deploy.stdout || "");
    process.stderr.write(deploy.stderr || "");
    if (deploy.status !== 0) {
      throw new Error("Vercel production deployment failed.");
    }

    const combined = `${deploy.stdout || ""}\n${deploy.stderr || ""}`;
    const urls = combined.match(/https:\/\/[a-zA-Z0-9.-]+\.vercel\.app/g) || [];
    const prodUrl = urls[urls.length - 1] || "https://your-project.vercel.app";

    console.log("\n=== Deployment Complete! ===");
    console.log(`Live URL: ${prodUrl}`);
    console.log("\nFINAL ONE-TIME STEP in Google Cloud Console:");
    console.log("Open Credentials -> your OAuth 2.0 Client ID -> Authorized JavaScript origins");
    console.log(`Add: ${prodUrl}`);
    console.log("Then open your live URL and sign in with:", allowedEmail);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("\nSetup failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
