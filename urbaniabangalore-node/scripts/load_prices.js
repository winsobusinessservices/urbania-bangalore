// Loads the owner's price list as the live, approved prices: airport, local rental, outstation per km and wedding daily fares.
// Safe to run again: it only updates these vehicles' own prices (never bookings). Edit any price later in Admin > Pricing.
// These are the owner's SUGGESTED STARTING PRICES: please review them in Admin > Pricing before relying on them.
import { query, one, pool } from '../src/config/db.js';

const DRIVER_PER_DAY = 800, MIN_KM_PER_DAY = 300;
// vehicle: [airport one-way fare, local 4h/40km, local 8h/80km, local 12h/100km, outstation per km, wedding daily fare]
const PRICES = {
  'Innova Crysta 7 Seater':    [2500, 2000, 3500, 4800, 24, 4000],
  'Urbania Recliner 9 Seater': [7000, 5000, 7500, 10000, 42, 9000],
  'Tempo Traveller 9 Seater':  [3800, 2800, 4500, 6000, 30, 5500],
  'Force Urbania 10 Seater':   [5500, 4500, 6500, 8500, 36, 7000],
  'Tempo Traveller 12 Seater': [4500, 3200, 5000, 6800, 32, 6000],
  'Force Urbania 12 Seater':   [6500, 5200, 7500, 9800, 40, 8000],
  'Force Urbania 16 Seater':   [8000, 6500, 8500, 11000, 45, 10000],
};

// the 12-hour package covers 100 km (it was seeded as 120 km)
await query("UPDATE local_packages SET included_km=100, name='12 Hours / 100 KM' WHERE hours=12 AND included_km=120");
const pkgs = await query('SELECT id,hours FROM local_packages ORDER BY hours');
for (const h of [4, 8, 12]) if (!pkgs.some((p) => p.hours === h)) throw new Error(`Local package for ${h} hours not found`);
let n = 0;
for (const [name, [airport, l4, l8, l12, perKm, wedding]] of Object.entries(PRICES)) {
  const v = await one('SELECT id FROM vehicles WHERE name=?', [name]);
  if (!v) { console.log('skipped (vehicle not found):', name); continue; }
  // airport: one fixed one-way fare, same for pickup and drop (no per-km on top)
  await query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,base_fare,drop_fare,included_km,is_active,approved_at) VALUES (?, 'airport','FIXED',?,NULL,0,1,NOW())
    ON DUPLICATE KEY UPDATE pricing_type='FIXED',base_fare=VALUES(base_fare),drop_fare=NULL,is_active=1,approved_at=NOW()`, [v.id, airport]);
  await query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,per_km_rate,min_km_per_day,driver_allowance_per_day,night_allowance,extra_km_rate,min_billing_days,is_active,approved_at) VALUES (?, 'outstation','PER_KM',?,?,?,0,0,1,1,NOW())
    ON DUPLICATE KEY UPDATE pricing_type='PER_KM',per_km_rate=VALUES(per_km_rate),min_km_per_day=VALUES(min_km_per_day),driver_allowance_per_day=VALUES(driver_allowance_per_day),min_billing_days=1,extra_km_rate=0,is_active=1,approved_at=NOW()`, [v.id, perKm, MIN_KM_PER_DAY, DRIVER_PER_DAY]);
  // wedding: a daily fare per vehicle (hours / trips covered are left empty: nothing extra is charged until the owner sets them)
  await query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,base_fare,is_active,approved_at) VALUES (?, 'wedding','FIXED',?,1,NOW())
    ON DUPLICATE KEY UPDATE pricing_type='FIXED',base_fare=VALUES(base_fare),per_km_rate=0,is_active=1,approved_at=NOW()`, [v.id, wedding]);
  for (const [h, price] of [[4, l4], [8, l8], [12, l12]]) {
    const pk = pkgs.find((p) => p.hours === h);
    await query('INSERT INTO local_package_prices (local_package_id,vehicle_id,price) VALUES (?,?,?) ON DUPLICATE KEY UPDATE price=VALUES(price)', [pk.id, v.id, price]);
  }
  n++;
}
console.log(`prices loaded for ${n} vehicles`);
await pool.end();
