# MulaKeepr — Technical Architecture

## 1. Stack & Local-First Principles
- **Frontend:** Vite + React 19 + TypeScript (`strict: true`) + Tailwind CSS v4 (`@tailwindcss/vite`)
- **Local Persistence:** IndexedDB via **Dexie.js** (`dexie` + `dexie-react-hooks`)
- **Validation:** **Zod** for form payloads and JSON backup import/export
- **OCR:** **Tesseract.js** (`vie+eng`), lazy-loaded in-browser with Canvas contrast preprocessing
- **Testing:** **Vitest** + `@testing-library/react` + `jsdom`
- **Icons:** `lucide-react` (1.5px–1.8px stroke) + custom inline SVG charts

## 2. Skill Precedence Order
1. **Visual Tokens:** `design.md` (colors, flat elevation, `1px` hairlines, radii, weight-400 display, monospace numbers)
2. **Data Screens & Charts:** `dashboard-design` (bullet graphs, round axis ticks, max 6 category series, tooltip explanations, responsive widescreen expansion)
3. **Interaction Craft:** `apple-design` (`44px+` touch targets, centered modals / mobile bottom sheets, `cubic-bezier(0.22, 1, 0.36, 1)` motion, keyboard shortcuts `N`, `H`, `/`, `Esc`)
4. **Restraint & Copy:** `anti-slop` (zero AI-ism copy, zero decorative bloat)
5. **Engineering:** `ecc` (TDD for domain math & parsers, strict TS, CI checks)

## 3. Financial Accounting Engine (`src/domain/finance.ts`)
- **Deterministic Balances:** Wallet balances are derived from `initialBalance + sum(transactions)` so editing or deleting entries never causes balance drift.
- **Credit Card Accounting (`credit_card`):**
  - Expenses on `Cake Credit` or `VPBank Credit` increase card debt (subtracted from Net Worth) and count toward **Spent this month**.
  - Paying off a credit card from `ACB` is recorded as a `transfer` (neutral to monthly spending).
- **Street Gold Valuation:**
  - Held `chi` is valued at `streetBuyChi` (shop liquidation price).
  - Unrealized P&L = `(streetChiHeld * streetBuyChi) - costBasisVnd`.
- **Ledger Types:** `expense`, `income`, `transfer`, `savings_deposit`, `asset_trade`.

## 4. IndexedDB Schema (`src/storage/db.ts`)
- `wallets`: `id, name, type (bank | cash | credit_card | savings | street_gold | usd), currency, initialBalance, costBasisVnd`
- `transactions`: `id, type, amount, walletId, targetWalletId, category, note, date, createdAt`
- `savingsGoals`: `id, nameEn, nameVi, savedVnd, targetVnd, unit, createdAt`
- `cardRecords`: `id, bank (Cake | VPBank), cardLabel, dateTime, merchant, category, channel, amount, messageId, logged`
- `dailySummaries`: `id, date, spentToday, savedToday, incomeToday, liquidReconciled, note, verdict`
- `customTips`: `id, titleEn, titleVi, yieldText, timeText, stepsEn, stepsVi, createdAt`
- `marketCache`: `key, payload, updatedAt`
- `preferences`: `key, value` (language `en | vi`, `hideBalance`, `nwUnit`, `goldUnit`, `usdMode`, `streetBuyChi`, `streetSellChi`, `usdStreet`, `monthlyBudget`, `monthlySavingsTarget`, `gmailClientId`, `customGoldFeedUrl`, `onboardingDone`, `lastBackupAt`)

## 5. External Integrations (100% Client-Side)
- **USD/VND Live FX (`src/services/markets.ts`):**
  - Primary: `https://open.exchangerate-api.com/v6/latest/USD` (`CORS: *`, no key)
  - Fallback: `https://api.exchangerate.fun/latest?base=USD` (`CORS: *`, no key)
  - Cached in IndexedDB (`marketCache`) with 1-hour auto-refresh throttle and offline fallback.
- **Bank Email Parsing (`src/domain/bankEmailParser.ts` + `src/services/gmail.ts`):**
  - Decodes MIME `quoted-printable` UTF-8 and `base64` bodies.
  - Parses **Cake by VPBank** (`no-reply@cake.vn`) and **VPBank** (`customercare@care.vpb.com.vn`) alerts into structured `CardEmailRecord` objects.
  - Works offline via `.eml` drag-and-drop / file picker, or live via browser-only Google Identity Services OAuth (`gmail.readonly`).
