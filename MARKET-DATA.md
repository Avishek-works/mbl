# Live market data — what is connected, what is needed

There is **no demo data** on the site any more. Every tile is either filled from a real feed or shows "Unavailable" / "Feed not connected".

## Status (verified 18 Dec 2026, from the build machine)

| Asset | Source | Real-time? | Status |
|---|---|---|---|
| **BTC, ETH** | Binance public market data. REST `data-api.binance.vision` (server) + WebSocket `data-stream.binance.vision` (browser) | Real-time, streams every second | **Connected and verified** (REST + WebSocket returned live ticks). Kraken is the automatic REST fallback. No key. |
| **GOLD (XAU/USD)** | Twelve Data `quote?symbol=XAU/USD` if `TWELVEDATA_API_KEY` is set, otherwise gold-api.com | Near real-time (market hours Sun 22:00 → Fri 22:00 UTC) | **gold-api.com verified returning a live spot price on 18 Dec 2026** (price only — no % change; its terms for commercial display are unconfirmed). Twelve Data path is written but untested (needs your key); it adds % change. |
| **NIFTY 50, BANK NIFTY, SENSEX** | Nothing enabled by default (`INDIA_PROVIDER=off`) | — | **Needs a licensed vendor decision.** Shows "Feed not connected". |

## Indian indices — licensing (the real blocker)
NSE/BSE index values are exchange-licensed content. Public-website display needs either an NSE Data & Analytics agreement or a feed from an **authorised vendor** whose contract allows website display. NSE's published tariff lists a Nifty 50 real-time index feed in the ₹2.5 lakh/yr range plus separate display/redistribution terms; NSE allows vendors to show 15-minute-delayed data on their own terminals without extra display fees, but delayed data supplied as a feed to others needs written consent. (Figures from NSE's 2026 pricing files — confirm with the vendor.)

| Option | Notes | Fit |
|---|---|---|
| **TrueData / Global Datafeeds (GDFL)** (NSE-authorised vendors) | REST + WebSocket, real-time or 15-min delayed, quote-based. Ask explicitly for **public website display** rights for Nifty 50, Bank Nifty, Sensex. | **Recommended** |
| **NSE Data & Analytics (direct)** | Official; costly; slower to onboard | Possible |
| **Twelve Data / EODHD** | Delayed Indian indices on some paid plans; check display/redistribution terms | Possible (delayed) |
| **Broker APIs (Kite, Upstox, Dhan…)** | Licensed for the account holder's own use | **Not suitable** for a public site |
| **Scraping NSE/Google, unofficial endpoints** | Breaks terms | **Do not use** |
| `INDIA_PROVIDER=yahoo` | Built-in *interim* switch using Yahoo's unofficial chart endpoint (~15 min delayed). **Not licensed for redistribution** — use only for internal preview, never at public launch. Not verified from the build machine. | Interim only |

Plug a vendor in without touching the site: put a small proxy in front of it that returns
```json
{ "quotes": [ { "id": "nifty50", "price": 0, "change": 0, "changePct": 0, "asOf": "2026-12-18T10:01:00Z" },
              { "id": "banknifty", … }, { "id": "sensex", … } ] }
```
then set `INDIA_PROVIDER=http`, `MARKET_FEED_URL`, `MARKET_FEED_TOKEN` (server-side only; never reaches the browser).

## How the ticker behaves
- Each asset is handled independently: NIFTY/BANK NIFTY/SENSEX (IST session), GOLD (24h Mon–Fri), BTC/ETH (24×7).
- **Market closed:** the last value the feed returned (for NIFTY/BANK NIFTY/SENSEX this is the last session's close) and its % change stay on screen, tagged **CLOSE · <date>**. Live values are tagged **LIVE** (green dot), delayed feeds **DELAYED**.
- **No data:** an asset with no real value (e.g. Indian indices while `INDIA_PROVIDER=off`) is hidden from the strip — no dashes, no placeholders, no sample numbers.
- **Motion (round 6):** the strip scrolls right → left continuously and loops seamlessly. Hover, keyboard focus or touch-and-hold pauses it; the ❚❚ button at the right stops/starts it (WCAG 2.2.2); with reduced motion it is static and swipeable.
- **Delayed / stale:** a feed that should be updating but is older than its limit (India 25 min, gold 15 min, crypto 3 min) is labelled **STALE**.
- **Reconnect:** crypto WebSocket reconnects with back-off (1 s → 30 s) and polling continues meanwhile; polling backs off up to 60 s on errors.
- The last good snapshot is kept server-side in memory and in the visitor's `localStorage`, so a failed refresh never blanks the strip.
- Keys stay on the server (`/api/market`). The only browser-side connection is Binance's public, keyless crypto stream.
- Colour: green up, red down, per asset.

## Environment variables
| Variable | Purpose |
|---|---|
| `TWELVEDATA_API_KEY` | Gold XAU/USD (free plan available; check display terms for your plan) |
| `INDIA_PROVIDER` | `off` (default), `http` (licensed proxy) or `yahoo` (interim, unlicensed) |
| `MARKET_FEED_URL`, `MARKET_FEED_TOKEN` | For `INDIA_PROVIDER=http` |

## Visitor-facing wording (round 6)
Visitors never see provider or connection errors, and there is no separate market-status line any more — each tile carries its own tag: LIVE · DELAYED · CLOSE <date> · STALE.

## Needed from the client
1. Choose the NSE/BSE data vendor and obtain a licence covering public website display (real-time vs 15-min delayed).
2. A Twelve Data (or other XAU/USD) API key and confirmation of its display terms.
3. The yearly NSE/BSE holiday list → `MARKET_HOLIDAYS` in `src/config/market.ts` (on a holiday a live feed still returns the last close, which the ticker keeps showing).
4. Crypto display: Binance's market-data terms permit public display with attribution rules — confirm with your legal contact if you want a formal sign-off; CoinGecko/CoinMarketCap are alternatives.
