# Changelog

All notable changes to **MulaKeepr** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/ThangNguyenTan/mulakeepr/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/ThangNguyenTan/mulakeepr/releases/tag/v1.0.0
