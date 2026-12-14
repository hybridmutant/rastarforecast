# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A static, client-side solar space-weather dashboard for astrophotographers. Three source files (`index.html`, `app.js`, `style.css`) plus `favicon.svg` and `favicon.ico` (the same sun, for browsers that ask for `/favicon.ico`), and `404.html`, which CloudFront serves for every missing path (so its links are root-relative). There is no build step, no package manager, no dependencies, no tests, no linter, and no server-side code: the browser fetches all data directly from public NOAA SWPC and NASA SDO endpoints (no API keys).

**It stays a static site.** Production is S3 behind CloudFront, so features must work as plain files fetched by the browser: no backend, no server-side rendering, no proxy for the data feeds. Assets are referenced by fixed names (`app.js`, `style.css`), so CloudFront can serve stale copies after a deploy unless the cache is invalidated.

## Running

```bash
python3 -m http.server 8000 --bind 0.0.0.0   # then open http://localhost:8000
```

Verifying a change means loading the page in a browser and checking the affected card plus the console; the live feeds are the only data source.

## Architecture (app.js)

Plain browser JS, one global script, no modules. `index.html` holds the static card markup with element ids; `app.js` fills them in.

- **Data fetching**: `fetchJSON(path)` prefixes `SWPC` (`https://services.swpc.noaa.gov`). Images (SUVI, SDO/HMI, aurora oval) are loaded by setting `img.src` with a `?_=${Date.now()}` cache-buster.
- **Refresh cycle**: `refresh()` fetches the five main JSON feeds (X-ray, protons, solar regions, NOAA scales, Kp) with `Promise.allSettled`, then renders each card through `renderCard(card, result, render)`.
- **Per-card failure isolation**: `renderCard` catches both fetch and render errors for one card only. `showUnavailable(card)` shows an error only if that card has never loaded (tracked in the `loaded` set); otherwise the last good values stay on screen. A new card needs a case in `showUnavailable`. Failures also call `reportFailure(card, reason)`, which loads `/beacon.gif?card=…&reason=fetch|render` as an image: the file doesn't exist, but the request lands in the CloudFront access logs, which is the only place visitors' feed failures are recorded. It must stay an image request, since the CSP limits `fetch` to NOAA.
- **Derived card**: the imaging-conditions rating (`calcRating`) depends on both the X-ray and regions results and is rendered only when both succeeded.
- **Polling**: `every(ms, fn)` runs a function now and on an interval, but skips ticks while the tab is hidden and catches up overdue pollers on `visibilitychange`. Current cadences: main feeds 5 min, SUVI image 1 min, aurora 10 min, forecast discussion 1 h. Register new periodic work through `every`, not raw `setInterval`.
- **Charts**: X-ray, proton and Kp charts are hand-built SVG (`drawXrayChart`, `drawProtonChart`, `drawKpChart`) using `createElementNS`; flux charts use a log scale with flare-class / S-scale threshold bands.
- **AR lightbox**: active-region locations like `N12W34` are parsed (`parseLocation`) and projected onto the 1024×1024 SDO/HMI image with `heliographicToPixel`, using the fixed disk geometry constants `HMI_CX/HMI_CY/HMI_R`.

## Conventions

- Feed data must never go through `innerHTML`; build DOM with the `el(tag, className, text, title)` helper or `textContent`.
- Don't hard-code GOES satellite numbers. NOAA reassigns "primary" between satellites (SUVI and the X-ray/proton feeds can come from different ones), so use the `primary` URL paths and show the satellite from each reading's `satellite` field.
- The regions feed returns weeks of history; only entries with the latest `observed_date` are used.
- The README's feature list is user-facing; update it when adding or changing a card.
