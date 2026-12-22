// Writes urbaniabangalore-front/public/sitemap.xml from the live database (every published vehicle gets a page).
// Run it before each website deploy:  node scripts/generate_sitemap.js [https://urbaniabangalore.com]
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { query, pool } from '../src/config/db.js';

const site = (process.argv[2] || 'https://urbaniabangalore.com').replace(/\/$/, '');
const out = path.resolve('../urbaniabangalore-front/public/sitemap.xml');
const today = new Date().toISOString().slice(0, 10);

const pages = [['/', 1.0, 'weekly'], ['/fleet', 0.9, 'weekly'], ['/services', 0.8, 'monthly'], ['/places', 0.8, 'monthly'], ['/book', 0.8, 'monthly'], ['/contact', 0.6, 'yearly']];
const vehicles = await query('SELECT id FROM vehicles WHERE is_active=1 ORDER BY id');
for (const v of vehicles) pages.push([`/fleet/${v.id}`, 0.7, 'monthly']);

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
  .map(([loc, pr, freq]) => `  <url><loc>${site}${loc}</loc><lastmod>${today}</lastmod><changefreq>${freq}</changefreq><priority>${pr.toFixed(1)}</priority></url>`)
  .join('\n')}\n</urlset>\n`;
fs.writeFileSync(out, xml);
console.log(`sitemap written: ${pages.length} pages -> ${out}`);
await pool.end();
