# MulaKeepr — Implementation Plan

- [x] **Phase 0:** Install external skill packs (`dashboard-design`, `apple-design`, `anti-slop`, `ecc`)
- [x] **Phase 1:** Initialize Git (`main`), `.gitignore` (protecting `*.eml`), tracking docs, open-source files (`LICENSE`, `README.md`, `CONTRIBUTING.md`, CI workflow, PWA manifest), and Vite + React 19 + TypeScript + Tailwind v4 scaffold
- [x] **Phase 2:** Encode `design.md` tokens (`src/styles/tokens.css`) and strict bilingual `EN | VI` i18n dictionaries (`src/i18n/`)
- [x] **Phase 3:** Build & TDD-test pure domain engine (`finance.ts`, `format.ts`, `bankEmailParser.ts`, `receiptParser.ts`, `tips.ts`, `schemas.ts`)
- [x] **Phase 4:** Implement Dexie IndexedDB storage, JSON/CSV backup, live USD/VND market service, `tesseract.js` local OCR, and browser Gmail OAuth client
- [x] **Phase 5:** Assemble responsive UI components, interactive SVG charts, Card Spending Records band, Daily 100k+ Tip band, and modals (`EntryModal`, `SumUpTodayModal`, `OnboardingModal`, `SettingsBackupModal`)
- [x] **Phase 6:** Run `npm run typecheck`, `npm test`, `npm run build`, EN-leak audit, smoke test, and clean conventional Git commits
