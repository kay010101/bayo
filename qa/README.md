# Bayo QA

Run from the repo root against a running server (`npm run build && npx next start -p 3100`) with a local Postgres
(`DATABASE_URL` in `.env.local`, then `node scripts/migrate.mjs && node scripts/seed-demo.mjs`, and an admin via
`ADMIN_EMAIL=admin@bayo.test ADMIN_PASSWORD=admin12345 node scripts/seed-admin.mjs`). Needs Python + Playwright.

| Script | What it checks |
|---|---|
| `python3 qa/run.py http://localhost:3100 qa/.shots/sweep` | Every page × 4 languages × light/dark (+ mobile): console errors, HTTP errors, overflow, direction, untranslated text. Writes `report.json` + screenshots. |
| `python3 qa/e2e_merchant.py` | Signup → welcome → product with options and stock → languages, transfer account, coupon. |
| `python3 qa/e2e_orders.py` | Kurdish storefront → checkout with coupon + landmark → timeline → labels, CSV, fake/block, transfer receipt, analytics. |
| `python3 qa/e2e_admin.py --cleanup` | Admin: payment, suspend/unsuspend, announcement; deletes the test stores. |
| `python3 qa/e2e_wave5.py` | Billing requests, staff roles, share cards, bulk drafts, reviews, couriers, PWA files. |

A change is done when `npx tsc --noEmit`, `npx eslint src`, `npm run build` are clean and the sweep reports
0 console errors, 0 HTTP errors, 0 overflow, 0 direction mismatches.
