// Fancyman Collections storefront: shop, product pages and the WhatsApp order list.
// Pages are chosen by the address: "./" is the shop, "?p=<product id>" a product, "?c=<category>" a category.
// Every value from the sheet is escaped before it goes into the page.

import { CONFIG } from './config.js';
import { loadCatalogue, facebookPlayerUrl } from './data.js';

const CART_KEY = 'fancyman.cart.v1';
const app = document.getElementById('app');
const searchInput = document.getElementById('search');

const state = {
  products: [],
  categories: [],
  settings: {},
  source: 'sample',
  cart: {},        // product id -> bundles
  query: '',
  colour: 0,       // index of the colour shown on a product page
  media: 'photo',  // 'photo' or 'video' on a product page
  videoLoaded: false,
};

// ---------- helpers ----------

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => CONFIG.currencySymbol + Number(n).toLocaleString('en-NG');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function waLink(text) {
  const base = `https://wa.me/${state.settings.whatsapp_number}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

const GARMENT = 'M34 14 L22 20 L8 34 L18 46 L26 40 L26 88 L74 88 L74 40 L82 46 L92 34 L78 20 L66 14 C62 22 38 22 34 14 Z';

function garment(colour, size, label) {
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" ${a11y}><path d="${GARMENT}" fill="${esc(colour)}" stroke="#141210" stroke-width="2"></path></svg>`;
}

/** A photo if there is one, else the garment drawing in the product's colour. */
function picture(photo, colour, size, alt) {
  return photo
    ? `<img src="${esc(photo)}" alt="${esc(alt)}" loading="lazy" decoding="async">`
    : garment(colour, size, alt);
}

