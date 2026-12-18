# Market Breakout Live: website

This is a working prototype of the MBL website (round 3: simplified, mobile-first, trading-inspired). It has 6 core pages and 3 legal pages.
The forms, campaign status, market strip and analytics events all work.
Every placeholder is visible on screen and listed below.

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
| `npm run og` | Regenerate the social sharing images and app icons in `/public` |
| `node scripts/qa.mjs [url] [--full]` | Screenshots every page at 6 viewport sizes (1440, 1280, 820, 430, 390, 360). Reports console errors, horizontal overflow, broken links, heading order and missing alt text |
| `node scripts/e2e.mjs [url]` | End-to-end tests: form validation, server-confirmed success, storage, double-submit, seed-phrase block, error state, empty offers state, mobile menu, media lightbox |

The QA scripts use the locally installed Chrome or Edge.
On Git Bash, prefix them with `MSYS_NO_PATHCONV=1`.

**Stack:** Astro 7 builds the pages ahead of time as static HTML, which is fast and good for SEO.
The Vercel adapter (`@astrojs/vercel`) serves 4 small API routes as serverless functions.
Run QA scripts against `npm run dev` (the Vercel adapter has no `preview` command).
There is no CMS, no database and no UI framework.
The only runtime dependencies are Astro and the self-hosted fonts.

---

## 2. Where to edit things (no code knowledge needed)

| What | File |
|---|---|
| **All links**: YouTube, Telegram, VIP club, WhatsApp number, email, socials, partner account-opening, terms and website URLs | `src/config/links.ts` |
| Partner page content: headlines, steps, offer details, benefits, conditions, FAQs, disclosures | `src/config/partners.ts` |
| ELEFIN minimum deposit (one constant, updates everywhere) | `ELEFIN_MIN_DEPOSIT` in `src/config/partners.ts` |
| Offers and giveaways (live, upcoming and completed, run by dates) | `src/data/campaigns.ts` |
| Highlights gallery: previous giveaways, winners, videos, events | `src/data/highlights.ts` |
| Founder bios, photos and quotes | `src/config/founders.ts` |
| Story chapters and pillars | `src/data/story.ts` |
| Navigation, site name, default description | `src/config/site.ts` |
| Market strip symbols, market hours, exchange holidays | `src/config/market.ts` |
| Form fields and validation (shared by browser and server) | `src/lib/forms/definitions.ts` |

**Formatting in content strings:** `*word*` sets the word in red (use sparingly).
`[[text]]` marks a placeholder and shows a visible **TBC** tag.
Set `showDraftMarkers: false` in `src/config/site.ts` once all content is final.

**Images:** put files in `/public/images/…` and reference them as `/images/…`.

| Image | Size |
|---|---|
| Campaign posters | 1080×1350 (4:5), or 16:9 for IND |

### Campaign rules
Status is worked out automatically from `status`, `startDate` and `endDate`.
The visitor's browser checks it again, so an expired campaign disappears without a rebuild.
The homepage shows **one** featured item: a live offer first, then an upcoming one, then the latest ended one. With none at all it shows an empty state and a Join Telegram button. The `/offers` page lists current, upcoming and previous campaigns plus the photo/video highlights. Every card carries a LIVE / UPCOMING / ENDED label that the browser re-checks against the dates.

To preview the empty state, add `?offers=empty` to `/` or `/offers`.

---

## 3. Page-by-page summary

| Page | URL | Highlights |
|---|---|---|
| Home | `/` | Compact offer strip with one button → NIFTY market strip → **choose your market** (two tabs: Indian Markets → LEMONN, IND · Gold & Crypto → ELEFIN, SHARK EXCHANGE) → one featured offer + "View all offers" → Watch Live → community → help channels. About / Our Journey / The Long Game / Highlights archive are removed. |
| Offers & Giveaways | `/offers` | Current offers, upcoming, previous giveaways (status re-checked in the browser), photos and videos gallery, empty state |
| Contact | `/contact` | Contact options (WhatsApp, email, Telegram, YouTube), partner help links, full contact form |
| All partner pages | | One dark theme; compact hero; 3 short steps; poster + offer details + benefits + conditions grouped; claim form; WhatsApp-led help with collapsed FAQs; full disclosures |
| LEMONN | `/partners/lemonn` | 3 steps: account → offers → VIP club; poster area; help and FAQ |
| IND | `/partners/ind` | 3 steps: account → claim benefits (**claim form**, server-validated, success modal) → join the community |
| ELEFIN | `/partners/elefin` | **Campaign conditions with the US$50 minimum deposit**; benefits; guided **Telegram claim** |
| SHARK EXCHANGE | `/partners/shark-exchange` | First-trade journey; **manual claim form** that blocks seed and recovery phrases |
| Legal | `/privacy-policy`, `/terms-and-conditions`, `/disclosures` | Draft templates, clearly marked for legal review |
| 404 | any unknown URL | Branded page |

