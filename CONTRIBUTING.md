# Contributing to MulaKeepr

Thank you for helping improve MulaKeepr!

## Development Workflow
1. Fork the repository and create a feature branch from `main`.
2. Install dependencies: `npm install`.
3. Follow TDD for any domain math or parser changes (`src/domain/*.test.ts`).
4. Ensure all checks pass before opening a pull request:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

## Privacy & Security Rules
- Never commit personal `.eml` files, `.csv` exports, or backup `.json` files.
- Never add analytics, telemetry, or external backend servers that transmit user financial data.
- Keep `src/i18n/en.ts` free of Vietnamese strings and `src/i18n/vi.ts` natural.
