import slugify from 'slugify';
import { one } from '../config/db.js';

export async function uniqueSlug(table, text, ignoreId = 0) {
  const base = slugify(text, { lower: true, strict: true }) || 'item';
  let slug = base, n = 1;
  while (await one(`SELECT id FROM \`${table}\` WHERE slug=? AND id<>?`, [slug, ignoreId])) slug = `${base}-${++n}`;
  return slug;
}
