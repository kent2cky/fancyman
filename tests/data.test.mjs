// Run with: npm test (or: node --test)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseCsv, csvToObjects } from '../js/csv.js';
import {
  parseNaira, parseInteger, parseYes, slugify, safeColour, photoUrl, videoUrl, facebookPlayerUrl, buildCatalogue, buildSettings,
} from '../js/data.js';

test('CSV: quotes, escaped quotes, commas and line breaks inside quotes, CRLF and BOM', () => {
  const rows = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","two\nlines"\r\n1,,3');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['x, y', 'say "hi"', 'two\nlines'], ['1', '', '3']]);
});

test('CSV to objects: header names are normalised and empty rows dropped', () => {
  const rows = csvToObjects('Name, Main Photo ,PRICE\nTee,https://x.test/a.jpg,"51,000"\n,,\n');
  assert.deepEqual(rows, [{ name: 'Tee', main_photo: 'https://x.test/a.jpg', price: '51,000' }]);
});

test('numbers and yes/no', () => {
  assert.equal(parseNaira('₦51,000'), 51000);
  assert.equal(parseNaira('51000.00'), 51000);
  assert.equal(parseNaira(''), 0);
  assert.equal(parseNaira('ask'), 0);
  assert.equal(parseInteger('10 pcs'), 10);
  assert.equal(parseYes('Yes'), true);
  assert.equal(parseYes('no'), false);
  assert.equal(slugify('Crew-neck Tee, Plain!'), 'crew-neck-tee-plain');
});

test('colours: only hex colours are used', () => {
  assert.equal(safeColour('#7B3FB5'), '#7B3FB5');
  assert.equal(safeColour('red; background:url(x)'), '#C9A46A');
});

test('photos: https only, Google Drive share links become image links', () => {
  assert.equal(photoUrl('https://res.cloudinary.com/x/image/upload/a.jpg'), 'https://res.cloudinary.com/x/image/upload/a.jpg');
  assert.equal(photoUrl('http://example.com/a.jpg'), '');
  assert.equal(photoUrl('javascript:alert(1)'), '');
  assert.equal(photoUrl('https://drive.google.com/file/d/1AbC_d-9/view?usp=sharing'), 'https://drive.google.com/thumbnail?id=1AbC_d-9&sz=w1600');
  assert.equal(photoUrl('https://drive.google.com/open?id=XYZ123'), 'https://drive.google.com/thumbnail?id=XYZ123&sz=w1600');
});

test('videos: only Facebook links, never embed code', () => {
  assert.equal(videoUrl('https://web.facebook.com/reel/1166766152472608/'), 'https://www.facebook.com/reel/1166766152472608/');
  assert.equal(videoUrl('https://fb.watch/abc123/'), 'https://fb.watch/abc123/');
  assert.equal(videoUrl('<iframe src="https://www.facebook.com/plugins/video.php"></iframe>'), '');
  assert.equal(videoUrl('https://evil.example/facebook.com/reel/1'), '');
  assert.equal(videoUrl('http://www.facebook.com/reel/1'), '');
  const player = facebookPlayerUrl('https://www.facebook.com/reel/1166766152472608/');
  assert.match(player, /^https:\/\/www\.facebook\.com\/plugins\/video\.php\?href=https%3A%2F%2Fwww\.facebook\.com%2Freel%2F1166766152472608%2F/);
  assert.doesNotMatch(player, /autoplay=true/);
});

