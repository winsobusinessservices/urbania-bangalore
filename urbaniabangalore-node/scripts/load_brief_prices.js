// The owner's latest suggested prices. SAFE BY DEFAULT:
//   node scripts/load_brief_prices.js            fills only what is MISSING (premium decoration, per-vehicle extra km/hour charges)
//                                                and prints how the suggested prices differ from the live ones. Nothing live changes.
//   node scripts/load_brief_prices.js --replace  ALSO replaces the live airport, local rental and outstation prices with the suggestions.
// Confirmed bookings and saved quotations are never touched (they keep their own price snapshot).
import fs from 'node:fs';
import { query, one, pool } from '../src/config/db.js';

const REPLACE = process.argv.includes('--replace');
// vehicle: { airport: [base fare up to 40 km, extra km], local: [4h, 8h, 12h], extra: [per extra km, per extra hour], outstation: [per km, min km/day, driver/day] }
const P = {
  'Innova Crysta 7 Seater':    { airport: [2200, 25], local: [2000, 3800, 5200],   extra: [25, 200], outstation: [20, 300, 500] },
  'Urbania Recliner 9 Seater': { airport: [6500, 55], local: [6000, 8500, 11500],  extra: [50, 400], outstation: [45, 300, 800] },
  'Tempo Traveller 9 Seater':  { airport: [3800, 30], local: [3000, 4500, 6000],   extra: [30, 250], outstation: [28, 300, 600] },
  'Force Urbania 10 Seater':   { airport: [5500, 45], local: [5000, 7000, 9500],   extra: [50, 400], outstation: [40, 300, 800] },
  'Tempo Traveller 12 Seater': { airport: [4500, 35], local: [3500, 5000, 7000],   extra: [30, 250], outstation: [22, 300, 500] },
  'Force Urbania 12 Seater':   { airport: [6500, 50], local: [5500, 7500, 10000],  extra: [55, 450], outstation: [42, 300, 800] },
  'Force Urbania 16 Seater':   { airport: [8000, 55], local: [7000, 9000, 12000],  extra: [55, 450], outstation: [45, 300, 900] },
};
const PREMIUM_DECORATION = 5000;

// --- 1. gaps only
let added = 0;
if (!(await one("SELECT id FROM pricing_rules WHERE rule_key='wedding_decoration_premium' LIMIT 1"))) {
  await query("INSERT INTO pricing_rules (rule_key,label,value_type,value,service_code,is_active) VALUES ('wedding_decoration_premium','Premium wedding decoration','amount',?, 'wedding',1)", [PREMIUM_DECORATION]);
  added++;
}
const pkgs = await query('SELECT id,hours FROM local_packages ORDER BY hours');
for (const [name, p] of Object.entries(P)) {
  const v = await one('SELECT id FROM vehicles WHERE name=?', [name]);
  if (!v) { console.log('skipped (vehicle not found):', name); continue; }
  const r = await query('INSERT IGNORE INTO local_vehicle_extras (vehicle_id,extra_km_rate,extra_hour_rate) VALUES (?,?,?)', [v.id, p.extra[0], p.extra[1]]);
  added += r.affectedRows;
}
console.log(`filled ${added} missing item(s) (premium decoration and per-vehicle extra km/hour charges)`);

