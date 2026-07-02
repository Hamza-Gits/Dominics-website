# Security audit - The Bake Crave

Date: 2 July 2026
Scope: the static site in this repository (`index.html`, `styles.css`, `app.js`,
`assets/`) as deployed on GitHub Pages.

## Summary

This is a **static, client-only website**. There is no server-side code, no
database, no authentication, and no secrets in the repository. That removes
whole classes of vulnerability by design (SQL injection, server-side RCE,
auth bypass, SSRF, insecure direct object references, etc. - none apply because
there is no server).

The realistic attack surface for a site like this is **client-side**: DOM-based
cross-site scripting (XSS), untrusted data in `localStorage`, third-party
resource risk, and clickjacking. Each is addressed below. **No exploitable
vulnerability was found in the shipped code.** The main things to be aware of
are operational, not code bugs: the checkout is a demo, and a couple of HTTP
headers cannot be set on GitHub Pages (noted under "Residual items").

## What was checked and hardened

### 1. Cross-site scripting (XSS) - mitigated
The one place user input is echoed back to the page is the receipt email
(shown on the confirmation and "My orders" screens). Product names and order
data can also come out of `localStorage`.

- **All dynamic values are written with `textContent` / `createElement`, never
  `innerHTML`.** There is no string-built HTML anywhere in `app.js`. This means
  a value such as `<script>...</script>@x.com` is rendered as literal text and
  cannot execute.
- This was verified by driving the live page with a script-injection payload in
  the email field and confirming that (a) it appears as inert text and (b) no
  `<script>` or `<img onerror>` element is created on the confirmation or orders
  pages.

### 2. Content-Security-Policy - added
A restrictive CSP is set via `<meta http-equiv>` in `index.html`:

```
default-src 'self'; base-uri 'none'; object-src 'none';
img-src 'self' data:; style-src 'self' https://fonts.googleapis.com;
font-src https://fonts.gstatic.com; script-src 'self';
connect-src 'none'; form-action 'none'
```

- `script-src 'self'` with **no `'unsafe-inline'`**: the site uses no inline
  scripts and no inline event handlers, so even if an attacker could inject
  markup, inline script would not run.
- `style-src` has **no `'unsafe-inline'`** either: all styling is in
  `styles.css`, with zero inline `style="..."` attributes, so the policy holds.
- `connect-src 'none'` and `form-action 'none'`: the page makes no network
  requests and no form can post data off-page, so data cannot be exfiltrated to
  a third party from within the page.
- `object-src 'none'` / `base-uri 'none'`: blocks plugin and `<base>`-tag
  hijacking tricks.

### 3. Untrusted `localStorage` - validated on read
Order history is persisted in `localStorage` (key `bakecrave-orders-v1`). On
load the value is parsed inside `try/catch`, checked to be an array, and each
record is shape-validated (id/email are strings, items is an array, total is a
finite number). Malformed or tampered entries are dropped rather than trusted.
Because rendering uses `textContent`, even a crafted entry cannot inject markup.

### 4. Third-party resources - minimised and pinned
- The only external dependency is **Google Fonts** (stylesheet from
  `fonts.googleapis.com`, font files from `fonts.gstatic.com`), which the CSP
  explicitly allows and nothing else.
- `rel="preconnect"` uses `crossorigin` correctly for the font origin.
- There are **no third-party analytics, trackers, ad scripts, or CDN JS**, so
  there is no supply-chain script that could be compromised to run on the site.
- `referrer` is set to `no-referrer`.

### 5. Links and navigation
- Navigation is in-page (view switching) via `data-nav` attributes and a single
  delegated click handler; there are no untrusted outbound links.
- The URL hash is read on load but validated against an allow-list of known
  page names before use, so a crafted `#...` cannot drive the app into an
  unexpected state.

### 6. Secrets and configuration
- The repository contains **no API keys, tokens, passwords, or private
  endpoints**. There is nothing sensitive to leak. (PayPal, when added later,
  uses a public client id on the front end and must keep any secret on a
  backend - see below.)

### 7. Trademark / content hygiene
- Visible product names are generic ("Happy Mouse", "Little Rex", etc.), and
  the image files were renamed to neutral names before publishing (no
  third-party brand names in the public repo). This avoids trademark exposure
  on a commercial site.

## Residual items (by design, not code defects)

1. **The checkout is a demo.** No real payment is processed and no payment
   details are collected - it records a mock order locally. This is clearly
   labelled on the checkout and confirmation screens. **Before taking real
   money**, integrate the PayPal JS SDK (order create + capture) with any
   secret held server-side, never in `app.js`.

2. **The custom-design form does not send.** It only shows a success message.
   Wire it to a form backend / email service before launch. Whatever backend is
   added should validate and rate-limit input server-side.

3. **Some protections can only be HTTP headers, which GitHub Pages does not let
   you set:**
   - `X-Frame-Options` / CSP `frame-ancestors` (clickjacking). The meta-tag CSP
     cannot enforce `frame-ancestors`. Risk is low for a brochure/demo site with
     no logged-in actions, but if you later add real accounts or payments, host
     behind something that can send these headers (Cloudflare Pages, Netlify,
     a CDN, or a reverse proxy) and add `X-Frame-Options: DENY` and
     `Strict-Transport-Security`.
   - HTTPS is provided and enforced by GitHub Pages, which is good.

4. **`localStorage` is per-device and unauthenticated.** "My orders" reflects
   only the current browser and is not a source of truth. Real order history
   belongs in a backend tied to an account or an emailed lookup token.

## How to re-check

- Serve the folder (`python -m http.server`) and open the browser dev-tools
  Console: there should be **no CSP violation warnings** and no errors.
- Try entering `"><img src=x onerror=alert(1)>@x.com` (or any markup) in the
  receipt email or the custom form and confirm nothing executes and it shows as
  text.
- View source: confirm there are no inline `<script>`/`style` blocks, no
  `on*=` handlers, and no secrets.
