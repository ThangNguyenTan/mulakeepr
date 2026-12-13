# MulaKeepr — Product Specification

## 1. Overview
**MulaKeepr** is a 100% local-first, open-source personal finance controller built for Vietnam-based money management. All user financial data stays in browser **IndexedDB** with zero cloud tracking or backend servers.

## 2. Core User Requirements
- **Instant Financial Clarity:** Above-the-fold view of **Current Money (Net Worth)**, **Spent this month**, **Saved this month**, **Safe daily pace**, **Street Gold (`Vàng chợ đen`)**, and **USD / VND**.
- **Bilingual Out of the Box (`EN | VI`):**
  - Instant language toggle in the top nav bar.
  - Strict separation: English mode uses clean natural English (`Chi`, `Tael`, `Street Gold`, `Buy`, `Sell`, `Street`, `Cake Credit`, `VPBank Credit`); Vietnamese mode uses natural Vietnamese (`Chỉ`, `Lượng`, `Vàng chợ đen`, `Mua vào`, `Bán ra`, `Chợ đen`, `Thẻ Cake`, `Thẻ VPBank`).
- **Primary Accounts & Cards:**
  - Primary bank: **ACB**
  - Physical cash: **VND Cash**
  - Credit cards: **Cake Credit** (`Cake by VPBank`), **VPBank Credit**
  - Savings: **Savings Vault**
  - Assets: **Street Gold (`chi` / `chỉ`)** and **USD Stash**
- **Gold Tracking (`Street Gold` / `Vàng chợ đen` Only — No SJC):**
  - Default unit is **`chi` (`chỉ`)** (`1 tael / lượng = 10 chi`), with a `Chi | Tael` toggle.
  - Street Gold is tracked via **Pinned Shop Quote** (`Buy` / `Sell` per `chi`), **Auto-Linked Spread**, or optional user **Custom JSON Feed URL**, plus a 7-day trend chart and two-way `CHI ⇄ VND` converter.
  - Gold holdings value into Net Worth at **Shop Buy Price (liquidation value)** and show live unrealized P&L against purchase cost basis.
- **USD / VND Tracking:**
  - Live market rate via `open.exchangerate-api.com` (fallback: `exchangerate.fun`) + toggleable **Street (`Chợ đen`)** cash rate, 7-day dual trend chart, and two-way comma-formatted `USD ⇄ VND` converter.
- **Privacy Mask (`H` or Eye Icon):**
  - Bank-style **`********`** masking on **Total Money (Net Worth)** and its 3 breakdown pills (`***`) while keeping market rates, charts, and UI controls crisp.
- **Add / Scan Entry Modal (`N` shortcut or `+ Log Entry`):**
  - Centered `540px` modal (bottom sheet on mobile `≤ 640px`), zero horizontal scrollbars.
  - 5 ledger types (`expense`, `income`, `savings_deposit`, `transfer`, `asset_trade`), hero amount stage with quick-add chips (`+50k`, `+100k`, `+200k`, `+500k`, `+1M`), selectable wallet & category pills, and sticky dynamic footer CTA.
  - **Local Paper / Receipt OCR (`Scan Receipt` tab):** 100% browser-local `tesseract.js` (`vie+eng`) supporting drag & drop, camera/file picker, `Ctrl+V` clipboard paste, and sample Vietnamese slips.
- **Sum Up Today (`Tổng kết hôm nay`):**
  - End-of-day check-in modal for today's spending by category, saved amount, income earned, and ACB+Cash balance reconciliation.
  - Updates dashboard state and generates a personalized bilingual summary + tomorrow action target.
- **Card Spending Records (`Sao kê chi tiêu thẻ`):**
  - Dedicated band displaying Cake & VPBank credit card alerts parsed into structured table rows (`Date & Time`, `Card`, `Merchant`, `Category`, `Channel`, `Amount`, `Status`).
  - Supports drag & drop / `+ Import .eml` (MIME `quoted-printable` & `base64` parser), `Sync Gmail` (browser-only Google OAuth `gmail.readonly`), `All | Cake | VPBank` filtering, and 1-click `+ Log` into the main ledger.
- **Daily 100k+ VND Tip:**
  - 1 deterministic daily tip (`YYYY-MM-DD`) from 30 curated Vietnam-grounded micro-income & savings tactics (plus custom user tips), budget-pace awareness, `Mark Done & Log +150k`, `Save Tip`, and `Next Idea`.
- **First-Time Onboarding Wizard:**
  - 3-step initial financial status capture (ACB/Cash/Cake/VPBank → Savings/Street Gold `chi` & cost basis/USD → Monthly Budget/Savings Target/Language) + `Load Demo Data` + `Skip`.

## 3. Visual & UX Design Rules
- **Coinbase `design.md` Tokens:** `#0a0b0d` dark hero, `#16181c` elevated dark cards, `#ffffff` canvas, `#f7f7f7` soft bands, `#eef0f3` strong fills, `#dee1e6` hairlines, single `#0052ff` primary action accent, `#05b169` / `#cf202f` text-only deltas (never button/badge fills), `#f4b000` gold glyph/chart accent only, weight-`400` display headlines, `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`).
- **Dashboard Design & Apple HIG:** Fluid widescreen container (`max-width: 1920px`, 3-column grid at `≥ 1440px`), bullet graphs for budgets & goals, top-5 + Other category breakdown, smooth `cubic-bezier(0.22, 1, 0.36, 1)` chart animations, `44px+` touch targets, `prefers-reduced-motion` support.
