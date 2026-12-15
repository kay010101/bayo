# Working on Bayo with AI agents (Claude, GPT Astra / Codex, others)

Bayo (بايو) is an Iraqi Shopify-style platform: Instagram shops get a store at `/s/<slug>`; customers order by
WhatsApp, cash on delivery, transfer with receipt, or Wayl. Next.js 16 App Router, Tailwind v4, Postgres (`postgres` client),
server actions. Read `AGENTS.md` first: this Next.js version differs from older ones.

## Branches
- `main` deploys to production (Netlify) on every push. Never push unreviewed work to `main`.
- Each agent works on its own branch (`astra-ui`, `claude-…`) and opens a pull request. One topic per PR, small diffs.
- Don't reformat files you aren't changing. Don't rename message keys other code uses.

## Hard rules
- **Languages:** every user-visible string lives in `src/i18n/messages/<area>/{ar,ckb,bad,en}.ts`. `ar.ts` (Iraqi Arabic) is the
  source of truth; the other three are typed `typeof ar`. Add a key to all four. Server: `getI18n()`; client: `useI18n()`.
  Numbers, money, dates: `num()`, `money()`, `dateFmt()` from `src/i18n/format.ts` (Western digits). Accept Arabic/Kurdish
  digits in inputs with `latinDigits()`.
- **Direction:** Arabic and Kurdish are RTL, English is LTR. Use logical utilities (`ms-`, `pe-`, `start-`, `text-start`).
- **Dark mode:** `<html data-mode>`; colours come from tokens in `src/app/globals.css` (`bg-paper`, `bg-surface`, `text-ink`,
  `text-muted`, `border-line`, `bg-bayo-solid`, …). Hard-coded light colours need a `dark:` variant. Text on the yellow tag uses
  `text-on-tag`.
- **Type:** IBM Plex Sans Arabic everywhere. Never put negative letter-spacing on Arabic-script text.
- **Elevation and motion:** only `shadow-soft` / `shadow-lift` / `shadow-float`, and `--ease-soft` with `--dur-fast|base|slow`.
  Motion answers an action (hover, press, open, confirm); respect `prefers-reduced-motion`.
- **Identity:** paper `#ECEBF1`, ink `#1C1433`, violet `#4F2BF5` (actions), yellow price tag `#FFD43B` (prices only), radius 28
  panels, pill buttons. Keep it; refine, don't replace.
- **Security:** every dashboard action is scoped by `requireStore()` / `requireOwner()`; admin by `requireAdmin()`. Prices and
  totals are recomputed on the server. SQL only through tagged templates. Plan gates only via `planFeatures()` in `src/lib/plan.ts`.
- **Schema:** append to `db/schema.sql` with `if not exists` (it runs on every deploy). Never drop or rewrite existing columns.
- **Honesty:** no invented testimonials, customer counts or statistics in marketing copy.

## Before opening a PR
See `qa/README.md`: typecheck, lint, build, the page sweep and the end-to-end scripts must pass. Attach before/after
screenshots (mobile 390px and desktop, Arabic + one LTR, light + dark) for any visual change.
