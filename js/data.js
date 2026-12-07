// Loads the catalogue from the published Google Sheet and turns the rows into the shape the pages use.
// Everything in this file except loadCatalogue() is pure, so it is covered by tests/data.test.mjs.

import { csvToObjects } from './csv.js';

const FACEBOOK_HOSTS = new Set(['facebook.com', 'www.facebook.com', 'web.facebook.com', 'm.facebook.com', 'fb.watch']);
const CACHE_KEY = 'fancyman.catalogue.v1';

/** "51,000", "₦51000", "51000.00" -> 51000. Empty or unreadable -> 0. */
export function parseNaira(value) {
  const cleaned = String(value ?? '').replace(/[^0-9.]/g, '');
  const n = Math.round(Number(cleaned));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function parseInteger(value) {
  const n = parseInt(String(value ?? '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Yes/No columns: yes, y, true, 1, ✓ count as yes. */
export function parseYes(value) {
  return /^(yes|y|true|1|✓|x)$/i.test(String(value ?? '').trim());
}

/** Turns a product name or id into a safe URL slug. */
export function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Only #rgb or #rrggbb colours are used; anything else falls back. */
export function safeColour(value, fallback = '#C9A46A') {
  const v = String(value ?? '').trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : fallback;
}

/**
 * Photo links: only https. A Google Drive share link ("https://drive.google.com/file/d/<id>/view" or "...open?id=<id>")
 * is turned into Drive's image link so it shows on the page. Returns '' for anything unusable.
 */
export function photoUrl(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';

  let url;
  try { url = new URL(v); } catch { return ''; }
  if (url.protocol !== 'https:') return '';

  if (url.hostname === 'drive.google.com') {
    const m = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    const id = m ? m[1] : url.searchParams.get('id');
    return id && /^[A-Za-z0-9_-]+$/.test(id) ? `https://drive.google.com/thumbnail?id=${id}&sz=w1600` : '';
  }

  return url.href;
}

/**
 * Video links: only a public Facebook video or reel link is accepted, never embed code.
 * Returns the cleaned https link, or '' when the value is not a Facebook link.
 */
export function videoUrl(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';

  let url;
  try { url = new URL(v); } catch { return ''; }
  if (url.protocol !== 'https:' || !FACEBOOK_HOSTS.has(url.hostname)) return '';

  if (url.hostname !== 'fb.watch') url.hostname = 'www.facebook.com';
  url.hash = '';
  return url.href;
}

/** The address of Facebook's own player for a video link, used only after the visitor taps. */
export function facebookPlayerUrl(link, width = 360) {
  const params = new URLSearchParams({ href: link, show_text: 'false', width: String(width) });
  return `https://www.facebook.com/plugins/video.php?${params.toString()}`;
}

const STATUS = { live: 'live', 'sold out': 'sold_out', soldout: 'sold_out', sold_out: 'sold_out', hidden: 'hidden', draft: 'hidden' };

function parseStatus(value) {
  const key = String(value ?? '').trim().toLowerCase();
  return STATUS[key] ?? (key === '' ? 'live' : 'hidden');
}

const DEFAULT_SETTINGS = {
  business_name: 'Fancyman Collections',
  whatsapp_number: '2349025457166',
  whatsapp_display: '0902 545 7166',
  bank_name: '',
  account_number: '',
  account_name: '',
  address_line1: 'Mount Olive Plaza, Shop M103/110',
  address_line2: 'Main Market, Onitsha',
  opening_hours: '',
  delivery_terms: '',
  announcement: 'WHOLESALE ONLY · MINIMUM ORDER 1 BUNDLE (10 PCS) · PAYMENT BY BANK TRANSFER',
};

/** Settings tab: two columns, "setting" and "value". */
export function buildSettings(rows) {
  const settings = { ...DEFAULT_SETTINGS };

  for (const r of rows ?? []) {
    const key = String(r.setting ?? r.key ?? '').trim().toLowerCase().replace(/\s+/g, '_');
    if (key && Object.hasOwn(DEFAULT_SETTINGS, key) && String(r.value ?? '').trim() !== '') {
      settings[key] = String(r.value).trim();
    }
  }

  settings.whatsapp_number = settings.whatsapp_number.replace(/[^0-9]/g, '');
  if (settings.whatsapp_number.startsWith('0')) settings.whatsapp_number = '234' + settings.whatsapp_number.slice(1);

  return settings;
}

/**
 * Builds the catalogue from the Products and Variants rows.
 * Hidden products, rows without a name and duplicate ids are left out; variants are attached by product_id.
 */
export function buildCatalogue(productRows, variantRows) {
  const products = [];
  const byId = new Map();

  for (const r of productRows ?? []) {
    const name = String(r.name ?? '').trim();
    if (!name) continue;

    const id = slugify(r.id || name);
    if (!id || byId.has(id)) continue;

    const status = parseStatus(r.status);
    if (status === 'hidden') continue;

    const pieces = parseInteger(r.pieces);
    const product = {
      id,
      name,
      category: String(r.category ?? '').trim() || 'Other',
      description: String(r.description ?? '').trim(),
      cardNote: String(r.card_note ?? '').trim(),
      price: parseNaira(r.price),
      bulkPrice: parseNaira(r.bulk_price),
      bulkMin: parseInteger(r.bulk_min),
      pieces,
      sizes: String(r.sizes ?? '').trim(),
      fabric: String(r.fabric ?? '').trim(),
      photo: photoUrl(r.main_photo),
      video: videoUrl(r.video_url),
      soldOut: status === 'sold_out',
      featured: parseYes(r.featured),
      sort: parseInteger(r.sort) || 9999,
      variants: [],
    };

    byId.set(id, product);
    products.push(product);
  }

  for (const r of variantRows ?? []) {
    const product = byId.get(slugify(r.product_id));
    const label = String(r.colour ?? r.color ?? '').trim();
    if (!product || !label) continue;

    const v = {
      label,
      colour: safeColour(r.colour_code ?? r.color_code),
      photo: photoUrl(r.photo),
      inStock: String(r.in_stock ?? '').trim() === '' ? true : parseYes(r.in_stock),
      sort: parseInteger(r.sort) || 9999,
    };
    product.variants.push(v);
  }

  for (const p of products) {
    p.variants.sort((a, b) => a.sort - b.sort);
    if (p.variants.length > 0 && p.variants.every((v) => !v.inStock)) p.soldOut = true;
    p.colour = p.variants[0]?.colour ?? '#C9A46A';
  }

  products.sort((a, b) => (Number(b.featured) - Number(a.featured)) || (a.sort - b.sort) || a.name.localeCompare(b.name));

  const categories = [...new Set(products.map((p) => p.category))];

  return { products, categories };
}

async function fetchText(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const text = await res.text();
    if (/^\s*<(!doctype|html)/i.test(text)) throw new Error(`Not CSV: ${url} (is the tab published as CSV?)`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}

function writeCache(value) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(value)); } catch { /* private mode or full storage */ }
}

/**
 * Loads the sheet. Order: the published Google Sheet; if that fails, the last copy saved in this browser;
 * if there is none, the sample files in data/. Returns { products, categories, settings, source }.
 */
export async function loadCatalogue(config) {
  const tabs = ['products', 'variants', 'settings'];
  const useSheet = tabs.some((t) => config.sheet[t]);

  const load = async (urls) => {
    const [p, v, s] = await Promise.all(tabs.map((t) => (urls[t] ? fetchText(urls[t], config.timeoutMs) : Promise.resolve(''))));
    return { products: csvToObjects(p), variants: csvToObjects(v), settings: csvToObjects(s) };
  };

  let raw = null;
  let source = 'sample';

  if (useSheet) {
    try {
      raw = await load({ products: config.sheet.products || config.fallback.products,
        variants: config.sheet.variants || config.fallback.variants,
        settings: config.sheet.settings || config.fallback.settings });
      source = 'sheet';
      writeCache(raw);
    } catch (err) {
      console.warn('[fancyman] Could not load the Google Sheet, using the last saved copy.', err);
      raw = readCache();
      source = raw ? 'cache' : 'sample';
    }
  }

  if (!raw) raw = await load(config.fallback);

  const { products, categories } = buildCatalogue(raw.products, raw.variants);
  return { products, categories, settings: buildSettings(raw.settings), source };
}
