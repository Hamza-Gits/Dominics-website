# The Bake Crave

A small e-commerce style website for **The Bake Crave**, a UK maker of 3D printed
cookie cutters and stamp sets, with a custom-design commission flow.

**Live site:** https://hamza-gits.github.io/Dominics-website/

## What this is

A fast, dependency-free **static website** (plain HTML, CSS and vanilla
JavaScript). It runs anywhere that can serve files, and is deployed here with
GitHub Pages. There is no build step and no framework to install.

### Pages
- **Home** – hero, featured products, "how it's made", reviews, custom CTA
- **Shop** – full product grid with quantity steppers and add-to-basket
- **Custom designs** – commission info and a contact form
- **Our story** – about the maker
- **Basket / Checkout** – cart, order summary, email capture
- **Confirmation** and **My orders** – receipts, stored per device

## Important: the checkout is a demo

The PayPal button and the custom-design form are **front-end demos only**:

- **No real payment is taken** and no card or PayPal details are collected. The
  checkout just records a mock order in the browser's `localStorage`.
- The custom-design form **does not send anywhere**; it only shows a success
  message.

To take real orders you need a small backend (or a hosted service): the PayPal
JS SDK for real payments, and a form service (or email endpoint) for enquiries.
These are called out in [`SECURITY.md`](SECURITY.md) and the original design
notes.

## Project structure

```
index.html            The whole site (all views live here, toggled by JS)
styles.css            All styling (no inline styles, so a strict CSP works)
app.js                All behaviour (cart, checkout, orders, forms)
assets/               Product and brand photos
.nojekyll             Serve files as-is on GitHub Pages
design-reference/     Original design handoff (reference only, not served)
SECURITY.md           Security audit and hardening notes
```

## Running locally

Any static file server works, for example:

```bash
python -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly with `file://` mostly works too, but a local
server matches how it behaves when hosted.

## Editing content

- **Products, prices, names:** edit the `PRODUCTS` array near the top of
  `app.js`.
- **Copy and layout:** edit `index.html`.
- **Colours, fonts, spacing:** edit the CSS variables in `:root` at the top of
  `styles.css`.
- **Product photos:** drop images into `assets/` and set the product's `img`
  path in `app.js`. Products without an `img` show a tasteful "photo coming
  soon" placeholder.
