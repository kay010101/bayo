# Task for Astra: a fourth storefront theme

Branch: `astra-ui` (already updated from `main`). Open a pull request into `main` when done. Read `AGENTS.md`,
`docs/AI-COLLAB.md` and `qa/README.md` first.

## Goal
Add a fourth store theme a merchant can pick, with its own clear character, next to the existing three:
`soft` (clean, rounded), `boutique` (warm, Naskh headings, sharp corners), `night` (dark, bold).
Suggested direction (you may propose a better one in the PR): **`souq`** — a warm, market-inspired look for food,
sweets, perfume and gift shops: sand/cream background, deep date-brown text, generous product photos, rounded-square
cards, prices on the yellow tag. Must stay readable and not look like a template.

## Where themes live (change all of these)
- `src/app/globals.css` and `src/styles/storefront.css`: theme variables on `.sf[data-theme="…"]` (`--sf-bg`, `--sf-fg`,
  `--sf-card`, radii, etc.). Copy how `soft`/`boutique`/`night` are built, including their **dark-mode** variants
  (`[data-mode="dark"]` and the `prefers-color-scheme` block for `[data-mode="system"]`, never when `.sf[data-mode="light"]`).
- `src/app/dashboard/actions.ts` (`saveAppearance`) and `src/app/dashboard/welcome/actions.ts` (`THEMES`): allow the new key.
- `src/app/dashboard/settings/SettingsForms.tsx` and `src/app/dashboard/welcome/WelcomeSteps.tsx`: add the preview card.
- Messages: the theme name/description in `src/i18n/messages/{merchant,dashboard,landing}/{ar,ckb,bad,en}.ts`
  (all four languages; find the keys used for the existing theme names).
- Landing page "themes" section (`src/app/page.tsx`) shows the theme phones: add the fourth.
- Share cards (`src/lib/og/render.ts`) read the store accent only; no change needed unless you want a theme tint.
- `db/schema.sql`: `stores.theme` is free text with default `'soft'`; no migration needed.

## Must pass
- Works with every accent colour, including white and near-black (`data-accent="light"` exists for pale accents).
- Light and dark, Arabic/Kurdish (RTL) and English (LTR), 390px phone and desktop.
- Product grid, product page (gallery, options, sticky bar), cart/checkout steps, order page (success, cancelled,
  timeline, transfer box, rating), track page, paused page, footer.
- `npx tsc --noEmit`, `npx eslint src`, `npm run build`, `python3 qa/run.py …` with 0 console/HTTP/overflow/direction issues.
- PR description: screenshots of the store home + product page + checkout in the new theme (light + dark, ar + en, phone).
