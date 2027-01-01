# Market Breakout Live: website

This is a working prototype of the MBL website (round 3: simplified, mobile-first, trading-inspired). It has 6 core pages and 3 legal pages.
The forms, campaign status, market strip and analytics events all work.
No placeholder text is shown to visitors; open items for the client are listed below.

---

## 1. Run it

```bash
npm install
npm run dev            # http://localhost:4321  (live reload)
npm run build          # build → dist/
# Deploys to Vercel (uses @astrojs/vercel). Pages are static; /api/* run as serverless functions.
```

| Script | Purpose |
|---|---|
| `npm run posters` | Make the responsive web copies of the brand posters (`poster-originals/` → `public/posters/`). Resizes only, never crops |
| `npm run og` | Regenerate the social sharing images and app icons in `/public` |
| `node scripts/qa.mjs [url] [--full]` | Screenshots every page at 6 viewport sizes (1440, 1280, 820, 430, 390, 360). Reports console errors, horizontal overflow, broken links, heading order and missing alt text |
| `node scripts/e2e.mjs [url]` | End-to-end tests: form validation, server-confirmed success, storage, double-submit, seed-phrase block, error state, empty offers state, mobile menu, media lightbox |

The QA scripts use the locally installed Chrome or Edge.
On Git Bash, prefix them with `MSYS_NO_PATHCONV=1`.

**Stack:** Astro 7 builds the pages ahead of time as static HTML, which is fast and good for SEO.
The Vercel adapter (`@astrojs/vercel`) serves 5 small API routes as serverless functions.
Run QA scripts against `npm run dev` (the Vercel adapter has no `preview` command).
There is no CMS and no UI framework. There is no database; Redis (Upstash) is supported but not used.
The only runtime dependencies are Astro and the self-hosted fonts.

---

## 2. Where to edit things (no code knowledge needed)

| What | File |
|---|---|
| **All links**: YouTube, Telegram, VIP club, WhatsApp number, email, socials, partner account-opening, terms and website URLs | `src/config/links.ts` |
| Partner page content: headlines, steps, info cards, FAQs, disclosures | `src/config/partners.ts` |
| Elefin minimum deposit (one constant, updates everywhere) | `ELEFIN_MIN_DEPOSIT` in `src/config/partners.ts` |
| Global disclaimer (exact client wording) and Risk Disclosure points | `src/config/legal.ts` |
| Contests and giveaways (live, upcoming and completed, run by dates) | `src/data/campaigns.ts` |
| Highlights gallery: previous giveaways, winners, videos, events | `src/data/highlights.ts` |
| Founder bios, photos and quotes | `src/config/founders.ts` |
| Story chapters and pillars | `src/data/story.ts` |
| Navigation, site name, default description | `src/config/site.ts` |
| Market strip symbols, market hours, exchange holidays | `src/config/market.ts` |
| Form fields and validation (shared by browser and server) | `src/lib/forms/definitions.ts` |

**Theme:** all colours are tokens at the top of `src/styles/global.css`. Gold is for CTAs, active states and highlights; green and red are only for market movement, plus red for live indicators and form errors. Each brand page stages its poster differently: `offer.layout` in `src/config/partners.ts`.

**Formatting in content strings:** `*word*` sets the word in MBL gold (use sparingly).
`[[text]]` marks a draft placeholder. Do not publish pages that contain one (`showDraftMarkers` in `src/config/site.ts` styles them while reviewing).

**Images:** put files in `/public/images/…` and reference them as `/images/…`.

| Image | Size |
|---|---|
| Brand posters | Any ratio; shown whole. Put the file in `poster-originals/`, run `npm run posters`, register it (with alt text) in `src/config/posters.ts` |

### Campaign rules
Status is worked out automatically from `status`, `startDate` and `endDate`.
The visitor's browser checks it again, so an expired campaign disappears without a rebuild.
The homepage shows the "Contest & Giveaways" section only while a contest is live; otherwise the whole section is hidden. The `/offers` page lists live, upcoming and previous contests, or "No Live Contests", plus photo/video highlights once `src/data/highlights.ts` has entries. Every card carries a LIVE / UPCOMING / ENDED label that the browser re-checks against the dates.

