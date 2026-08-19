# Single Product Shop

## Files
- `index.html`, `styles.css` — shop landing page (background, arched header, cart-icon link, footer nav). No JS on this page — the cart icon is a plain `<a href="cart.html">`.
- `cart.html`, `cart.js`, `config.js` — dedicated cart/order page (own URL, not a popup)
- `reviews.html`, `reviews.js` — reviews & comments page
- `about.html` — About Me page (placeholder copy — replace with the real bio/story)
- `assets/background.jpg` — supplied camping-scene background
- `assets/product.png` — supplied product photo (has real alpha transparency), used as both the cart icon and the cart-page product image
- `assets/qrcode-lib.js`, `assets/qrcode-utf8.js` — vendored client-side QR generator (no CDN, no backend needed)
- `server/` — Node/Express backend: order relay to Telegram + reviews storage

## Header / branding (from the supplied photos)
- Arched text "Mrs. V's Vittles" — no fill behind it, background photo shows through. Font size 50px, positioned high (top ~23vh) so it arches from the top of the lantern across the sky, spanning full width.
- Text color `#980a06` — sampled directly from the red logo pixels in `product.png` (RGB mean of the solid letter fill, not eyeballed).
- `background-position: 20% top` on `#bg-image` — the background photo (843×1264) is wider-relative-to-height than most phone screens, so `cover` crops its sides; 20% keeps the lantern in frame at the cost of cropping more off the right (tent/backpack).
- Cart icon: `--cart-icon-width: 42vw`, at `--cart-icon-top: 44vh` / `--cart-icon-left: 54%`.
- Footer nav (bottom of screen, pill buttons, bold uppercase): Reviews and About Me.
- Product name in `config.js` set to "That Ish" — the name printed on the bag.

## Cash App QR code
Generated entirely client-side — no backend involved. `assets/qrcode-lib.js` (vendored, MIT-licensed `qrcode-generator` by Kazuhiko Arase) builds a real Cash App payment link (`https://cash.app/$cashtag/AMOUNT` — Cash App supports pre-filling the amount in the URL) and renders it straight into the `<img>` as a data URL in `cart.js`. It regenerates on every quantity change, works with zero backend running, and needs no CDN. Verified by extracting the exact data URL the live page generates and decoding it with a QR reader — it reads back `https://cash.app/$YourCashtag/12.99` exactly.

The PayPal link (`cfg.paypalLink` from `config.js`) also needs no backend — it's a plain `<a href>`.

Both stay hidden until the customer checks the matching box (Cash App or PayPal) under "payment method" — checking one reveals its QR/link and unchecks the other.

## Cart: a real page, not a popup
Clicking the bag on the shop page is a plain HTML link (`<a href="cart.html">`) — no JavaScript involved in getting there, so it can't silently fail to open. `cart.html` has the same background photo as the shop page; the order form is the main content of the page (large white card, most of the screen), not a small modal box. A "← Back to shop" pill at the top returns to `index.html`.

Tested directly against the shipped code with a real JS engine (jsdom): loading `cart.html` throws no errors, price/product name populate correctly, the QR regenerates on quantity change, and payment-method selection toggles correctly.

## Order flow
- Total price shown above the form, and again ("Send $X to...") inside whichever payment panel is open, before the customer pays.
- Payment method: a checkbox next to Cash App and a checkbox next to PayPal — checking one unchecks the other (single method). Submit is blocked until one is checked.
- Customer fields: first name, last name, location (drop-off/pickup), optional one-sentence delivery note.
- On submit, the backend tries Telegram delivery up to 3 times. Success → toast "Order sent — verified". All 3 fail → order is queued to `server/pending-orders.json` and retried automatically every 5 minutes in the background; customer sees a toast saying it couldn't be confirmed yet and will keep retrying — no resubmission needed.
- The Telegram message includes which payment method the customer checked, full name, location, note, qty, unit price, and total.

## Reviews & comments page (`reviews.html`)
- Public list of reviews (name, star rating, comment, date) plus a form to add one.
- Star rating: clickable 1–5 star widget, optional — click a star to set it, click the same star again to clear it. Reviews without a rating still post; the average shown only counts reviews that included one.
- Backend stores reviews in `server/reviews.json` via `GET /api/reviews` and `POST /api/reviews`. Only name + comment are required server-side; rating is validated (1–5) only if provided.

## Defaults filled in (not specified in the plan)
- Price: `config.js` → `price` (12.99 placeholder)
- Location field: single text input, no format enforced
- Confirmation: inline "Order received" message, replaces the form
- Reviews storage: flat JSON file (`server/reviews.json`) — fine at this scale; swap for a real DB if volume grows

## To launch
1. Edit `config.js`: `price`, `cashtag`, `paypalLink` (`productName` is already set from the bag).
2. Fine-tune placement if needed: `--cart-icon-top` / `--cart-icon-width` and the arc `<path>` coordinates in `styles.css` / `index.html`.
3. Backend: `cd server && npm install`, copy `.env.example` to `.env`, fill in `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`, `npm start`.
4. Serve the whole folder from anywhere the backend's `/api/*` routes are reachable (same host, or update `orderEndpoint` / `reviewsEndpoint` / `qrEndpoint` in `config.js` to the full backend URL).

## Not built
- Live payment processing (plan specifies manual reconciliation only).
