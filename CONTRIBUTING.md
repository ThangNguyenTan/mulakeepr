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

## Versioning & Releases
MulaKeepr follows [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`) with `package.json` as the single source of truth for the app version:
1. Bump `"version"` in `package.json` (Vite injects it into the app as `__APP_VERSION__`).
2. Move `[Unreleased]` entries in `CHANGELOG.md` under `[X.Y.Z] - YYYY-MM-DD` and update the comparison links.
3. Commit the release prep, create an annotated Git tag, and push with tags:
   ```bash
   git tag -a vX.Y.Z -m "Release vX.Y.Z"
   git push origin main --follow-tags
   ```
