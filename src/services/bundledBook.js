// The book files kept in content/ are loaded as the current edition of their book the first time
// the server sees them. Uploads made later in the dashboard are never replaced, because a file is
// only loaded once (matched by its checksum).
import fs from 'node:fs/promises';
import path from 'node:path';
import { sha256Hex } from '../lib/crypto.js';
import { BOOKS } from './bookSetup.js';

const CONTENT = path.resolve(import.meta.dirname, '..', '..', 'content');
export const BUNDLED = { slug: BOOKS[0].slug, file: path.join(CONTENT, BOOKS[0].file) };

export async function loadBundledBook({ pool, ingest, logger }, { slug = BUNDLED.slug, file = BUNDLED.file } = {}) {
  let buffer;
  try { buffer = await fs.readFile(file); } catch { return null; }
  const { rows: [book] } = await pool.query('SELECT id FROM books WHERE slug=$1', [slug]);
  if (!book) return null;
  const { rowCount } = await pool.query(`SELECT 1 FROM book_editions WHERE book_id=$1 AND original_sha256=$2 AND status IN ('READY','ARCHIVED')`, [book.id, sha256Hex(buffer)]);
  if (rowCount) return null;
  const edition = await ingest.ingestEdition({ bookId: book.id, buffer, label: path.basename(file), adminId: null });
  await pool.query('UPDATE books SET current_edition_id=$2, preferred_format=$3, published=true, updated_at=now() WHERE id=$1', [book.id, edition.id, edition.format]);
  logger.info('bundled book loaded', { slug, pages: edition.page_count });
  return edition;
}

/** Loads every language's file that is present in content/. Returns [{spec, edition|null}]. */
export async function loadBundledBooks(ctx) {
  const out = [];
  for (const spec of BOOKS) out.push({ spec, edition: await loadBundledBook(ctx, { slug: spec.slug, file: path.join(CONTENT, spec.file) }) });
  return out;
}