const playIcon = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="#F4C21B"></circle><path d="M11 8 L20 14 L11 20 Z" fill="#141210"></path></svg>`;

function unitPrice(p, qty) {
  return p.bulkPrice && p.bulkMin && qty >= p.bulkMin ? p.bulkPrice : p.price;
}

function priceText(p) {
  return p.price ? `${money(p.price)} / bundle` : 'Price on request';
}

function bulkText(p) {
  if (!p.bulkPrice) return 'Bulk price on request';
  return p.bulkMin ? `Bulk: ${money(p.bulkPrice)} from ${plural(p.bulkMin, 'bundle', 'bundles')}` : `Bulk: ${money(p.bulkPrice)} per bundle`;
}

function packText(p) {
  return p.pieces ? `${p.pieces} pcs per bundle` : 'Sold by the bundle';
}

// ---------- cart ----------

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || '{}');
    const known = new Set(state.products.map((p) => p.id));
    for (const [id, qty] of Object.entries(saved)) {
      if (known.has(id) && Number.isInteger(qty) && qty > 0 && qty <= 999) state.cart[id] = qty;
    }
  } catch { /* ignore a damaged saved cart */ }
}

function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch { /* private mode */ }
}

function changeQty(id, delta) {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  const next = Math.max(0, Math.min(999, (state.cart[id] || 0) + delta));
  if (delta > 0 && p.soldOut) return;
  if (next === 0) delete state.cart[id]; else state.cart[id] = next;
  saveCart();
  render({ keepScroll: true });
}

function cartLines() {
  return state.products
    .filter((p) => state.cart[p.id] > 0)
    .map((p) => {
      const qty = state.cart[p.id];
      const unit = unitPrice(p, qty);
      return { p, qty, unit, sub: unit ? unit * qty : 0, bulk: unit && unit === p.bulkPrice && unit !== p.price };
    });
}

function orderMessage(lines) {
  const name = state.settings.business_name;
  const items = lines.map((l) => `- ${l.qty} x ${l.p.name}${l.sub ? ` (${money(l.sub)})` : ' (price to confirm)'}`).join('\n');
  const total = lines.reduce((t, l) => t + l.sub, 0);
  return `Hello ${name}, I would like to order:\n${items}\nEstimated total: ${money(total)}\nPlease confirm stock and the final total. Thank you.`;
}

// ---------- page pieces ----------

function heroHtml() {
  const featured = state.products.find((p) => p.featured) || state.products[0];
  const card = featured ? `
    <div class="feature-card">
      <p class="eyebrow">THIS SEASON'S BEST SELLER</p>
      <p class="feature-name">${esc(featured.name)}</p>
      <p class="muted" style="margin:0">${esc(featured.cardNote || featured.category)} · ${esc(packText(featured))}</p>
      <div class="feature-prices">
        <p>Per bundle<strong>${featured.price ? money(featured.price) : 'Ask us'}</strong></p>
        ${featured.bulkPrice ? `<p>Bulk<strong>${money(featured.bulkPrice)}</strong></p>` : ''}
      </div>
      <a class="btn btn-yellow btn-block" href="?p=${esc(featured.id)}" data-action="open" data-id="${esc(featured.id)}">View product</a>
    </div>` : '';

  return `
  <section class="slats hero">
    <div class="wrap hero-row">
      <div class="hero-text">
        <p class="pill">FOR BOUTIQUES &amp; RETAILERS</p>
        <h1>Wholesale menswear, by the bundle</h1>
        <p class="hero-lead">Stock your shop with tees, polos, shirts, trousers and more. Every bundle is 10 pieces, and you can order from just 1 bundle. Build your order here, send it on WhatsApp, and pay by bank transfer.</p>
        <div class="hero-actions">
          <a class="btn btn-dark" href="#shop">Shop the catalogue</a>
          <a class="btn btn-outline" href="${esc(waLink())}" target="_blank" rel="noopener">Chat with us</a>
        </div>
      </div>
      ${card}
    </div>
  </section>`;
}

function cardHtml(p) {
  const qty = state.cart[p.id] || 0;
  const action = qty > 0
    ? `<div class="stepper">
         <button class="qty" data-action="dec" data-id="${esc(p.id)}" aria-label="Remove one bundle of ${esc(p.name)}">−</button>
         <span><strong>${plural(qty, 'bundle', 'bundles')}</strong></span>
         <button class="qty" data-action="inc" data-id="${esc(p.id)}" aria-label="Add one bundle of ${esc(p.name)}" ${p.soldOut ? 'disabled' : ''}>+</button>
       </div>`
    : `<button class="btn btn-dark btn-block" data-action="inc" data-id="${esc(p.id)}" ${p.soldOut ? 'disabled' : ''}>${p.soldOut ? 'Sold out' : 'Add bundle'}</button>`;

  return `
  <article class="card">
    <a class="card-link" href="?p=${esc(p.id)}" data-action="open" data-id="${esc(p.id)}">
      <div class="thumb slats">
        ${picture(p.photo || p.variants[0]?.photo, p.colour, 140, p.name)}
        <span class="tag">${esc(p.category)}</span>
        ${p.video ? `<span class="tag tag-right"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1 L11 6 L2 11 Z" fill="#141210"></path></svg>Video</span>` : ''}
        ${p.soldOut ? '<span class="tag tag-soldout">Sold out</span>' : ''}
      </div>
      <div class="card-body">
        <h3>${esc(p.name)}</h3>
        ${p.cardNote ? `<p class="card-note">${esc(p.cardNote)}</p>` : ''}
        <p class="card-price">${esc(priceText(p))}</p>
        <p class="card-small">${esc(packText(p))} · ${esc(bulkText(p))}</p>
      </div>
    </a>
    <div class="card-actions">${action}</div>
  </article>`;
}

function shopHtml(category) {
  const q = state.query.trim().toLowerCase();
  const list = state.products.filter((p) => (!category || p.category === category)
    && (!q || `${p.name} ${p.category} ${p.cardNote}`.toLowerCase().includes(q)));

  const chips = ['All', ...state.categories].map((c) => {
    const pressed = (c === 'All' && !category) || c === category;
    return `<button class="chip" data-action="category" data-category="${esc(c)}" aria-pressed="${pressed}">${esc(c)}</button>`;
  }).join('');

  const grid = list.length
    ? `<div class="grid">${list.map(cardHtml).join('')}</div>`
    : `<div class="empty"><p style="margin:0 0 12px">No products match ${q ? `“${esc(state.query)}”` : 'this category'} yet.</p>
       <a class="btn btn-dark" href="${esc(waLink(`Hello ${state.settings.business_name}, do you have ${state.query || category || 'this'} in stock?`))}" target="_blank" rel="noopener">Ask us on WhatsApp</a></div>`;

  return `
    <h2 class="display" style="margin-bottom:6px">${category ? esc(category) : 'Shop by category'}</h2>
    <p class="muted" style="margin:0">All prices are per bundle. Minimum order 1 bundle. Tap a product for details.</p>
    <div class="chips" role="group" aria-label="Categories">${chips}</div>
    ${grid}`;
}

function productHtml(p) {
  const i = Math.min(state.colour, Math.max(0, p.variants.length - 1));
  const v = p.variants[i];
  const colourName = v?.label;
  const mainPhoto = v?.photo || p.photo;
  const showVideo = state.media === 'video' && p.video;
  const qty = state.cart[p.id] || 0;

  const stage = showVideo
    ? `<div class="stage stage-video">
         ${state.videoLoaded
           ? `<div class="video-frame"><iframe src="${esc(facebookPlayerUrl(p.video, 228))}" title="${esc(p.name)} video" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
           : `<button class="video-frame" data-action="load-video" aria-label="Load the video of ${esc(p.name)}">${playIcon(84)}<strong>Product video</strong><small>Facebook · tap to load</small></button>`}
         <div class="video-text">
           <p class="eyebrow">WATCH IT ON A RACK</p>
           <p>See the colours and prints up close. Nothing plays until you tap, and the sound starts off.</p>
           ${state.videoLoaded ? '' : '<button class="btn btn-yellow btn-block" data-action="load-video">Tap to play</button>'}
           <p class="small-note">Plays from Facebook. Can't see it? <a class="yellow" href="${esc(p.video)}" target="_blank" rel="noopener">Watch on Facebook</a>.</p>
         </div>
       </div>`
    : `<div class="stage slats">
         ${picture(mainPhoto, v?.colour || p.colour, 300, colourName ? `${p.name} in ${colourName}` : p.name)}
       </div>`;

  const thumbs = p.variants.map((x, k) => `
    <button class="thumb-btn" data-action="colour" data-index="${k}" aria-pressed="${k === i && !showVideo}" aria-label="Show ${esc(x.label)}">
      ${picture(x.photo, x.colour, 52, '')}
    </button>`).join('')
    + (p.video ? `<button class="thumb-btn thumb-video" data-action="video" aria-pressed="${!!showVideo}" aria-label="Show product video">${playIcon(28)}Video</button>` : '');

  const swatches = p.variants.map((x, k) => `
    <button class="swatch${x.inStock ? '' : ' out'}" style="background:${esc(x.colour)}" data-action="colour" data-index="${k}"
      aria-pressed="${k === i}" aria-label="${esc(x.label)}${x.inStock ? '' : ' (out of stock)'}" title="${esc(x.label)}${x.inStock ? '' : ' – out of stock'}"></button>`).join('');

  const specs = [
    ['Pieces per bundle', p.pieces ? `${p.pieces} pieces` : 'Ask us'],
    ['Minimum order', '1 bundle'],
    ['Sizes', p.sizes || 'Ask us'],
    ['Fabric', p.fabric || 'Ask us'],
    ['Colours', p.variants.length > 1 ? 'Mixed in each bundle' : (colourName || 'Ask us')],
  ].map(([k, val]) => `<div class="spec"><span>${esc(k)}</span><span>${esc(val)}</span></div>`).join('');

  const buy = qty > 0
    ? `<div class="stepper stepper-dark">
         <button class="qty" data-action="dec" data-id="${esc(p.id)}" aria-label="Remove one bundle">−</button>
         <span><strong>${plural(qty, 'bundle', 'bundles')} in your order</strong></span>
         <button class="qty" data-action="inc" data-id="${esc(p.id)}" aria-label="Add one bundle" ${p.soldOut ? 'disabled' : ''}>+</button>
       </div>`
    : `<button class="btn btn-dark btn-block" style="min-height:54px;font-size:16px" data-action="inc" data-id="${esc(p.id)}" ${p.soldOut ? 'disabled' : ''}>${p.soldOut ? 'Sold out' : 'Add bundle to order list'}</button>`;

  const ask = `Hello ${state.settings.business_name}, I would like to know more about: ${p.name}${colourName ? ` (${colourName})` : ''}.`;

  const related = state.products.filter((x) => x.id !== p.id)
    .sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category))
    .slice(0, 4)
    .map((r) => `<a href="?p=${esc(r.id)}" data-action="open" data-id="${esc(r.id)}">
        <div class="thumb slats">${picture(r.photo || r.variants[0]?.photo, r.colour, 96, '')}</div>
        <p>${esc(r.name)}</p><p>${esc(priceText(r))}</p></a>`).join('');

  return `
    <nav class="crumbs" aria-label="Breadcrumb">
      <a href="./" data-action="home">← Back to shop</a><span>/</span>
      <a href="?c=${esc(encodeURIComponent(p.category))}" data-action="category" data-category="${esc(p.category)}">${esc(p.category)}</a><span>/</span>
      <span aria-current="page">${esc(p.name)}</span>
    </nav>
    <div class="product">
      <div class="gallery">
        ${stage}
        ${thumbs ? `<div class="thumbs">${thumbs}</div>` : ''}
      </div>
      <div class="info">
        <p class="pill" style="font-size:12px;padding:6px 12px;margin:0">${esc(p.category)}</p>
        <h1>${esc(p.name)}</h1>
        <p class="desc">${esc(p.description || 'Ask us on WhatsApp for full details, colours and sizes.')}</p>
        <div class="price-boxes">
          <div class="price-box"><p>Price per bundle</p><strong>${p.price ? money(p.price) : 'On request'}</strong></div>
          <div class="price-box slats"><p>Bulk price</p><strong>${p.bulkPrice ? money(p.bulkPrice) : 'Ask us'}</strong>
            <p style="font-size:12px;font-weight:500;margin-top:2px">${p.bulkMin ? `From ${plural(p.bulkMin, 'bundle', 'bundles')}` : 'Ask us for the minimum'}</p></div>
        </div>
        ${p.soldOut ? '<p class="notice"><strong>Sold out for now.</strong> Message us to hear when it is back.</p>' : ''}
        ${p.variants.length ? `<p style="margin:0 0 10px;font-weight:700;font-size:15px">Colour: <span style="font-weight:500">${esc(colourName)}${v && !v.inStock ? ' (out of stock)' : ''}</span></p>
        <div class="swatches" role="group" aria-label="Colours">${swatches}</div>` : ''}
        <div class="specs">${specs}</div>
        ${buy}
        <a class="btn btn-outline btn-block" style="margin-top:12px" href="${esc(waLink(ask))}" target="_blank" rel="noopener">Ask about this product on WhatsApp</a>
        <div class="perks">
          <div>Pick up at ${esc(state.settings.address_line2 || 'our shop')}</div>
          <div>Delivery: ${esc(state.settings.delivery_terms || 'ask us on WhatsApp')}</div>
          <div>Payment by bank transfer only</div>
        </div>
      </div>
    </div>
    ${related ? `<h2 class="related-title">You may also like</h2><div class="related">${related}</div>` : ''}`;
}

