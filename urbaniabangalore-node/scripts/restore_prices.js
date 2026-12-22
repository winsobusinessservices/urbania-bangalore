// Puts prices back exactly as saved by `load_brief_prices.js --replace`.   Usage: node scripts/restore_prices.js scripts/backups/prices-XXXX.json
import fs from 'node:fs';
import { query, pool } from '../src/config/db.js';

const file = process.argv[2];
if (!file) { console.error('Give the backup file path.'); process.exit(1); }
const b = JSON.parse(fs.readFileSync(file, 'utf8'));
const fix = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? v.slice(0, 19).replace('T', ' ') : v);
async function restore(table, rows) {
  for (const r of rows) {
    const cols = Object.keys(r);
    await query(`REPLACE INTO ${table} (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((c) => fix(r[c])));
  }
  console.log(table, rows.length, 'rows restored');
}
await restore('local_packages', b.local_packages);
await restore('vehicle_pricing', b.vehicle_pricing);
await restore('local_package_prices', b.local_package_prices);
await restore('local_vehicle_extras', b.local_vehicle_extras);
await pool.end();