To preview the state with nothing live, add `?offers=empty` to `/` or `/offers`.

---

## 3. Page-by-page summary

| Page | URL | Highlights |
|---|---|---|
| Home | `/` | Hero (no button) → market strip → **Free VIP Access** (two tabs: Indian Markets → Upstox, Lemonn, IND · Gold & Crypto → Elefin, Shark Exchange) → Contest & Giveaways (only while live) → Watch Live → community → Need Help? Contact Us (opens WhatsApp). About / Our Journey / The Long Game / Highlights archive are removed. |
| Contest & Giveaways | `/offers` | Live, upcoming and previous contests (status re-checked in the browser), or "No Live Contests" |
| Contact | `/contact` | Compact contact options (WhatsApp, Telegram, YouTube), full contact form |
| All partner pages | | One dark theme; compact hero; short steps; poster; then only the sections listed per brand below |
| Lemonn | `/partners/lemonn` | 3 steps: account → first F&O trade → course and VIP Club buttons; MRR note; poster; FAQ; no brand-specific disclosure |
| IND | `/partners/ind` | 3 steps: account → first F&O trade → **claim form** (server-validated, success modal); MRR note; poster; FAQ; disclosure |
| Elefin | `/partners/elefin` | 3 steps: account → US$50 minimum deposit → **@MBLGoldBot**; poster with Partner Change Process and Campaign Conditions cards; disclosure |
| Shark Exchange | `/partners/shark-exchange` | 2 steps: account → claim; poster; **manual claim form** that blocks seed and recovery phrases; disclosure |
| Legal | `/privacy-policy`, `/terms-and-conditions`, `/disclosures` | Still need legal review (the on-page draft notice was removed at the client's request) |
| 404 | any unknown URL | Branded page |

Every page also has:
- a compact header (Home · Contest & Giveaways · Indian Markets · Gold & Crypto · Watch Live · Contact) and a simple mobile drawer
- the LIVE / YouTube pill
- a **fixed bottom CTA** ("Get Free VIP Access ↗" on the homepage, "Avail offers ↗" on the Offers page, "Open <brand> account ↗" on partner pages) — a full-width bar on mobile, a small pill on desktop; it hides while a form field is focused
- the WhatsApp floating button, which sits at the right end of the bottom bar
- the footer, with the risk disclaimer and partner disclosure


---

## 4. Integrations

### Built and working
- **Forms** (`POST /api/submit`) are validated on both the browser and the server. Spam protection has 4 layers: a hidden honeypot field, a signed time token, rate limiting and same-origin checks. Duplicate clicks are ignored. Success is shown **only after the server confirms the data was stored**. Every request gets a reference number such as `MBL-IND-XXXXXX`.
- **Storage** has two options:
  - `file` (the default) appends to `.data/submissions/*.jsonl`. This file is outside the public site and excluded from git.
  - `webhook` POSTs JSON to Google Sheets (see "Google Sheets setup" below), or to your CRM, Zapier, n8n and similar tools.
  - Choose with `SUBMISSIONS_DRIVER`. On Vercel the disk is read-only, so `webhook` is always used there. IP addresses are stored only as hashes.
- **Market strip** (`GET /api/market`) uses a swappable adapter. It shows open / pre-open / closed status in IST, a last-updated timestamp, refreshes every 60 s while the market is open, and pauses when the tab is hidden.
- **Analytics** sends each event to `dataLayer`, so it works with Google Tag Manager, and to GA4 when `PUBLIC_GA4_ID` is set. A consent banner appears only when GA4 is on. Events tracked:
  - `partner_account_open`
  - `telegram_join_click`
  - `vip_club_click`
  - `whatsapp_click`
  - `youtube_click`
  - `campaign_view`
  - `campaign_cta_click`
  - `form_submit` (success, error or invalid)
- **SEO:**
  - unique titles and descriptions, canonical URLs, Open Graph and Twitter cards
  - a separate 1200×630 social image for each page
  - structured data: Organization, WebSite, BreadcrumbList, FAQPage, AboutPage and Person
  - `sitemap.xml`, `robots.txt` (which blocks `/api/`), clean URLs, semantic headings and alt text

### Google Sheets setup
Each form writes to its own tab: `Upstox`, `INDmoney`, `Shark Exchange` and `Contact`. The script is `integrations/google-sheets/Code.gs`.

1. Open the sheet with the Google account that should own the integration. Go to **Extensions → Apps Script**, replace the sample code with `Code.gs` and save.
2. **Project Settings → Script properties:** add `WEBHOOK_SECRET` with a long random value.
3. In the editor, run `setup` once and approve access. The four tabs appear.
4. **Deploy → New deployment → Web app.** Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec`. This opens only the script to the internet, not the sheet.
5. Set `SUBMISSIONS_DRIVER=webhook`, `SUBMISSIONS_WEBHOOK_URL` (the `/exec` URL) and `SUBMISSIONS_WEBHOOK_SECRET` (the same secret) in Vercel, then redeploy.
6. Share the sheet only with people who handle requests: it holds personal data.

`Status` and `Notes` are for the team; the website never fills them. Columns can be reordered and added, but do not rename the tabs or the script's headers. The Upstox form sends only the UCC code (column `Account ID`) and consent. When form fields change in `definitions.ts`, update `TABS` in `Code.gs` too, then use **Deploy → Manage deployments → Edit → New version** (this keeps the URL).

### Upstox verification
The Upstox form is checked at once (`POST /api/upstox-claim`, code in `src/lib/upstox/`). Until it is configured, visitors see "Verification Temporarily Unavailable".

The visitor enters a UCC code. It is looked up in the client's sheet on every submission: exact match, upper or lower case, spaces at the ends ignored. Only these columns are read, found by header: `UCC code`, `FnO Active`, `FnO Trade Done`.

| Sheet says | Visitor sees (exact wording in `claim.ts`) | Invite link |
|---|---|---|
| UCC code not in the sheet | Not found in our records yet, check again after 24 hours | None |
| `FnO Trade Done` = Yes | You have unlocked the access… + **Join VIP Club** | One per UCC code (see "Running without Redis"), single use, 48 h |
| `FnO Trade Done` = -, `FnO Active` = Yes | Complete your First F&O trade | None |
| `FnO Trade Done` = -, `FnO Active` = - | Complete KYC, F&O activation and first trade | None |
| Any other value, or the UCC code in two rows | Check your UCC code or message us on WhatsApp | None |
| Sign-in failed, sheet unreachable or slow, column renamed, no rows | Verification Temporarily Unavailable | None |

A UCC code that already has a link gets the same link again, as long as the sheet still says Yes. After it expires no second one is made: create one by hand in Telegram if the request is genuine. Without Redis both rules hold only within one server instance. Anyone who knows an eligible UCC code can claim its link, because the code is the only thing checked.

**Setup** (variables are described in `.env.example`)
1. **Google:** the site signs in with Workload Identity Federation: Vercel's own token is exchanged for a one-hour Google token (`google.ts`). There is no private key. Needed in the Google Cloud project: the *Google Sheets API* and *IAM Service Account Credentials API*, and the *Workload Identity User* role for the Vercel project on the service account. Share the sheet with the service account's email as **Viewer**; keep general access "Restricted".
2. **Sheet:** keep one fixed file, tab and header names. Format the `UCC code` column as **Plain text**, or Sheets turns codes such as `12E456` into numbers. To refuse old data, put the update date and time in a cell and set `UPSTOX_SHEET_UPDATED_CELL` (spreadsheet time zone must be India).
3. **Telegram:** add the bot to the group as an admin with the right to invite users. Start with the test bot and test group. To switch, change `UPSTOX_TELEGRAM_BOT_TOKEN` and `UPSTOX_TELEGRAM_CHAT_ID` and redeploy: links to the old group are not reused.
4. **Website:** set `FORM_SECRET` (command in `.env.example`). Redis is optional, see below. `SUBMISSIONS_WEBHOOK_URL` is optional for this form: it adds each new request to the `Upstox` tab of the team's forms sheet.
5. **Live check:** the Google permission covers only Vercel's *production* environment, so a preview deployment cannot read the sheet. Use `vercel deploy --prod --skip-domain`: a production deployment that the public domain does not point to. With `UPSTOX_VERIFICATION_ENABLED=true`, try one UCC code for each row of the table, and a good one twice (same link). Promote it only after that.

**If it says "Temporarily Unavailable"**, search the Vercel logs for `[upstox]`. `not_configured` lists missing and invalid variables by name. `copy_not_configured` (no `SUBMISSIONS_WEBHOOK_URL`) and `copy_failed` mean the team's copy did not reach the forms sheet; `"stored":false` means it is kept nowhere. Neither affects the visitor. `sheet_unavailable` has a `kind`: `google_auth` (sign-in; "audience" in the text means `GCP_AUDIENCE` does not match the provider), `sheets_api` (403 = sheet not shared, 404 = wrong ID, 400 = wrong tab), `timeout` or `sheet_data`. `invite_failed` is Telegram.

**Local development:** `npm run dev` cannot sign in to Google, so the form shows "Temporarily Unavailable"; use the tests below. To read a test sheet locally, grant the same role to the project's *development* environment, then `vercel env pull .env` and export `VERCEL_OIDC_TOKEN` from it in the shell. Never create a key for this.

**Running without Redis** (the current setup). Claim records, locks and rate limits are kept in the memory of each Vercel server instance, and lost when it stops or a new version is deployed. So:
- An eligible UCC code can get a second invite link when another instance answers. Each link is still single-use and expires.
- Rate limits apply per instance. They slow down one visitor, but are not reliable protection against a distributed attack: use the Vercel Firewall rule under "Security setup" as well.
- Nothing about a claim is stored permanently except the copy in the forms sheet, if the webhook is set. The Vercel logs show each event with its reference and a hash of the UCC code, for as long as the Vercel plan keeps logs.

To remove these limits, set the two `UPSTASH_REDIS_REST_*` variables (Upstash Redis from the Vercel Marketplace, eviction off) and redeploy. No code change is needed. Records are then in `mbl:upstox:claim:*` (one per UCC code), `mbl:upstox:audit` (last 20,000 events) and `mbl:upstox:copies` (copies the forms sheet did not accept).

**Tests:** `npm run build && npm run test:upstox` runs every case above against stand-ins for Google, Telegram and Redis.

### Security setup
Built in: rate limits, duplicate protection, size and origin checks, security headers and a content security policy. These need switching on in the dashboards:

1. **Redis** (optional, not used at present): Vercel → Storage → Upstash Redis. Free plan: 500,000 commands a month. Without it, rate limits are counted per server instance only, so step 3 matters more.
2. **Vercel → Firewall → Bot Protection:** start with *Log*, watch for a day, then *Challenge*.
3. **Vercel → Firewall → custom rule:** path starts with `/api/`, action *Rate Limit*, fixed window 60 s, 100 requests, key *IP*, then 429. This stops floods before they reach our code. Mobile networks share addresses between customers, so do not set it lower without checking the logs.
4. **Turnstile:** create a widget at Cloudflare (free), set both `TURNSTILE` variables, redeploy.
5. **During an attack:** Firewall → *Attack Mode* challenges every visitor. Turn it off afterwards.

**Logs:** in Vercel, search `[security]` (refused requests, 429s, bots), `[submit] storage failed` and `[upstox]`. Visitors appear as hashes only.
**Limits** can be changed with the `RATE_LIMIT_*` variables in `.env.example`.
**After each deployment:** `node scripts/test-links.mjs https://<site>`. It clicks every link but does not contact the partners.

**Poster:** save it as `poster-originals/upstox.png`, run `npm run posters`, then fill in `upstox` in `src/config/posters.ts`. The poster section appears by itself.

### Need keys or credentials (see `.env.example`)
| Variable | Purpose |
|---|---|
| `PUBLIC_SITE_URL` | **Required before launch.** Canonical URLs, sitemap and social image URLs currently use a placeholder domain. |
| `FORM_SECRET` | **Required on Vercel.** A long random string. Signs the anti-spam tokens and keys the hashes of IP addresses and UCC codes. |
| `SUBMISSIONS_DRIVER`, `SUBMISSIONS_WEBHOOK_URL`, `SUBMISSIONS_WEBHOOK_SECRET` | Where form submissions go in production. Required for INDmoney, Shark Exchange and Contact; optional for Upstox. |
| `UPSTASH_REDIS_REST_*` | Optional, not used at present. Shares rate limits, duplicate protection and Upstox claim records between server instances. |
| `UPSTOX_*`, `GCP_*` | Upstox claim verification; see above. |
| `INDIA_PROVIDER`, `MARKET_FEED_URL`, `MARKET_FEED_TOKEN`, `TWELVEDATA_API_KEY` | Live ticker: crypto is connected (Binance, no key); gold needs a Twelve Data key; Indian indices need a licensed vendor. No demo data — unconfigured tiles say so. See `MARKET-DATA.md`. |
| `PUBLIC_GA4_ID` | Google Analytics 4. |
| `PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile spam check. Optional but recommended. |
| `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID` | Optional. Makes the header pill show "Live now" while the channel is live. |

---

## 5. Missing client assets and content

**Links** still to be supplied: a support email address, each partner’s campaign terms and website, and any other social channels.

**Assets:**
- Official MBL logo. The current wordmark is an interim design.
- Founder portraits (×2)
- A photo of the founders together
- Campaign posters for each partner
- Partner logos
- Highlights: previous giveaway posters, winner photos (with consent), videos and event photos
- A YouTube thumbnail for the On Air screen

**Copy and facts** (not shown on the site until supplied):
- Founder bios, focus areas and quotes
- The Investographer chapter and its wording
- When MBL launched
- The live session schedule
- Offer details, eligibility and validity for each partner
- IND benefits
- Elefin: whether the deposit must be maintained, eligible regions and dates
- Shark Exchange: what counts as a qualifying first trade
- Whether VIP club access needs an account opened through MBL
- Support hours
- NSE/BSE holiday list in `src/config/market.ts`
- Whether the IND account ID field is required

---

## 6. Production backend requirements
1. **Host** on Vercel (configured). The pages are static; only `/api/*` runs as functions.
   - Rate limiting and duplicate protection need Redis to work across instances; see "Security setup".
   - The `file` storage driver does not work on Vercel (read-only filesystem): set `SUBMISSIONS_DRIVER=webhook`.
2. **Storage:** in production, use `webhook` (to a CRM or a sheet) or replace the store in `src/lib/forms/server.ts` with a database.
   - Personal data must be encrypted at rest.
   - Limit who can access it.
   - Set a retention period.
3. Set `FORM_SECRET`. Turn on Turnstile.
4. Put the site behind HTTPS with a CDN.

---

## 7. Compliance: outstanding items for the client's legal review

**Built-in safeguards already in place:**
- No guaranteed-return wording, fabricated testimonials, fake countdowns or invented figures
- The global disclaimer on every page, repeated inside the Risk Disclosure dropdown
- Affiliate disclosure in the footer of every page and on the IND, Elefin and Shark Exchange pages
- ASCI's crypto/VDA disclaimer wording on the crypto pages
- The SEBI "subject to market risks" line on the IND page and in the Risk Disclosure dropdown (removed from the Lemonn page body at the client's request)
- FEMA/LRS and RBI Alert List notes for overseas platforms
- Benefits always described as "subject to verification and partner terms"
- No form asks for passwords, OTPs, PINs or recovery phrases

**Still to confirm:**
- MBL is stated to be **not registered with SEBI** (client wording). Counsel should confirm what that allows MBL to publish.
- **SEBI rules on association between SEBI-registered firms (e.g. brokers) and unregistered finfluencers.** Partnerships with Indian brokers, affiliate payouts and any market commentary must be checked by counsel against SEBI's current circulars before launch.
- Each partner's regulatory and registration details, and whether each international platform may legally be promoted to Indian residents.
- Final wording of the Privacy Policy (DPDP Act 2023), Terms, Disclosures and giveaway rules. Missing: legal entity name and address, grievance officer, form-storage providers, retention periods, governing law, "last updated" dates.
- Consent from any giveaway winner whose name or photo is published.