function orderHtml() {
  const lines = cartLines();
  const s = state.settings;
  const total = lines.reduce((t, l) => t + l.sub, 0);
  const unpriced = lines.some((l) => !l.sub);
  const hasBank = s.bank_name || s.account_number || s.account_name;

  const lineHtml = lines.length
    ? lines.map((l) => `<div class="order-line"><span>${l.qty} × ${esc(l.p.name)}${l.bulk ? '<small>Bulk price applied</small>' : ''}</span><strong>${l.sub ? money(l.sub) : 'TBC'}</strong></div>`).join('')
    : '<p class="small-note" style="margin:0 0 8px;font-size:15px;color:#d8d2c4">No bundles yet. Add bundles from any product to start your order.</p>';

  const receiptText = `Hello ${s.business_name}, I have paid by bank transfer. Here is my receipt${lines.length ? ` for:\n${lines.map((l) => `- ${l.qty} x ${l.p.name}`).join('\n')}` : '.'}`;

  return `
  <aside class="order" id="order" aria-labelledby="order-title">
    <h2 id="order-title">Your order list</h2>
    ${lineHtml}
    <div class="order-total"><span style="font-weight:600">Estimated total</span><strong>${money(total)}</strong></div>
    <p class="small-note">${unpriced ? 'Some items are priced on request. ' : ''}We confirm the final total on WhatsApp.</p>
    <a class="btn btn-yellow btn-block" style="margin-top:16px" href="${esc(waLink(lines.length ? orderMessage(lines) : ''))}" target="_blank" rel="noopener">1. Send order on WhatsApp</a>
    <p class="small-note">We'll confirm stock and your final total, then you pay.</p>
    <div style="margin-top:24px;padding-top:4px;border-top:1px solid #3a3226">
      <h3>2. Pay by bank transfer</h3>
      <p class="small-note" style="margin:0">Transfer the confirmed total to our account. We don't take card payments.</p>
      <div class="bank">
        <p style="margin:0 0 10px;font-weight:700;font-size:14px">Our bank details</p>
        ${hasBank ? `
        <div class="bank-row"><span>Bank</span><span>${esc(s.bank_name)}</span></div>
        <div class="bank-row"><span>Account no.</span><span class="acct">${esc(s.account_number)}</span></div>
        <div class="bank-row"><span>Account name</span><span>${esc(s.account_name)}</span></div>
        ${s.account_number ? `<button class="btn btn-outline-yellow btn-block" style="margin-top:10px;min-height:44px" data-action="copy-account">Copy account number</button>` : ''}`
        : '<p class="small-note" style="margin:0">We send our account details with your order confirmation on WhatsApp.</p>'}
      </div>
      <h3>3. Send us your receipt</h3>
      <p class="small-note" style="margin:0 0 12px">Share the transfer receipt on WhatsApp so we can release your order.</p>
      <a class="btn btn-outline-yellow btn-block" href="${esc(waLink(receiptText))}" target="_blank" rel="noopener">Send receipt on WhatsApp</a>
    </div>
  </aside>`;
}