Every page also has:
- a compact header (Home · Offers & Giveaways · Indian Markets · Gold & Crypto · Watch Live · Contact) and a simple mobile drawer
- the LIVE / YouTube pill
- a **fixed bottom CTA** ("AVAIL OFFERS ↗" on the homepage and Offers page, "Open <brand> account ↗" on partner pages) — a full-width bar on mobile, a small pill on desktop; it hides while a form field is focused
- the WhatsApp floating button, which sits at the right end of the bottom bar
- the footer, with the risk disclaimer and partner disclosure


---

## 4. Integrations

### Built and working
- **Forms** (`POST /api/submit`) are validated on both the browser and the server. Spam protection has 4 layers: a hidden honeypot field, a signed time token, rate limiting and same-origin checks. Duplicate clicks are ignored. Success is shown **only after the server confirms the data was stored**. Every request gets a reference number such as `MBL-IND-XXXXXX`.
- **Storage** has two options:
  - `file` (the default) appends to `.data/submissions/*.jsonl`. This file is outside the public site and excluded from git.
  - `webhook` POSTs JSON to your CRM, Google Apps Script, Zapier, n8n and similar tools.
  - Choose with `SUBMISSIONS_DRIVER`. IP addresses are stored only as hashes.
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

### Need keys or credentials (see `.env.example`)
| Variable | Purpose |
|---|---|
| `PUBLIC_SITE_URL` | **Required before launch.** Canonical URLs, sitemap and social image URLs currently use a placeholder domain. |
| `FORM_SECRET` | A long random string. Signs the anti-spam tokens. |
| `SUBMISSIONS_DRIVER`, `SUBMISSIONS_WEBHOOK_URL`, `SUBMISSIONS_WEBHOOK_SECRET` | Where form submissions go in production. |
| `MARKET_PROVIDER=http`, `MARKET_FEED_URL`, `MARKET_FEED_TOKEN` | A licensed market feed. Until set, the strip shows **demo values clearly labelled "Demo values — not live data"**. Index data usually needs an exchange or vendor licence — see `MARKET-DATA.md` for options and costs. |
| `PUBLIC_GA4_ID` | Google Analytics 4. |
| `PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile spam check. Optional but recommended. |
| `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID` | Optional. Makes the header pill show "Live now" while the channel is live. |

---

## 5. Missing client assets and content

**Links.** These currently show a "coming soon" notice when clicked:
- Telegram community
- VIP Trading Club
- Telegram claims handle (ELEFIN)
- WhatsApp number
- Support email
- For each of the 4 partners: account-opening URL, campaign terms URL and website
- Any other social channels

**Assets:**
- Official MBL logo. The current wordmark is an interim design.
- Founder portraits (×2)
- A photo of the founders together
- Campaign posters for each partner
- Partner logos
- Highlights: previous giveaway posters, winner photos (with consent), videos and event photos
- A YouTube thumbnail for the On Air screen

**Copy and facts** (shown with **TBC** tags):
- Founder bios, focus areas and quotes
- The Investographer chapter and its wording
- When MBL launched
- The live session schedule
- Offer details, eligibility and validity for each partner
- IND benefits
- ELEFIN: whether the deposit must be maintained, eligible regions and dates
- SHARK EXCHANGE: what counts as a qualifying first trade
- Whether VIP club access needs an account opened through MBL
- Support hours
- NSE/BSE holiday list in `src/config/market.ts`
- Whether the IND account ID field is required

---

## 6. Production backend requirements
1. **Host** on Vercel (configured). The pages are static; only `/api/*` runs as functions.
   - Rate limiting and duplicate protection are kept in memory per function instance. Use Turnstile, and move them to Redis/Upstash for stronger guarantees.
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
- Affiliate disclosure on every partner page and in the footer
- ASCI's crypto/VDA disclaimer wording on the crypto pages
- The SEBI "subject to market risks" line on the Indian partner pages
- FEMA/LRS and RBI Alert List notes for overseas platforms
- Benefits always described as "subject to verification and partner terms"
- No form asks for passwords, OTPs, PINs or recovery phrases

**Still to confirm:**
- MBL's **regulatory registration status**, if any. Every "not investment advice" line has a TBC marker.
- **SEBI rules on association between SEBI-registered firms (e.g. brokers) and unregistered finfluencers.** Partnerships with Indian brokers, affiliate payouts and any market commentary must be checked by counsel against SEBI's current circulars before launch.
- Each partner's regulatory and registration details, and whether each international platform may legally be promoted to Indian residents.
- Final wording of the Privacy Policy (DPDP Act 2023), Terms, Disclosures and giveaway rules.
- Consent from any giveaway winner whose name or photo is published.
