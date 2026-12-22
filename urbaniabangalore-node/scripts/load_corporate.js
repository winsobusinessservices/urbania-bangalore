// Starting corporate prices, built from the owner's own approved rates. Safe to run again:
// it only FILLS GAPS (INSERT IGNORE) and never overwrites anything edited in Admin -> Pricing.
//  1) Single corporate transfer = a fixed fare per vehicle, copied from that vehicle's live one-way airport fare.
//  2) Monthly contract costs (used only by the admin calculator, never shown to customers).
// These cost figures are estimates. The owner should replace them with the real costs of each vehicle.
import { query, one, pool } from '../src/config/db.js';

// vehicle: [running cost per km, driver cost per month, other costs per month, overtime per hour]
const COSTS = {
  'Innova Crysta 7 Seater':      [9, 25000, 6000, 250],
  'Urbania Recliner 9 Seater':   [14, 30000, 9000, 450],
  'Tempo Traveller 9 Seater':    [11, 27000, 7000, 300],
  'Force Urbania 10 Seater':     [12, 28000, 8000, 350],
  'Tempo Traveller 12 Seater':   [12, 28000, 7500, 350],
  'Force Urbania 12 Seater':     [13, 29000, 8500, 400],
  'Force Urbania 16 Seater':     [15, 32000, 10000, 450],
};
const MARGIN = 15; // % added on top of the costs

let transfers = 0, costs = 0;
for (const [name, [perKm, driver, other, overtime]] of Object.entries(COSTS)) {
  const v = await one('SELECT id FROM vehicles WHERE name=?', [name]);
  if (!v) { console.log('skipped (vehicle not found):', name); continue; }
  const air = await one("SELECT base_fare FROM vehicle_pricing WHERE vehicle_id=? AND service_code='airport' AND is_active=1 AND base_fare>0", [v.id]);
  if (air) {
    const r = await query(`INSERT IGNORE INTO vehicle_pricing (vehicle_id,service_code,pricing_type,base_fare,included_km,is_active,approved_at) VALUES (?, 'corporate','FIXED',?,0,1,NOW())`, [v.id, air.base_fare]);
    transfers += r.affectedRows;
  }
  const out = await one("SELECT per_km_rate FROM vehicle_pricing WHERE vehicle_id=? AND service_code='outstation' AND is_active=1", [v.id]);
  const r2 = await query(`INSERT IGNORE INTO corporate_cost_config (vehicle_id,per_km_cost,driver_monthly,other_monthly,overtime_per_hour,extra_km_rate,margin_percent,is_active) VALUES (?,?,?,?,?,?,?,1)`,
    [v.id, perKm, driver, other, overtime, out?.per_km_rate ?? 0, MARGIN]);
  costs += r2.affectedRows;
}
console.log(`corporate transfer fares added: ${transfers}, contract cost rows added: ${costs} (existing rows were left untouched)`);
await pool.end();
