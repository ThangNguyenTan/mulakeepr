# Changelog

All notable changes to **MulaKeepr** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.4] - 2026-12-22

### Fixed
- **TopNav Ctrl+K Trigger Pill:** Switched `.icon-btn-dark.cmd-trigger-btn` from grid to horizontal inline-flex alignment with pill padding on desktop and compact icon-only sizing below `640px` so the `Ctrl+K` button aligns evenly with neighboring nav buttons.

## [1.3.3] - 2026-12-22

### Fixed
- **Ctrl+K Command Palette Modal:** Portaled `CommandPalette` to `document.body` using the design system's `.sheet-backdrop` and `.sheet` modal classes instead of unstyled `.modal-backdrop`/`.modal-panel` classes, added body scroll locking, and added `ArrowUp`/`ArrowDown` + `Enter` and `Escape` keyboard navigation.

## [1.3.2] - 2026-12-22

### Changed
- **20th-to-19th Spending Cycle:** Updated `computeMonthlyStats` and `computeCategoryBreakdown` (`getSpendingPeriodWindow`) to measure monthly spend, savings rate, safe daily pace, and category breakdown from the 20th of the previous month through the 19th of the current month, displayed on `NetWorthHero` and available as a 1-click `Cycle` filter pill in `LedgerModal`.

## [1.3.1] - 2026-12-22

### Fixed
- **Net Spending After Refunds:** Merchant refunds and cancelled card charges now offset `Spending Breakdown`, `Monthly Spend`, `Safe Daily Pace`, `Savings Rate`, `Cashflow Chart`, and `LedgerModal` category display/filtering (while excluding credit card bill repayments).

## [1.3.0] - 2026-12-22

### Added
- **Append Missing Statement Mode:** Added an `Append Missing` reconciliation mode (`buildStatementAppendSync`) alongside `Replace Statement` in `StatementVerifyModal` with multiset deduplication so missing card transactions can be appended without wiping existing statement records.

### Fixed
- **Vietnamese `đ` & Timestamp Parsing:** Updated `AMT_RE` and description cleanup to handle Unicode `đ`/`VNĐ` suffixes and strip `HH:MM` timestamps, and categorized Vietnamese grocery/convenience stores (`Bách Hoá Xanh`, etc.) under `Food & Dining`.

## [1.2.2] - 2026-12-22

### Fixed
- **Overlay Stacking & Bleed-Through:** Lifted `LedgerModal` to the root of `App.tsx`, raised overlay `z-index` values above `body::before` (`1000` backdrop, `1010` modal with `isolation: isolate`, `1020` toast, `1030` chart tooltip), and removed hover `transform` from `.light-card`, `.records-card`, and `.tip-card`.

## [1.2.1] - 2026-12-22

### Fixed
- **LedgerModal Clipping & Flicker:** Portaled `LedgerModal` directly into `document.body` via `createPortal` and locked body scroll while open so `.light-card:hover` transforms no longer trap `position: fixed` or clip/flicker the modal.

## [1.2.0] - 2026-12-22

### Added
- **All Transactions Table Modal (`LedgerModal`):** Clicking `Show all` on the Ledger card now opens a sortable, multi-filter transactions table modal with search, type pills (`All`, `Expense`, `Income`, `Refunds`, `Savings`, `Gold & USD`), wallet/category/date-range filters, live inflow/outflow/net summary strip, pagination, and row actions.

## [1.1.2] - 2026-12-22

### Fixed
- **Refund Display & Green Styling:** Displayed card refund/cancelled entries with a leading `+` sign and green (`var(--semantic-up)`) color across the Ledger (`LedgerCard`), Card Records (`CardRecordsBand`), and Statement Modal (`StatementVerifyModal`), and fixed CSS specificity so base ink colors never override `.up` / `.down`.

## [1.1.1] - 2026-12-22

