# Feature checklist: original single file vs React project (Stage 1)

Legend: PORTED = real React component. LEGACY = same original code, running inside the React project (identical behaviour, not rewritten). TESTED = checked in headless Chrome 390px with mocked Firebase, original vs React, screenshots compared.

| Feature | Original | React project | Verified |
|---|---|---|---|
| Layout shell (top bar, side menu, bottom nav, 8 pages, 9 modals) | yes | PORTED as components (markup 1:1) | TESTED, pixel-equal |
| Light + dark theme (html.sx-dark), toggle in side menu | yes | CSS ported, toggle LEGACY | TESTED (dark home, scroll, product modal) |
| RTL, Cairo/Tajawal fonts, Font Awesome | yes | same head links | TESTED |
| Products from Firebase (onValue), cache, default products | yes | LEGACY | TESTED with mock data (12 products) |
| Product grid/list, cards, wishlist, compare | yes | LEGACY | grid TESTED; wishlist/compare NOT clicked |
| Product detail modal, zoom, gallery | yes | LEGACY | modal TESTED |
| Cart add/remove, badge, cart page | yes | LEGACY | add + badge + page TESTED |
| Checkout 3 steps, terms consent, shipping zones, deposit notice | yes | LEGACY | steps 1-3 TESTED; submitting an order NOT tested (writes to Firebase) |
| 8 payment methods, instructions, proof upload | yes | LEGACY | opened visually only; payment logos need pay-logos/ folder |
| Orders, tracking, barcode, invoice print | yes | LEGACY | NOT tested (need real orders) |
| Returns / refunds | yes | LEGACY | NOT tested |
| Reviews, ratings | yes | LEGACY | NOT tested |
| Filter sheet (التصفية) | yes | LEGACY | opened TESTED, equal |
| Search, voice search, barcode camera | yes | LEGACY | NOT tested (needs mic/camera) |
| Coupons, flash sale, promo slides | yes | LEGACY | NOT tested |
| Push notifications (FCM), service worker | yes | LEGACY, needs sw.js in public/ | NOT tested |
| SEO meta/OG/Twitter, JSON-LD, robots | yes | index.html + LEGACY JSON-LD | meta kept; shell pre-rendered |
| AdSense tag | yes | kept in index.html | blocked in tests |

Nothing was removed. Items marked NOT tested could not be exercised without real data/devices.