// --- 2. compare with the live prices
console.log(REPLACE ? '\nREPLACING live prices with the suggestions:' : '\nSuggested vs LIVE (nothing below is changed unless you run with --replace):');
const rows = [];
for (const [name, p] of Object.entries(P)) {
  const v = await one('SELECT id FROM vehicles WHERE name=?', [name]);
  if (!v) continue;
  const air = await one("SELECT base_fare,included_km,extra_km_rate FROM vehicle_pricing WHERE vehicle_id=? AND service_code='airport'", [v.id]);
  const out = await one("SELECT per_km_rate,min_km_per_day,driver_allowance_per_day FROM vehicle_pricing WHERE vehicle_id=? AND service_code='outstation'", [v.id]);
  const loc = [];
  for (const pk of pkgs) loc.push(Number((await one('SELECT price FROM local_package_prices WHERE local_package_id=? AND vehicle_id=?', [pk.id, v.id]))?.price ?? 0));
  rows.push({ vehicle: name.replace(' Seater', ''),
    airport: `${Number(air?.base_fare ?? 0)}/${Number(air?.included_km ?? 0)}km +${Number(air?.extra_km_rate ?? 0)}  ->  ${p.airport[0]}/40km +${p.airport[1]}`,
    local: `${loc.join('/')}  ->  ${p.local.join('/')}`,
    outstation: `${Number(out?.per_km_rate ?? 0)}/km drv ${Number(out?.driver_allowance_per_day ?? 0)}  ->  ${p.outstation[0]}/km drv ${p.outstation[2]}` });
}
console.table(rows);

// --- 3. replace (only with --replace)
if (REPLACE) {
  // Safety copy of everything about to change. Restore with: node scripts/restore_prices.js <file>
  fs.mkdirSync(new URL('./backups/', import.meta.url), { recursive: true });
  const backup = { at: new Date().toISOString(), vehicle_pricing: await query('SELECT * FROM vehicle_pricing'), local_packages: await query('SELECT * FROM local_packages'), local_package_prices: await query('SELECT * FROM local_package_prices'), local_vehicle_extras: await query('SELECT * FROM local_vehicle_extras') };
  const file = new URL(`./backups/prices-${Date.now()}.json`, import.meta.url);
  fs.writeFileSync(file, JSON.stringify(backup, null, 1));
  console.log('backup saved:', file.pathname);
  for (const h of [4, 8, 12]) if (!pkgs.some((p) => p.hours === h)) throw new Error(`Local package for ${h} hours not found`);
  await query("UPDATE local_packages SET included_km=120, name='12 Hours / 120 KM' WHERE hours=12");
  for (const [name, p] of Object.entries(P)) {
    const v = await one('SELECT id FROM vehicles WHERE name=?', [name]);
    if (!v) continue;
    await query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,base_fare,drop_fare,included_km,extra_km_rate,is_active,approved_at) VALUES (?, 'airport','FIXED',?,NULL,40,?,1,NOW())
      ON DUPLICATE KEY UPDATE pricing_type='FIXED',base_fare=VALUES(base_fare),drop_fare=NULL,included_km=40,extra_km_rate=VALUES(extra_km_rate),is_active=1,approved_at=NOW()`, [v.id, p.airport[0], p.airport[1]]);
    await query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,per_km_rate,min_km_per_day,driver_allowance_per_day,min_billing_days,is_active,approved_at) VALUES (?, 'outstation','PER_KM',?,?,?,1,1,NOW())
      ON DUPLICATE KEY UPDATE pricing_type='PER_KM',per_km_rate=VALUES(per_km_rate),min_km_per_day=VALUES(min_km_per_day),driver_allowance_per_day=VALUES(driver_allowance_per_day),is_active=1,approved_at=NOW()`, [v.id, p.outstation[0], p.outstation[1], p.outstation[2]]);
    for (const [i, pk] of pkgs.entries()) await query('INSERT INTO local_package_prices (local_package_id,vehicle_id,price) VALUES (?,?,?) ON DUPLICATE KEY UPDATE price=VALUES(price)', [pk.id, v.id, p.local[i]]);
    await query('INSERT INTO local_vehicle_extras (vehicle_id,extra_km_rate,extra_hour_rate) VALUES (?,?,?) ON DUPLICATE KEY UPDATE extra_km_rate=VALUES(extra_km_rate),extra_hour_rate=VALUES(extra_hour_rate)', [v.id, p.extra[0], p.extra[1]]);
  }
  console.log('live airport, local rental and outstation prices replaced.');
}
await pool.end();
