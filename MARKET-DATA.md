# Live market data — options and what is needed

**Status: the ticker shows clearly-labelled DEMO values.** Nothing on the site pretends to be live. The code is ready for a real feed; the missing piece is a licensed data source.

## Why this is not a free/quick job
NSE and BSE index data is licensed content. Showing real-time Nifty/Sensex values on a public website generally needs either a licence from the exchange / index owner, or a feed from an **authorised data vendor** whose agreement allows website display. Scraping NSE/BSE/Google/Yahoo pages is not allowed and is not used here.

What the research found (confirm every figure with the vendor — prices change and several are quote-only):

| Option | What it gives | Cost / terms (as found) | Fit |
|---|---|---|---|
| **NSE Data & Analytics (direct)** | Official real-time index feed, authorised-vendor list | NSE publishes tariffs (April 2026 file). A Nifty 50 real-time index feed was listed around ₹2.5 lakh/yr; another NSE file lists an index feed at ₹4.6 lakh. Separate agreement for display/redistribution. | Official but costly. Contact marketdata@nse.co.in / indices@nse.co.in for *display-use* terms. |
| **Authorised vendors — TrueData, Global Datafeeds (GDFL)** | Real-time or 15-min delayed REST/WebSocket APIs for NSE/BSE indices | Quote-based; exchange fees billed separately; sandbox/evaluation accounts offered | Most realistic route. Ask explicitly for a licence covering **public website display**. |
| **Global aggregators — Twelve Data, EODHD, etc.** | Delayed Indian index data | Plans published, Indian-exchange access and display rights are by quote | Possible for *delayed* data. Check redistribution terms. |
| **Broker APIs (Kite Connect, Upstox, Angel, Dhan…)** | Live quotes for the account holder | Meant for personal/own-app use with a client account | **Not suitable** for republishing on a public site. |
| **Free "unofficial" endpoints / scraping** | — | Breaks terms, unreliable, legal risk | **Do not use.** |

**Recommendation:** ask TrueData and GDFL for a quote for *Nifty 50, Bank Nifty, Sensex, Finnifty, 15-minute-delayed, public website display* — delayed data is usually far cheaper and is fine for a community website if it is labelled "Delayed 15 min".

## How it plugs in (already built)
1. Vendor gives you a REST endpoint + key.
2. Put a tiny proxy in front of it (a serverless function) that returns exactly:
   ```json
   { "asOf": "2026-12-18T10:01:00Z",
     "quotes": [ { "id": "nifty50", "price": 0, "change": 0, "changePct": 0 } ] }
   ```
   ids: `nifty50`, `banknifty`, `sensex`, `finnifty` (see `src/config/market.ts`).
3. Set `MARKET_PROVIDER=http`, `MARKET_FEED_URL=…`, `MARKET_FEED_TOKEN=…`.

The site then shows real values (green up / red down, % change, "As of <IST time>"), refreshes every 60 s while the market is open and every 5 min otherwise, and shows **"Data temporarily unavailable"** with "—" values if the feed fails — never stale numbers presented as live. Market open / pre-open / closed is computed from IST hours; **add the official NSE/BSE holiday list to `MARKET_HOLIDAYS`** in `src/config/market.ts` (deliberately left empty — holidays are not guessed).

## Needed from the client
- Choice of vendor and signed data licence covering public display.
- Delayed vs real-time decision (and the label to show).
- The yearly NSE/BSE holiday list.
