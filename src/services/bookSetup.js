// Creates the books (with the cover) and the owner's contact details. Used by `npm run load-book`
// (any environment) and by the development seed.
import fs from 'node:fs/promises';
import path from 'node:path';

const ASSETS = path.resolve(import.meta.dirname, '..', '..', 'public', 'assets');
// Each language uses its own cover when one is present (cover-sw.png); otherwise the shared cover.
async function coverFor(spec) {
  for (const name of [spec.cover, 'cover.png']) {
    if (!name) continue;
    try { return await fs.readFile(path.join(ASSETS, name)); } catch { /* try the next */ }
  }
  throw new Error('No cover image found in public/assets');
}
export const OWNER = { name: 'Kenedy Njume', number: '+255746274010' };

// The same book in two languages. Each is its own book record so a purchase (and its link) opens
// straight into the chosen language.
export const BOOKS = [
  {
    slug: '20-objections-that-cost-you-sales', language: 'en', title: '20 Objections That Cost You Sales',
    subtitle: 'How to Handle Customer Objections and Close More Deals',
    description: 'Every lost sale starts with an objection that was not handled well. This practical guide walks through the twenty objections salespeople hear most and gives you clear, tested ways to respond.',
    file: '20-objections-that-cost-you-sales.pdf', cover: 'cover.png',
  },
  {
    slug: '20-objections-that-cost-you-sales-sw', language: 'sw', title: 'Pingamizi 20 Zinazokugharimu Mauzo',
    subtitle: 'Jinsi ya Kushughulikia Pingamizi za Wateja na Kufunga Mauzo Zaidi',
    description: 'Kila mauzo yaliyopotea huanza na pingamizi ambalo halikushughulikiwa vizuri. Mwongozo huu wa vitendo unapitia pingamizi ishirini ambazo wauzaji husikia mara nyingi zaidi na kukupa njia zilizo wazi na zilizojaribiwa za kuzijibu.',
    file: '20-objections-that-cost-you-sales-sw.pdf', cover: 'cover-sw.png',
  },
];

export async function ensureBook({ pool, storage }, spec = BOOKS[0]) {
  let { rows: [book] } = await pool.query('SELECT * FROM books WHERE slug=$1', [spec.slug]);
  if (book) return book;
  ({ rows: [book] } = await pool.query(
    `INSERT INTO books (slug, title, subtitle, author, description, price_amount, currency, published, max_devices)
     VALUES ($1,$2,$3,'Kenedy Njume',$4, 15000, 'TZS', false, 1) RETURNING *`,
    [spec.slug, spec.title, spec.subtitle, spec.description]));
  // The cover goes in first: it becomes the full-page front cover of the book.
  const key = `covers/${book.id}/seed`;
  await storage.put(key, await coverFor(spec), 'image/png');
  await pool.query('UPDATE books SET cover_storage_key=$2, cover_mime=$3 WHERE id=$1', [book.id, key, 'image/png']);
  return book;
}

export async function ensureBooks(ctx) {
  const out = [];
  for (const spec of BOOKS) out.push(await ensureBook(ctx, spec));
  return out;
}

export async function setOwnerContact(pool, bookId, number = process.env.OWNER_WHATSAPP || OWNER.number) {
  await pool.query(`UPDATE website_settings SET value=$1 WHERE key='site'`, [{ featuredBookId: bookId }]);
  const { rows: [wa] } = await pool.query(`SELECT value FROM website_settings WHERE key='whatsapp'`);
  await pool.query(`UPDATE website_settings SET value=$1 WHERE key='whatsapp'`,
    [{ ...wa.value, contactName: OWNER.name, number, orderMessage: 'Hello, I would like to order {book_title}.' }]);
}
