# MulaKeepr Design System

## Overview

MulaKeepr is a personal finance and Vietnam markets ledger built for a single owner user. It tracks VND cash and bank balances, credit-card spending cycles (Cake and VPBank Z), emergency-fund goals, street gold quotes, USD/VND rates, and daily spending pace.

**Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`

- **Character:** Calm, ledger-exact, warm-editorial.
- **World:** Fine paper ledger and ink for light mode; matte slate desk and bone ink for dark mode.
- **Focal moments:** The net worth figure in the hero band and the real transaction-derived charts below it. Everything else stays quiet so figures lead.
- **Identity motif:** `Instrument Serif` (weight 400) for calm headings paired with `JetBrains Mono` tabular figures and a single hairline-bordered card language across both themes.

## Palette & Contrast

Both Dark and Light themes re-theme **every** band, card, control, and tooltip equally. Every text role meets WCAG AA contrast (at least 4.5:1 for normal text).

### Core Tokens

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `--canvas` | `#0b0c0e` | `#f6f3ec` | Main page canvas |
| `--surface-band` | `#0f1114` | `#efeae0` | Alternating hero and card-records bands |
| `--surface-card` | `#131519` | `#fffdf9` | Resting cards and modal sheets |
| `--surface-soft` | `#181b20` | `#f2eee5` | Subtle inset stages |
| `--surface-strong` | `#1f232a` | `#e8e2d6` | Secondary buttons, segmented tracks |
| `--surface-input` | `#0e1014` | `#f8f5ef` | Form fields |
| `--ink` | `#f3f0e8` | `#171511` | Primary text and active fills |
| `--body` | `#b8b3a8` | `#4c473d` | Running copy and nav links |
| `--muted` | `#938e82` | `#615b4f` | Labels, meta, axis text |
| `--primary` | `#2158f5` | `#2158f5` | Single brand accent (primary CTAs, lead chart/bar series) |
| `--primary-text` | `#8fb0ff` | `#1a47cc` | Accent text on surfaces |
| `--accent-yellow` | `#eab348` | `#9a6700` | Street gold semantic marker and series |
| `--semantic-up` | `#3ecf8e` | `#087849` | Gains, income, refunds |
| `--semantic-down` | `#ff6b6b` | `#b82935` | Expenses, debt, over-pace |
| `--border` | `rgba(243,240,232,0.085)` | `rgba(23,21,17,0.10)` | Default 1px card/section hairline |
| `--border-strong` | `rgba(243,240,232,0.16)` | `rgba(23,21,17,0.20)` | Outline buttons and interactive borders |

## Typography

- **Display / Headings (`--font-display`):** `Instrument Serif`, weight `400`, normal style.
  - Brand wordmark: `24px`.
  - Section, card, modal, and daily tip headings: unified `26px`, line-height `1.15`, letter-spacing `-0.015em`.
  - Command palette title: `22px`.
- **UI & Body (`--font-sans`):** `Plus Jakarta Sans`, weights `400`, `500`, `600`.
  - Body copy: `15px` to `16px`, line-height `1.5`.
  - Labels and table headers: `12px`, sentence case, weight `500`, color `--muted`.
- **Numbers (`--font-mono`):** `JetBrains Mono` with `font-variant-numeric: tabular-nums`. Used strictly for currency amounts, rates, deltas, dates, and chart ticks.

## Layout & Rhythm

- **Container:** `max-width: 1360px` centered, horizontal padding `clamp(16px, 3vw, 32px)`.
- **Band alternation:**
  1. Hero & Markets (`--surface-band`, bottom hairline border)
  2. Analytics & Dashboard (`--canvas`)
  3. Card Spending Records (`--surface-band`, top and bottom hairline borders)
  4. Daily 100k+ Tip & Footer (`--canvas`)
- **Grids:** Consistent `1.2fr 0.8fr` 2-column rhythm for Hero Top, Analytics, and Dashboard, collapsing cleanly to `1fr` below `1024px`.
- **Top Navigation:** Brand anchor, 5 real section anchors (`Markets`, `Analytics`, `Ledger`, `Card Records`, `Daily Tip` on desktop), language switcher, command trigger, theme toggle, privacy mask, OCR shortcut, and settings.

## Elevation, Radius & Motion

- **Radius scale:** `--r-sm: 6px` (tags, keycaps), `--r-md: 10px` (inputs, compact controls, row buttons), `--r-lg: 14px` (nested inset stages), `--r-xl: 18px` (cards and modal sheets), `--r-pill: 9999px` (buttons, segmented tracks).
- **Elevation:** Resting cards are flat with `1px solid var(--border)` (no heavy shadows, no background noise, no decorative glows). A single subtle hover shadow (`--shadow-hover`) lifts interactive cards gently. Modal sheets and tooltips carry elevated shadows.
- **Glassmorphism:** Used strictly on `.sheet-backdrop` (`backdrop-filter: blur(6px)`) only.
- **Motion:** `MOTION 1`. Fast color, border, background, and opacity transitions using `--ease-apple` (`cubic-bezier(0.22, 1, 0.36, 1)`). No looping pulses, no hover rotations, and no chart replay flicker on filter/quote updates. Respects `prefers-reduced-motion: reduce`.

## Accessibility & Data Honesty

- Minimum `44px` tap targets on mobile/coarse pointers for all icon buttons, row actions, steppers, and tooltip triggers.
- Visible `:focus-visible` ring on every focusable control and native `<button>` / `<a>` elements for interactive rows and actions.
- All dialogs expose `role="dialog"` and `aria-modal="true"`, and close on `Escape`.
- Charts and bullet graphs reflect recorded transactions, real spending-cycle dates, and real targets. Empty states clearly explain why data is empty and offer the next action.
