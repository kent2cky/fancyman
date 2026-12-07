# Fancyman Collections – wholesale storefront

The website for Fancyman Collections, a wholesale menswear shop in Main Market, Onitsha. Retailers browse products by category,
open a product page (colours, specs, bulk price, a Facebook video), build an order list, and send it on WhatsApp. Payment is by
**bank transfer only**, with the receipt sent on WhatsApp.

The product list lives in a **Google Sheet** that the shop edits. There is no server, database or build step: the site is plain
HTML, CSS and JavaScript that reads the published sheet in the visitor's browser.

## What is in this repository

| Path | What it is |
|---|---|
| `index.html`, `css/styles.css` | The page and its look (yellow slatted wall, black and gold) |
| `js/app.js` | Shop, category and product pages, order list, WhatsApp messages, tap-to-play video |
| `js/data.js`, `js/csv.js` | Reads the sheet, checks every value (links, colours, prices), builds the catalogue |
| `js/config.js` | **The only file to edit when connecting the sheet** |
| `data/*.csv` | Sample products, colours and settings, used until the sheet is connected |
| `sheet/fancyman-products-template.xlsx` | The Google Sheet template, with the current products filled in |
| `img/logo.svg` | Stand-in logo: replace with the real one, keeping the file name |
| `tests/` | Tests for the sheet reading (`npm test`) |
| `_headers` | Security headers for Cloudflare Pages or Netlify (GitHub Pages uses the `<meta>` policy in `index.html`) |
| `.github/workflows/pages.yml` | Tests, then publishes to GitHub Pages on every push to `main` |

## Run it on your computer

```bash
python3 -m http.server 8080     # or: npm start
```

Then open http://localhost:8080. (Opening `index.html` straight from the folder does not work; browsers block the scripts.)

## Connect the Google Sheet

1. In Google Drive: **New → File upload**, choose `sheet/fancyman-products-template.xlsx`. Open it, then **File → Save as Google Sheets**.
   Use the new Google Sheet from now on, and share it (Editor) only with the people who update the shop.
2. **File → Share → Publish to web.** In the first box choose **Products**, in the second **Comma-separated values (.csv)**, click
   **Publish** and copy the link. Do the same for **Variants** and **Settings**. Leave "Automatically republish when changes are made" ticked.
3. Paste the three links into `js/config.js` under `sheet`, commit and push.
4. Open the site and check the products match the sheet. Changes to the sheet appear on the site within about 5 minutes
   (Google refreshes its published copy on its own schedule).

If the sheet cannot be reached, the site shows the last copy saved in that visitor's browser, and failing that the sample files in `data/`.

The **How to use** tab in the sheet explains each column for the shop's staff: adding products and colours, prices, Sold out and Hidden,
photos (Google Drive share links work) and video links.

## Put it online (free)

**GitHub Pages (set up):** `.github/workflows/pages.yml` runs the tests and publishes the site on every push to `main`.
It needs one setting, once: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The site is then at
https://kent2cky.github.io/fancyman/ (add a custom domain under Settings → Pages). GitHub Pages cannot send custom headers,
so the security policy is a `<meta>` tag in `index.html`.

**Cloudflare Pages or Netlify** also work (and can deploy from a private repository): connect the repository, leave the build
command empty and set the output folder to `/`. They also apply `_headers`.

## Product videos

A product's `video_url` is the link of a **public** Facebook reel or video. The site never loads Facebook until the visitor taps
"Tap to play", and Facebook's player does not autoplay, so the page stays fast and nothing plays by itself. Only Facebook links are
accepted; embed code pasted into the sheet is ignored. If a reel is made private or deleted, the visitor sees Facebook's
"not available" message and a link, and the photos are still there. Mention Facebook's player in the site's privacy notice.

## Safety

- Everything from the sheet is escaped before it is put on the page, so text in the sheet cannot add code to the site.
- Photo links must be `https://`; colours must be `#rrggbb`; video links must be Facebook links.
- A content security policy (in `index.html`, and in `_headers` for hosts that read it) that only allows the site's own scripts, Google Fonts, images over https and
  Facebook's video player.
- Bank details are shown only from the sheet's Settings tab. Check them carefully whenever they change.

## Tests

```bash
npm test
```

## Later: moving from the sheet to Smartcore Books

The sheet's columns match the public catalogue planned for Smartcore Books (`docs/STOREFRONT.md` in that repository). When that is
ready, only `loadCatalogue()` in `js/data.js` needs to read the new catalogue link instead of the three CSV links; the pages stay the same.