function staticSections() {
  const s = state.settings;
  document.getElementById('announce').textContent = s.announcement;
  document.getElementById('cart-count').textContent = String(Object.values(state.cart).reduce((t, n) => t + n, 0));
  document.getElementById('visit-address').innerHTML = `${esc(s.address_line1)}<br>${esc(s.address_line2)}`;
  document.getElementById('visit-hours').textContent = s.opening_hours ? `Open ${s.opening_hours}` : 'Message us on WhatsApp for opening hours.';
  document.getElementById('visit-phone').textContent = s.whatsapp_display;
  document.getElementById('visit-chat').href = waLink();
  document.getElementById('visit-chat').target = '_blank';
  document.getElementById('visit-chat').rel = 'noopener';
  document.getElementById('footer-name').textContent = `© ${s.business_name} · Wholesale menswear, Onitsha`;

  const steps = [
    ['Build your list', 'Pick bundles from any category on this site.'],
    ['Send it on WhatsApp', 'We confirm stock, colours and your final total.'],
    ['Pay by bank transfer', 'Transfer the confirmed total to our bank account and send us the receipt on WhatsApp.'],
    ['Pick up or delivery', `Collect from our shop in ${s.address_line2 || 'the market'}${s.delivery_terms ? `. Delivery: ${s.delivery_terms}` : ', or ask us about delivery.'}`],
  ];
  document.getElementById('steps').innerHTML = steps.map(([t, d], k) => `<li><p class="num">0${k + 1}</p><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('');
}

// ---------- routing and rendering ----------

function route() {
  const params = new URLSearchParams(location.search);
  const id = params.get('p');
  const product = id ? state.products.find((p) => p.id === id) : null;
  const category = params.get('c');
  return { product, category: category && state.categories.includes(category) ? category : null, missing: !!id && !product };
}

function render({ keepScroll = false } = {}) {
  const { product, category, missing } = route();
  const sourceNote = state.source === 'cache' ? '<p class="notice">Showing our last saved product list. Prices and stock may have changed; we confirm everything on WhatsApp.</p>' : '';

  let main;
  if (product) {
    document.title = `${product.name} – ${state.settings.business_name}`;
    main = productHtml(product);
  } else {
    document.title = category ? `${category} – ${state.settings.business_name}` : `${state.settings.business_name} – Wholesale Menswear, Onitsha`;
    main = (missing ? '<p class="notice">That product is no longer available. Here is everything we have now.</p>' : '') + shopHtml(category);
  }

  const y = window.scrollY;
  app.innerHTML = `
    ${!product && !category && !state.query ? heroHtml() : ''}
    <section class="shop" id="shop">
      <div class="wrap">
        ${sourceNote}
        <div class="shop-row">
          <div class="shop-main">${main}</div>
          ${orderHtml()}
        </div>
      </div>
    </section>`;
  staticSections();
  if (keepScroll) window.scrollTo(0, y);
}

function go(url) {
  history.pushState(null, '', url);
  state.colour = 0;
  state.media = 'photo';
  state.videoLoaded = false;
  render();
  const target = document.getElementById(route().product || route().category ? 'shop' : 'app');
  target.scrollIntoView({ block: 'start' });
}

// ---------- events ----------

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;

  // Let people open links in a new tab as usual
  if (el.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return;

  switch (action) {
    case 'home':
      e.preventDefault(); state.query = ''; searchInput.value = ''; go('./'); break;
    case 'open':
      e.preventDefault(); go(`?p=${encodeURIComponent(el.dataset.id)}`); break;
    case 'category': {
      e.preventDefault();
      const c = el.dataset.category;
      go(c === 'All' ? './' : `?c=${encodeURIComponent(c)}`);
      break;
    }
    case 'inc': changeQty(el.dataset.id, 1); break;
    case 'dec': changeQty(el.dataset.id, -1); break;
    case 'colour':
      state.colour = Number(el.dataset.index) || 0; state.media = 'photo'; state.videoLoaded = false; render({ keepScroll: true }); break;
    case 'video':
      state.media = 'video'; render({ keepScroll: true }); break;
    case 'load-video':
      state.videoLoaded = true; render({ keepScroll: true }); break;
    case 'copy-account':
      try { await navigator.clipboard.writeText(state.settings.account_number); el.textContent = 'Copied'; } catch { el.textContent = state.settings.account_number; }
      break;
    default: break;
  }
});

let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = searchInput.value;
    const params = new URLSearchParams(location.search);
    if (params.has('p') || params.has('c')) history.pushState(null, '', './'); // search covers the whole shop
    render();
    document.getElementById('shop').scrollIntoView({ block: 'start' });
  }, 200);
});

window.addEventListener('popstate', () => { state.colour = 0; state.media = 'photo'; state.videoLoaded = false; render(); });

// ---------- start ----------

(async function start() {
  try {
    const data = await loadCatalogue(CONFIG);
    Object.assign(state, data);
    loadCart();
    render();
  } catch (err) {
    console.error('[fancyman] Could not load products', err);
    app.innerHTML = `<div class="wrap section"><p class="notice">We couldn't load our products just now. Please refresh, or chat with us on WhatsApp:
      <a href="https://wa.me/2349025457166">0902 545 7166</a>.</p></div>`;
  }
})();
