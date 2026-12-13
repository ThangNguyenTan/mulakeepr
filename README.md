# MulaKeepr

A **100% local-first, open-source personal finance controller** built for Vietnam-based money management. Track spending, savings, **ACB**, **Cake & VPBank credit cards**, **Street Gold (`Vàng chợ đen`) in `chi` (`chỉ`)**, **USD / VND**, **receipt OCR**, and a **daily 100k+ VND tip** — all stored privately in your browser's IndexedDB with zero cloud servers.

## Key Features
- **Instant Financial Pulse:** Net Worth (`VND | USD | Chi`), monthly spend vs. budget bullet graph, savings rate, safe daily pace, and bank-style `********` balance masking (`H` shortcut).
- **Street Gold (`chi` / `chỉ`) & USD / VND:** Pinned Street Gold quote (`Buy` / `Sell` / `Spread` + two-way `CHI ⇄ VND` converter + 7-day trend chart) and live `USD / VND` (`open.exchangerate-api.com` + `exchangerate.fun` fallback) with `Market | Street` toggle.
- **Card Spending Records (Cake & VPBank):** Drag & drop `.eml` alerts (or connect browser-only Google OAuth `gmail.readonly`) to parse Cake & VPBank credit card notifications into structured spending rows.
- **Local Receipt OCR:** Scan paper bills or paste screenshots (`Ctrl+V`) using 100% in-browser `tesseract.js` (`vie + eng`).
- **Sum Up Today:** End-of-day check-in modal that reconciles your day and generates a bilingual summary.
- **Daily 100k+ VND Tip:** 30 curated, Vietnam-grounded micro-income and savings ideas (plus custom user tips) with streak tracking.
- **Bilingual `EN | VI`:** Instant switching between clean English and natural Vietnamese.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. On first launch, use the **3-step Onboarding Wizard** to enter your current balances, or click **Load Demo Data** to explore immediately.

## Optional: Gmail Sync Setup (Cake & VPBank)
MulaKeepr connects directly from your browser to Gmail using Google Identity Services (`gmail.readonly`) — no backend server ever sees your emails.

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a free project.
2. Enable the **Gmail API**.
3. Configure **OAuth Consent Screen** (External, Testing mode) and add your Gmail address under **Test users**.
4. Create an **OAuth 2.0 Client ID** (Web application) and add `http://localhost:5173` (and your deployed origin) under **Authorized JavaScript origins**.
5. Paste the Client ID into **Settings & Backup → Gmail Sync** inside MulaKeepr.

## Scripts
- `npm run dev` — Start local Vite dev server
- `npm run typecheck` — Run strict TypeScript check (`tsc --noEmit`)
- `npm test` — Run Vitest unit test suite
- `npm run build` — Build production static bundle to `dist/`

## Documentation
- [Changelog](CHANGELOG.md)
- [Product Spec](docs/PRODUCT_SPEC.md)
- [Technical Architecture](docs/ARCHITECTURE.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Design System](design.md)
