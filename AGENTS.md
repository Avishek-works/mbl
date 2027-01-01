# MBL website: agent guide

Marketing site for Market Breakout Live (Indian trading community, partner offers). Astro 7 static pages + 5 Vercel serverless API routes. TypeScript, plain CSS, no UI framework or CMS. No database: Redis support exists but is switched off (no variables set).

## Finding things cheaply
1. Use the task table below. It usually names the one or two files you need.
2. Otherwise grep `docs/GRAPH.md`: one line per source file (size, purpose, imports), plus script/markup hooks and env variables.
3. Before changing a shared file, run `node scripts/graph.mjs <file or part of name>` for its users and the pages it affects.
4. Open source files only after that, and read large ones by section: `config/partners.ts` (grep `slug: '<partner>'`), `styles/global.css` (grep `───` for its 9 numbered sections), `components/Header.astro`, `scripts/ticker.ts`.

After adding, removing or renaming source files, or changing imports, run `npm run graph`.
Skip: `node_modules/`, `dist/`, `.astro/`, `qa-output/`, `package-lock.json`, images. Never read or commit `.data/` (real form submissions, personal data).

## Task → file (under `src/`)
| Task | File |
|---|---|
| Any outbound link, WhatsApp number, partner sign-up URL | `config/links.ts` |
| Partner page copy, steps, benefits, FAQs, poster layout | `config/partners.ts` |
| Partner page structure | `pages/partners/[slug].astro` + `components/partner/*` |
| Offers and giveaways / gallery items | `data/campaigns.ts` / `data/highlights.ts` |
| Campaign live/upcoming/ended logic | `lib/campaigns.ts` (shared), `scripts/campaigns.ts` (browser) |
| Navigation, site name, support hours, draft markers | `config/site.ts` |
| Risk and affiliate wording | `config/legal.ts` |
| Logos / posters | `config/brands.ts` / `config/posters.ts` |
| Form fields and validation | `lib/forms/definitions.ts` |
| Form submit, spam checks, storage | `pages/api/submit.ts`, `lib/forms/server.ts` |
| API checks (origin, size, methods), rate limits, security log | `lib/api.ts`, `lib/rate-limit.ts`, `lib/log.ts` |
| Response headers and content security policy (CSP) | `integrations/security-headers.mjs` (repo root) |
| Upstox claim verification (Google sign-in, sheet lookup, Telegram invites, claim records) | `lib/upstox/*`, `pages/api/upstox-claim.ts` (setup: README "Upstox verification") |
| Google Sheets tabs and columns (deployed by hand, README "Google Sheets setup") | `integrations/google-sheets/Code.gs` (repo root) |
| Ticker symbols, hours, holidays / data providers | `config/market.ts` / `lib/market/providers.ts` (background: `MARKET-DATA.md`) |
| Colours, type, buttons, spacing | `styles/global.css` (tokens at top) |
| Head tags, SEO, analytics loader | `layouts/BaseLayout.astro`, `lib/seo.ts` |
| Menus, drawer, reveals, click tracking | `scripts/main.ts` |

## Flows
- **Partner page:** `PARTNERS` → `getStaticPaths` → Hero, StepJourney, OfferSection, ClaimSection, HelpSection, Disclosures. `components/partner/actions.ts` turns each step action into a link plus tracking.
- **Form:** `definitions.ts` → `Form.astro` → `scripts/forms.ts` → `GET /api/form-token` → `POST /api/submit` → `storeSubmission()` (`file` or `webhook`) → success modal.
- **Upstox form:** same up to the token, then `POST /api/upstox-claim` (`endpoint` in `definitions.ts`) → `lib/upstox/claim.ts` → `sheet.ts` (→ `google.ts`), `store.ts`, `telegram.ts` → result panel in the form.
- **Ticker:** `scripts/ticker.ts` → `GET /api/market` → `lib/market/index.ts` → providers. BTC/ETH also stream from Binance in the browser.
- **Watch Live:** `scripts/onair.ts` and the header pill (`main.ts`) → `GET /api/live-status` → YouTube.

Partners: `upstox`, `lemonn` and `ind` (in that order) are `indian-markets`; `elefin` and `shark-exchange` are `gold-crypto`. Claims: `ind` and `shark-exchange` use forms, `upstox` a form verified instantly, `elefin` uses Telegram, `lemonn` has none.

## Rules
- Never invent links, offer amounts, eligibility, winners, registration numbers or market data. An unknown link is `null` (renders a "coming soon" control).
- Use `Cta.astro` for CTAs; it handles pending links, `rel` and tracking attributes.
- Content strings: `*word*` = gold emphasis, `[[text]]` = visible TBC marker. Render with `rich()`; use `plain()` for meta tags and labels.
- Gold is for CTAs and active states. Green and red are only for market moves; red also marks live indicators and form errors.
- Show posters whole, never cropped. Never redraw logos.
- Forms must never ask for passwords, OTPs, PINs or seed phrases. Show success only after the server confirms storage.
- `lib/env.ts` and `lib/forms/server.ts` are server-only; never import them from `src/scripts/`.
- API routes need `export const prerender = false`, a rate limit and an `ALL` 405 handler; form routes start with `readForm()` from `lib/api.ts`.
- A new outside script, image, frame or connection must be added to the CSP in `integrations/security-headers.mjs`, or browsers block it. The dev server sends no CSP: check the build.
- Never log personal data: use `logSecurity()` with hashed visitors.

## Commands
`npm run dev` (port 4321) · `npm run build` · `npm run posters` · `npm run og` (after partner name or headline changes).
Checks need the dev server and local Chrome or Edge: `node scripts/e2e.mjs`, `node scripts/qa.mjs --pages=/,/offers --vp=mobile`. There is no `preview` support; `node scripts/serve-build.mjs <port>` serves the last build. Upstox logic: `npm run build && npm run test:upstox` (no credentials needed). Security and headers: `npm run test:security` (also needs a build). Every outbound link, clicked: `node scripts/test-links.mjs <url>`; its list is the client's, kept apart from `config/links.ts` on purpose.

## Gotchas
- Never write to disk in a request: Vercel's is read-only. The `file` storage driver is for local use; on Vercel `webhook` is always used and needs `SUBMISSIONS_WEBHOOK_URL`.
- Redis is optional and currently unused, by the client's decision. Rate limits, duplicate protection and Upstox claim records are then kept in memory per function instance: weaker, and never storage (README "Running without Redis"). With `UPSTASH_REDIS_REST_*` or `KV_REST_API_*` set they are shared; the Upstox limits (`strict`) then refuse the request if Redis fails.
- `FORM_SECRET` is required on Vercel. `SUBMISSIONS_WEBHOOK_URL` is optional for Upstox only.
- `upstox` has no poster yet: `POSTERS.upstox` is `null` and its page leaves the poster section out.
- `README.md` is partly outdated: `config/founders.ts` and `data/story.ts` no longer exist, and several links it lists as missing are now set.
- `pages/sitemap.xml.ts` has a hand-written route list.
