// Creates the books (English and Kiswahili) and loads each book file from content/ as the current
// edition. Safe to run in production and to run again (a file is only loaded once).
// Usage: npm run load-book      Optional: OWNER_WHATSAPP=+255... to change the WhatsApp number.
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createContext } from '../src/app.js';
import { ensureBooks, setOwnerContact, BOOKS } from '../src/services/bookSetup.js';
import { loadBundledBooks } from '../src/services/bundledBook.js';

const ctx = createContext(loadConfig());
try {
  const books = await ensureBooks(ctx);
  for (const { spec, edition } of await loadBundledBooks(ctx)) {
    if (edition) console.log(`Loaded ${spec.language === 'sw' ? 'the Kiswahili' : 'the English'} book from content/ (${edition.page_count} pages).`);
  }
  const { rows } = await ctx.pool.query('SELECT slug, current_edition_id FROM books WHERE slug = ANY($1)', [BOOKS.map((b) => b.slug)]);
  let missing = false;
  for (const spec of BOOKS) {
    const row = rows.find((r) => r.slug === spec.slug);
    if (!row?.current_edition_id) { missing = true; console.error(`No ${spec.language === 'sw' ? 'Kiswahili' : 'English'} book file yet. Copy it to ${path.resolve('content', spec.file)} and run this again.`); }
  }
  await setOwnerContact(ctx.pool, books[0].id);
  if (!missing) console.log('Both books are ready and published. WhatsApp contact set.');
  else process.exitCode = 1;
} finally {
  await ctx.pool.end();
}