test('catalogue: statuses, variants, sold out, ordering', () => {
  const { products, categories } = buildCatalogue(
    [
      { id: 'b', name: 'B tee', category: 'T-shirts', price: '51,000', status: 'Live', sort: '2' },
      { id: 'a', name: 'A polo', category: 'Polos', price: '', status: 'live', featured: 'Yes', sort: '5' },
      { id: 'h', name: 'Hidden', status: 'Hidden' },
      { id: 's', name: 'Sold', status: 'Sold out' },
      { id: 'b', name: 'Duplicate id', status: 'Live' },
      { id: 'x', name: '', status: 'Live' },
      { id: 'o', name: 'All colours out', status: 'Live' },
    ],
    [
      { product_id: 'b', colour: 'Black', colour_code: '#1E1E1E', in_stock: 'Yes', sort: '2' },
      { product_id: 'b', colour: 'Purple', colour_code: '#7B3FB5', in_stock: 'No', sort: '1' },
      { product_id: 'o', colour: 'Red', colour_code: '#ff0000', in_stock: 'No' },
      { product_id: 'missing', colour: 'Red' },
    ],
  );

  assert.deepEqual(products.map((p) => p.id), ['a', 'b', 'o', 's']);
  assert.deepEqual(categories, ['Polos', 'T-shirts', 'Other']);
  const b = products.find((p) => p.id === 'b');
  assert.equal(b.price, 51000);
  assert.deepEqual(b.variants.map((v) => [v.label, v.inStock]), [['Purple', false], ['Black', true]]);
  assert.equal(b.colour, '#7B3FB5');
  assert.equal(b.soldOut, false);
  assert.equal(products.find((p) => p.id === 's').soldOut, true);
  assert.equal(products.find((p) => p.id === 'o').soldOut, true);
});

test('settings: defaults, unknown keys ignored, local WhatsApp numbers get the country code', () => {
  const s = buildSettings([
    { setting: 'whatsapp_number', value: '0902 545 7166' },
    { setting: 'Bank Name', value: 'Test Bank' },
    { setting: 'evil', value: '<script>' },
    { setting: 'account_name', value: '' },
  ]);
  assert.equal(s.whatsapp_number, '2349025457166');
  assert.equal(s.bank_name, 'Test Bank');
  assert.equal(s.business_name, 'Fancyman Collections');
  assert.equal(s.account_name, '');
  assert.equal('evil' in s, false);
});

test('the sample data files load', () => {
  const read = (f) => csvToObjects(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
  const { products } = buildCatalogue(read('products.csv'), read('variants.csv'));
  assert.equal(products.length, 8);
  const tee = products[0];
  assert.equal(tee.id, 'crew-neck-tee-plain');
  assert.equal(tee.price, 51000);
  assert.equal(tee.bulkPrice, 50000);
  assert.equal(tee.pieces, 10);
  assert.equal(tee.video, 'https://www.facebook.com/reel/1166766152472608/');
  assert.equal(tee.variants.length, 4);
  const settings = buildSettings(read('settings.csv'));
  assert.equal(settings.whatsapp_number, '2349025457166');
});

test('loading: the sheet when it answers, the saved copy when it does not, the sample files when nothing is saved', async () => {
  const { loadCatalogue } = await import('../js/data.js');
  const files = {
    'sheet-p': 'id,name,price,status\nsheet-tee,Sheet tee,1000,Live\n',
    'sheet-v': 'product_id,colour\n',
    'sheet-s': 'setting,value\nbank_name,Sheet Bank\n',
    'data/products.csv': 'id,name,status\nsample-tee,Sample tee,Live\n',
    'data/variants.csv': 'product_id,colour\n',
    'data/settings.csv': 'setting,value\n',
  };
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let sheetUp = true;
  globalThis.fetch = async (url) => {
    if (String(url).startsWith('sheet') && !sheetUp) throw new Error('offline');
    return { ok: true, status: 200, text: async () => files[url] };
  };
  const config = { sheet: { products: 'sheet-p', variants: 'sheet-v', settings: 'sheet-s' },
    fallback: { products: 'data/products.csv', variants: 'data/variants.csv', settings: 'data/settings.csv' }, timeoutMs: 1000 };

  let r = await loadCatalogue(config);
  assert.equal(r.source, 'sheet');
  assert.equal(r.products[0].id, 'sheet-tee');
  assert.equal(r.settings.bank_name, 'Sheet Bank');

  sheetUp = false;
  r = await loadCatalogue(config);
  assert.equal(r.source, 'cache');
  assert.equal(r.products[0].id, 'sheet-tee');

  store.clear();
  r = await loadCatalogue(config);
  assert.equal(r.source, 'sample');
  assert.equal(r.products[0].id, 'sample-tee');

  // A sheet tab that was not published as CSV answers with a Google HTML page: treated as a failure
  sheetUp = true;
  files['sheet-p'] = '<!DOCTYPE html><html>sign in</html>';
  r = await loadCatalogue(config);
  assert.equal(r.source, 'sample');
});
