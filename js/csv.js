// A small CSV reader for Google Sheets' "Publish to web" output (RFC 4180: quoted fields, "" escapes,
// commas and line breaks inside quotes, CRLF or LF line ends, an optional byte-order mark).

/** Parses CSV text into an array of rows, each an array of strings. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const s = String(text ?? '').replace(/^﻿/, '');

  while (i < s.length) {
    const ch = s[i];

    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }

    if (ch === '"') { inQuotes = true; i++; continue; }
    if (ch === ',') { row.push(field); field = ''; i++; continue; }
    if (ch === '\r' || ch === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
      if (ch === '\r' && s[i + 1] === '\n') i++;
      i++; continue;
    }
    field += ch; i++;
  }

  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }

  return rows;
}

/**
 * Turns CSV text into objects keyed by the header row. Header names are trimmed and lower-cased, with spaces
 * turned into underscores, so "Main Photo" and "main_photo" both work. Rows that are completely empty are dropped.
 */
export function csvToObjects(text) {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));

  return rows.slice(1)
    .filter((r) => r.some((cell) => cell.trim() !== ''))
    .map((r) => {
      const obj = {};
      headers.forEach((h, idx) => { if (h) obj[h] = (r[idx] ?? '').trim(); });
      return obj;
    });
}
