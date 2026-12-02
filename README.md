# Souq Professional (React + Vite) , developer README

Arabic RTL storefront. This is **Stage 1** of the move from one 925 KB HTML file to React.

## What Stage 1 is (be honest about it)
- Real Vite + React 18 project. Build, dev server, pre-rendering, code-splitting work.
- The page is split into React components (`src/components`, `src/components/pages`).
  Their markup is the original markup, kept 1:1 in `src/templates/*.html`.
- CSS is split into 4 files in `src/styles` (same order as the original, so the look is identical, light and dark).
- Store behaviour is **not rewritten yet**. It runs as before:
  - `src/legacy/core/*.js` (16 files by area, joined into one module at build time by vite.config.js; `store-core.js` is only the entry stub): Firebase, products, cart, checkout, orders, tracking, returns, reviews, coupons. Only the 3 Firebase import lines changed (CDN URL -> npm `firebase@10.7.1`). Config and logic are untouched.
  - `public/legacy/*.js` (27 scripts, numbered in original order): later upgrade layers (dark mode, filters, payment UI, PDP, search, ...). Loaded by `src/hooks/useLegacyRuntime.js`.
- These scripts find elements by id and write HTML into them. So React renders the shell once and **never re-renders it** (no state in components yet). Do not add React state to the shell components without porting the matching legacy script first.

## Run
```
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/ (+ pre-rendered index.html)
npm run preview
```
Test build with a fake in-memory Firebase (no network data): `MOCK_FIREBASE=1 npx vite build --outDir dist-mock` then `OUT=dist-mock/index.html node scripts/prerender.mjs`.

## Data flow
Firebase Realtime Database (`products`, `settings/*`, `coupons`, `orders`, `returnRequests`, `reviews/*`, ...) -> `store-core.js` `onValue(...)` -> in-memory arrays (`allProducts`, cart in localStorage) -> render functions that fill the template markup. Firebase config is at the top of `store-core.js` (public web config; real protection must be in Firebase Rules).

## Performance and SEO
- `store-core.js` (with Firebase) is a separate lazy chunk, loaded after the shell is painted.
- `scripts/prerender.mjs` renders the React shell into `dist/index.html` (hero, menus, about/contact blocks, all meta tags / OG / Twitter). The client then hydrates it.
- Meta tags, canonical logic and JSON-LD: kept in `index.html` and added by the legacy scripts (`updateStoreProductsStructuredData`, breadcrumb).
- Limit: products come from Firebase **at runtime**, so crawlers that do not run JS see the shell but not the product cards. Google does run JS, so products are indexed after rendering. To get products into the static HTML, add a build step that reads `products` from the Realtime Database REST URL (`<databaseURL>/products.json`, needs public read) and injects the cards in `prerender.mjs`. Not done (it needs a decision on rules and rebuild frequency).
- Images are already `loading="lazy"` in the original code.

## Files you must copy into `public/` (they were not in the single HTML file)
`manifest.json`, `sw.js`, `favicon-32.png`, `icon-192.png`, `apple-touch-icon.png`, `pay-logos/` (vodafone, etisalat, orange, we, instapay, bank, visa). Also `robots.txt`, `sitemap.xml`. Without them: 404 in the console and missing payment logos (same as the original file opened alone).

## Porting plan (Stage 2+)
Port one legacy layer at a time to hooks/components, deleting its script from `classicScripts.json`: 1) dialogs + notifications, 2) theme (dark mode), 3) `useProducts` (Firebase onValue) + product grid/cards, 4) cart (`useCart`, localStorage), 5) filters sheet, 6) product modal, 7) checkout steps + payment methods + shipping zones, 8) orders/tracking/returns, 9) reviews. Compare screenshots (see `docs/`) after each step.

## AdSense (removed until the site is approved)
The Google AdSense script was removed from `index.html` (it showed no ads: status "unfilled", no ads.txt). Publisher ID: `ca-pub-4449572474961813`.
To re-add after approval, put this in `<head>` of `index.html` (and add `public/ads.txt` with `google.com, pub-4449572474961813, DIRECT, f08c47fec0942fa0`):
`<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4449572474961813" crossorigin="anonymous"></script>`