### Changed
- **Statement-First Source of Truth:** Uploading a Cake or VPBank credit card statement (`.pdf`, `.csv`, `.txt`) now wipes all old mail-sync `cardRecords` and linked transactions for that card, replaces overlapping statement months, and keeps the other bank, non-overlapping months, and manual entries intact (with atomic `Undo`).
- **Unsigned Statement Rows Treated as Refunds:** Any bank statement line without a leading `-` sign (and not in an explicit CSV `Debit` column / `DR` suffix) is classified as a refund/credit, while leading `-` / `−` / `–` rows are treated as spending.
- **Multi-Page & Large PDF Hardening:** Clustered PDF text extraction (`<= 2.5pt` Y-tolerance), multi-line wrapped row coalescing, repeated header filtering, expanded date formats, unique IDs for identical same-day transactions, and expandable full statement preview.

## [1.1.0] - 2026-12-21

### Added
- **Statement Auto-Logging (Cake & VPBank):** Uploaded or pasted Cake and VPBank credit card statements (`.pdf`, `.csv`, `.txt`) automatically log missing items and unlogged email matches into the ledger with zero double-counting and an `Undo` toast.
- **Unlog Card Spending Records:** Logged card email rows now display an `Unlog` (`Bỏ ghi`) button to remove the linked transaction from the ledger and counts.
- **Command Palette & Quick Shorthand Entry (`Ctrl+K`):** Natural-language quick log (e.g. `65k coffee acb`, `+3.5m freelance`, `2m save`) and searchable keyboard actions (`N`, `S`, `H`, `T`, `/`, `?`).
- **Batch Card Logging & Ledger Power-Ups:** `Log all pending (N)` in Card Spending Records, one-click transaction duplicate with `Undo`, interactive wallet drill-down filter chip, expandable `Show all` ledger, empty filter state, and backup freshness indicator.
- **Cloud Sync & Statement Verification:** Optional Google-authenticated Vercel Postgres sync (`api/`) and statement cycle reconciliation.

### Changed
- Extracted shared `MarketTrendSvg`, `seedData`, `entryBuilders`, and `useHotkeys` modules, and added Vite `manualChunks` bundle splitting.

## [1.0.0] - 2026-12-13

### Added
- **Local-First IndexedDB Storage:** Dexie-backed persistence for wallets, transactions, savings goals, card spending records, and preferences, with JSON & CSV export/import.
- **Instant Financial Pulse & Bank-Style Masking:** Net Worth hero (`VND | USD | Chi`), monthly spend vs. budget bullet graph, savings rate, safe daily pace, and `********` masking (`H` shortcut).
- **Accounts & Wallets:** Built-in support for `ACB`, `Cake Credit`, `VPBank Credit`, `VND Cash`, `Savings Vault`, `Street Gold (chi)`, and `USD Stash`.
- **Street Gold (`chi` / `chỉ`) & Live USD/VND:** Pinned Street Gold quote (`Buy` / `Sell` / `Spread` + two-way comma-formatted `CHI ⇄ VND` converter + 7-day trend chart) and live `USD / VND` (`open.exchangerate-api.com` + `exchangerate.fun` fallback) with `Market | Street` toggle.
- **Card Spending Records (Cake & VPBank):** Drag-and-drop `.eml` parser and browser-only Google OAuth (`gmail.readonly`) sync producing a structured spending table with one-click `+ Log`.
- **Local Receipt OCR:** 100% in-browser `tesseract.js` (`vie + eng`) scanner with image upload and `Ctrl+V` clipboard paste inside the centered `EntryModal`.
- **Sum Up Today & Onboarding:** End-of-day check-in modal with bilingual financial verdict, plus a 3-step initial status onboarding wizard with demo data option.
- **Daily 100k+ VND Tip:** Deterministic daily Vietnam-grounded micro-income and savings tip with streak tracking, saved tips, and custom user tips.
- **Bilingual `EN | VI` UI:** Instant switching between clean English and natural Vietnamese.

[Unreleased]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.3.2...HEAD
[1.3.2]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.2.2...v1.3.0
[1.2.2]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.1.2...v1.2.0
[1.1.2]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/ThangNguyenTan/mulakeepr/releases/tag/v1.0.0
