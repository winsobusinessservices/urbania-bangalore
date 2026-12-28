import { Router } from 'express';
import { z } from 'zod';
import { query, one, tx } from '../config/db.js';
import { calculateCorporateContract } from '../utils/fareCalculator.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { estimateTrip } from './estimate.js';
import { insertRow, updateRow, deleteRow } from '../utils/sql.js';
import { wrap, ok, HttpError } from '../utils/http.js';

const r = Router();
r.use(requireRole('manager')); // pricing changes: manager or super_admin only

/* ---------- change history: who saved which price, and when ---------- */
const QUIET = ['/preview', '/corporate/calculate']; // these only calculate: nothing is saved
async function describeChange(req, b = {}) {
  const p = req.originalUrl.split('?')[0].replace('/api/admin/pricing', '');
  const vname = async (id) => (await one('SELECT name FROM vehicles WHERE id=?', [id]))?.name ?? `vehicle ${id}`;
  let m;
  if (p === '/tariffs') return `Saved the ${b.service_code} price for ${await vname(b.vehicle_id)}`;
  if ((m = p.match(/^\/tariffs\/(\d+)\/(\w+)/))) return `Removed the ${m[2]} price for ${await vname(m[1])}`;
  if (p === '/local-packages') return 'Added a local rental package';
  if (p.startsWith('/local-packages/')) return req.method === 'DELETE' ? 'Deleted a local rental package' : 'Changed a local rental package';
  if ((m = p.match(/^\/local-extras\/(\d+)/))) return `${req.method === 'DELETE' ? 'Removed' : 'Changed'} the extra km and hour charge for ${await vname(m[1])}`;
  if (p.startsWith('/categories')) return 'Changed a vehicle group price';
  if (p.startsWith('/rules')) return `Changed a tax or extra charge${b.rule_key ? ` (${String(b.rule_key).replaceAll('_', ' ')})` : ''}`;
  if (p.startsWith('/airport-zones')) return 'Changed the airport distance zones';
  if (p === '/airport-night') return 'Changed the late-night airport charge';
  if ((m = p.match(/^\/corporate-costs\/(\d+)/))) return `${req.method === 'DELETE' ? 'Removed' : 'Changed'} the contract costs for ${await vname(m[1])}`;
  if (p.startsWith('/policies')) return 'Changed the toll, parking and permit rule';
  if (p === '/approve') return 'Approved suggested prices';
  return `${req.method} ${p}`;
}
r.use((req, res, next) => {
  if (req.method === 'GET' || QUIET.some((q) => req.originalUrl.includes(q))) return next();
  const body = req.body;
  res.on('finish', () => {
    if (res.statusCode >= 400) return;
    describeChange(req, body).then((summary) => query('INSERT INTO pricing_history (admin_id,admin_name,method,path,summary,body) VALUES (?,?,?,?,?,?)',
      [req.admin?.id ?? null, req.admin?.name || req.admin?.email || null, req.method, req.originalUrl.split('?')[0].slice(0, 255), summary.slice(0, 255), body && Object.keys(body).length ? JSON.stringify(body).slice(0, 60000) : null])).catch(() => {});
  });
  next();
});
r.get('/history', wrap(async (_q, res) => ok(res, await query('SELECT id,admin_name,summary,created_at FROM pricing_history ORDER BY id DESC LIMIT 60'))));

const RULE = ['rule_key', 'label', 'value_type', 'value', 'config', 'service_code', 'start_date', 'end_date', 'is_active'];
const ruleSchema = z.object({
  rule_key: z.enum(['gst_percent', 'special_date_surcharge', 'wedding_decoration_charge', 'toll_estimate_per_km', 'parking_default', 'airport_free_waiting_minutes', 'airport_parking_charge', 'wedding_decoration_premium', 'oneway_return_charge']),
  label: z.string().min(2), value_type: z.enum(['percent', 'amount', 'json']).default('amount'), value: z.number().nullable().optional(),
  config: z.record(z.string(), z.any()).nullable().optional(), service_code: z.string().nullable().optional(),
  start_date: z.string().date().nullable().optional(), end_date: z.string().date().nullable().optional(), is_active: z.union([z.boolean(), z.number()]).transform((v) => +!!v).default(1),
});
// every vehicle with all its rate rows (default + per-service overrides) for the admin pricing screen
r.get('/vehicle-rates', wrap(async (_q, res) => {
  const v = await query('SELECT id,name,seats,is_active FROM vehicles ORDER BY display_order,id');
  const rates = await query('SELECT * FROM vehicle_pricing');
  ok(res, v.map((x) => ({ ...x, rates: rates.filter((r) => r.vehicle_id === x.id) })));
}));

r.get('/rules', wrap(async (_q, res) => ok(res, await query('SELECT * FROM pricing_rules ORDER BY rule_key, id'))));
r.post('/rules', validate(ruleSchema), wrap(async (req, res) => ok(res, { id: await insertRow('pricing_rules', req.body, RULE, ['config']) }, 201)));
r.put('/rules/:id', validate(ruleSchema.partial()), wrap(async (req, res) => { await updateRow('pricing_rules', req.params.id, req.body, RULE, ['config']); ok(res, { updated: true }); }));
r.delete('/rules/:id', wrap(async (req, res) => { await deleteRow('pricing_rules', req.params.id); ok(res, { deleted: true }); }));

// Local rental packages
const LP = ['name', 'hours', 'included_km', 'extra_km_rate', 'extra_hour_rate', 'service_area', 'start_policy', 'is_active'];
const lpSchema = z.object({
  name: z.string().min(2), hours: z.number().int().min(1), included_km: z.number().int().min(0),
  extra_km_rate: z.number().min(0).default(0), extra_hour_rate: z.number().min(0).default(0), service_area: z.string().optional(), start_policy: z.enum(['pickup', 'garage']).default('pickup'),
  is_active: z.union([z.boolean(), z.number()]).transform((v) => +!!v).default(1),
  prices: z.array(z.object({ vehicle_id: z.number().int(), price: z.number().min(0) })).optional(),
  category_prices: z.array(z.object({ category_id: z.number().int(), price: z.number().min(1, 'Enter a price above 0').max(1000000) })).optional(),
});
const lpUpdateSchema = z.object({
  name: z.string().min(2).optional(), hours: z.number().int().min(1).optional(), included_km: z.number().int().min(0).optional(),
  extra_km_rate: z.number().min(0).optional(), extra_hour_rate: z.number().min(0).optional(), service_area: z.string().optional(),
  start_policy: z.enum(['pickup', 'garage']).optional(), is_active: z.union([z.boolean(), z.number()]).transform((v) => +!!v).optional(),
  prices: lpSchema.shape.prices, category_prices: lpSchema.shape.category_prices,
});
async function saveCategoryPrices(id, prices) {
  if (!prices) return;
  if (new Set(prices.map((p) => p.category_id)).size !== prices.length) throw new HttpError(400, 'A category is listed twice');
  for (const p of prices) if (!(await query('SELECT id FROM pricing_categories WHERE id=?', [p.category_id])).length) throw new HttpError(404, 'Pricing category not found');
  await query('DELETE FROM local_package_category_prices WHERE local_package_id=?', [id]);
  for (const p of prices) await query('INSERT INTO local_package_category_prices VALUES (?,?,?)', [id, p.category_id, p.price]);
}
async function savePrices(id, prices) {
  if (!prices) return;
  await query('DELETE FROM local_package_prices WHERE local_package_id=?', [id]);
  for (const p of prices) await query('INSERT INTO local_package_prices VALUES (?,?,?)', [id, p.vehicle_id, p.price]);
}
r.get('/local-packages', wrap(async (_q, res) => {
  const lp = await query('SELECT * FROM local_packages ORDER BY hours');
  const pr = await query('SELECT * FROM local_package_prices');
  const cp = await query('SELECT * FROM local_package_category_prices');
  ok(res, lp.map((x) => ({ ...x, prices: pr.filter((p) => p.local_package_id === x.id), category_prices: cp.filter((p) => p.local_package_id === x.id) })));
}));
r.post('/local-packages', validate(lpSchema), wrap(async (req, res) => {
  const id = await insertRow('local_packages', req.body, LP); await savePrices(id, req.body.prices); await saveCategoryPrices(id, req.body.category_prices); ok(res, { id }, 201);
}));
r.put('/local-packages/:id', validate(lpUpdateSchema), wrap(async (req, res) => {
  await updateRow('local_packages', req.params.id, req.body, LP); await savePrices(req.params.id, req.body.prices); await saveCategoryPrices(req.params.id, req.body.category_prices); ok(res, { updated: true });
}));
r.delete('/local-packages/:id', wrap(async (req, res) => { await deleteRow('local_packages', req.params.id); ok(res, { deleted: true }); }));


/* ---------------- Tariffs: one row per vehicle AND service ----------------
 * Customers only ever see prices that are active AND approved (approved_at set). */
const SERVICES = ['airport', 'corporate', 'wedding', 'outstation', 'local'];
const TYPE_FOR = { airport: 'FIXED', corporate: 'FIXED', wedding: 'FIXED', outstation: 'PER_KM', local: 'PACKAGE' };
const num = z.number().min(0).max(1000000);
const tariffSchema = z.object({
  vehicle_id: z.number().int(), service_code: z.enum(SERVICES),
  pricing_type: z.enum(['FIXED', 'PER_KM', 'PACKAGE', 'CUSTOM_QUOTE']).optional(),
  per_km_rate: num.default(0), min_km_per_day: z.number().int().min(0).max(5000).default(0), min_billing_days: z.number().int().min(1).max(30).default(1), driver_allowance_per_day: num.default(0),
  night_allowance: num.default(0), extra_km_rate: num.default(0), waiting_charge_per_hour: num.default(0), extra_hour_rate: num.default(0),
  base_fare: num.default(0), included_km: z.number().int().min(0).max(5000).default(0),
  drop_fare: z.number().min(1).max(1000000).nullable().optional(), free_waiting_minutes: z.number().int().min(0).max(600).nullable().optional(),
  included_hours: z.number().int().min(1).max(24).nullable().optional(), included_trips: z.number().int().min(1).max(100).nullable().optional(), extra_trip_charge: num.default(0),
  decoration_basic: z.number().min(1).max(1000000).nullable().optional(), decoration_premium: z.number().min(1).max(1000000).nullable().optional(),
  is_active: z.union([z.boolean(), z.number()]).transform((v) => +!!v).default(1),
});

/* ---------- shared per-km pricing categories ---------- */
const categorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  per_km_rate: z.number().min(1, 'Enter the price per km').max(1000),
  min_km_per_day: z.number().int().min(0).max(2000),
  driver_allowance_per_day: num,
  extra_km_rate: num.default(0), // 0 = same as the per-km price
  night_allowance: num.default(0),
  min_billing_days: z.number().int().min(1).max(30).default(1),
  is_active: z.union([z.boolean(), z.number()]).transform((v) => +!!v).default(1),
});
r.get('/categories', wrap(async (_q, res) => {
  const cats = await query('SELECT * FROM pricing_categories ORDER BY display_order,id');
  const vs = await query('SELECT id,name,seats,is_active,pricing_category_id FROM vehicles WHERE pricing_category_id IS NOT NULL ORDER BY display_order,id');
  const free = await query('SELECT id,name,seats FROM vehicles WHERE pricing_category_id IS NULL AND is_active=1 ORDER BY display_order,id');
  const svc = await query('SELECT * FROM category_service_pricing');
  ok(res, { categories: cats.map((c) => ({ ...c, vehicles: vs.filter((v) => v.pricing_category_id === c.id), services: Object.fromEntries(svc.filter((x) => x.category_id === c.id).map((x) => [x.service_code, x])) })), unassigned: free, pending: cats.filter((c) => !c.approved_at).length });
}));
// Fixed fare for a whole category: airport transfer, or a single corporate transfer. Saving is the owner's approval.
const serviceFareSchema = z.object({
  service_code: z.enum(['airport', 'corporate']),
  base_fare: z.number().min(1, 'Enter the fixed fare').max(1000000),
  drop_fare: z.number().min(1, 'Enter a fare above 0, or leave it empty').max(1000000).nullable().optional(), // airport drop; empty = same as pickup
  free_waiting_minutes: z.number().int().min(0).max(600).nullable().optional(), // empty = the shared airport rule
  included_km: z.number().int().min(0).max(5000),
  extra_km_rate: num.default(0),
  waiting_charge_per_hour: num.default(0),
  is_active: z.union([z.boolean(), z.number()]).transform((v) => +!!v).default(1),
});
r.put('/categories/:id/service', requireRole('manager'), validate(serviceFareSchema), wrap(async (req, res) => {
  const b = req.body;
  if (!(await query('SELECT id FROM pricing_categories WHERE id=?', [req.params.id])).length) throw new HttpError(404, 'Category not found');
  await query(`INSERT INTO category_service_pricing (category_id,service_code,base_fare,drop_fare,included_km,extra_km_rate,waiting_charge_per_hour,free_waiting_minutes,is_active,approved_at) VALUES (?,?,?,?,?,?,?,?,?,NOW())
    ON DUPLICATE KEY UPDATE base_fare=VALUES(base_fare),drop_fare=VALUES(drop_fare),included_km=VALUES(included_km),extra_km_rate=VALUES(extra_km_rate),waiting_charge_per_hour=VALUES(waiting_charge_per_hour),free_waiting_minutes=VALUES(free_waiting_minutes),is_active=VALUES(is_active),approved_at=NOW()`,
  [req.params.id, b.service_code, b.base_fare, b.service_code === 'airport' ? b.drop_fare ?? null : null, b.included_km, b.extra_km_rate, b.waiting_charge_per_hour, b.service_code === 'airport' ? b.free_waiting_minutes ?? null : null, b.is_active]);
  ok(res, { saved: true });
}));
// Saving a category is the owner's approval of its price. Every vehicle in the category uses it from the next quotation on.
r.put('/categories/:id', requireRole('manager'), validate(categorySchema), wrap(async (req, res) => {
  const b = req.body;
  const [c] = await query('SELECT id FROM pricing_categories WHERE id=?', [req.params.id]);
  if (!c) throw new HttpError(404, 'Category not found');
  if (b.name && (await query('SELECT id FROM pricing_categories WHERE name=? AND id<>?', [b.name, c.id])).length) throw new HttpError(409, 'Another category already has this name');
  await query(`UPDATE pricing_categories SET name=COALESCE(?,name),per_km_rate=?,min_km_per_day=?,driver_allowance_per_day=?,extra_km_rate=?,night_allowance=?,min_billing_days=?,is_active=?,approved_at=NOW() WHERE id=?`,
    [b.name ?? null, b.per_km_rate, b.min_km_per_day, b.driver_allowance_per_day, b.extra_km_rate, b.night_allowance, b.min_billing_days, b.is_active, c.id]);
  ok(res, { saved: true });
}));

r.get('/tariffs', wrap(async (_q, res) => {
  const vehicles = await query('SELECT id,name,seats,is_active FROM vehicles ORDER BY display_order,id');
  const rows = await query('SELECT * FROM vehicle_pricing WHERE service_code IS NOT NULL');
  const [pending] = await query('SELECT COUNT(*) n FROM vehicle_pricing WHERE approved_at IS NULL AND service_code IS NOT NULL');
  ok(res, { vehicles: vehicles.map((v) => ({ ...v, tariffs: Object.fromEntries(rows.filter((x) => x.vehicle_id === v.id).map((x) => [x.service_code, x])) })), pending: pending.n + (await query('SELECT COUNT(*) n FROM pricing_categories WHERE approved_at IS NULL'))[0].n });
}));

// Saving a price in the Pricing screen is the owner's approval of that price.
r.put('/tariffs', validate(tariffSchema), wrap(async (req, res) => {
  const b = req.body, type = b.pricing_type ?? TYPE_FOR[b.service_code];
  if (!(await query('SELECT id FROM vehicles WHERE id=?', [b.vehicle_id])).length) throw new HttpError(404, 'Vehicle not found');
  if (b.is_active && type === 'FIXED' && !(b.base_fare > 0)) throw new HttpError(400, 'Enter the fixed fare');
  if (b.is_active && type === 'PER_KM' && !(b.per_km_rate > 0)) throw new HttpError(400, 'Enter the price per km');
  await query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,per_km_rate,min_km_per_day,min_billing_days,driver_allowance_per_day,night_allowance,extra_km_rate,waiting_charge_per_hour,extra_hour_rate,base_fare,included_km,drop_fare,free_waiting_minutes,included_hours,included_trips,extra_trip_charge,decoration_basic,decoration_premium,is_active,approved_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE pricing_type=VALUES(pricing_type),per_km_rate=VALUES(per_km_rate),min_km_per_day=VALUES(min_km_per_day),min_billing_days=VALUES(min_billing_days),
    driver_allowance_per_day=VALUES(driver_allowance_per_day),night_allowance=VALUES(night_allowance),extra_km_rate=VALUES(extra_km_rate),waiting_charge_per_hour=VALUES(waiting_charge_per_hour),
    extra_hour_rate=VALUES(extra_hour_rate),base_fare=VALUES(base_fare),included_km=VALUES(included_km),drop_fare=VALUES(drop_fare),free_waiting_minutes=VALUES(free_waiting_minutes),included_hours=VALUES(included_hours),included_trips=VALUES(included_trips),extra_trip_charge=VALUES(extra_trip_charge),decoration_basic=VALUES(decoration_basic),decoration_premium=VALUES(decoration_premium),is_active=VALUES(is_active),approved_at=NOW()`,
  [b.vehicle_id, b.service_code, type, b.per_km_rate, b.min_km_per_day, b.min_billing_days, b.driver_allowance_per_day, b.night_allowance, b.extra_km_rate, b.waiting_charge_per_hour, b.extra_hour_rate, b.base_fare, b.included_km, b.drop_fare ?? null, b.free_waiting_minutes ?? null, b.included_hours ?? null, b.included_trips ?? null, b.extra_trip_charge, b.decoration_basic ?? null, b.decoration_premium ?? null, b.is_active]);
  ok(res, { saved: true });
}));


// A price for ONE vehicle that differs from its group: remove it and the vehicle goes back to the group price.
r.delete('/tariffs/:vehicleId/:service', requireRole('manager'), wrap(async (req, res) => {
  if (!SERVICES.includes(req.params.service)) throw new HttpError(404, 'Unknown service');
  const x = await query('DELETE FROM vehicle_pricing WHERE vehicle_id=? AND service_code=?', [req.params.vehicleId, req.params.service]);
  ok(res, { removed: x.affectedRows });
}));

/* ---------- toll / parking / permit policy for each service ---------- */
const POLICY_SERVICES = ['airport', 'local', 'outstation'];
const policySchema = z.object({ toll: z.enum(['actuals', 'included']), parking: z.enum(['actuals', 'included']), permit: z.enum(['actuals', 'included']).default('actuals') });
r.get('/policies', wrap(async (_q, res) => {
  const rows = await query("SELECT service_code,config FROM pricing_rules WHERE rule_key='service_policy' AND is_active=1");
  ok(res, Object.fromEntries(POLICY_SERVICES.map((k) => {
    const c = rows.find((x) => x.service_code === k)?.config;
    return [k, { toll: 'actuals', parking: 'actuals', permit: 'actuals', ...(typeof c === 'string' ? JSON.parse(c) : c ?? {}) }];
  })));
}));
r.put('/policies/:service', requireRole('manager'), validate(policySchema), wrap(async (req, res) => {
  const k = req.params.service;
  if (!POLICY_SERVICES.includes(k)) throw new HttpError(404, 'Unknown service');
  const cfg = JSON.stringify(req.body), [ex] = await query("SELECT id FROM pricing_rules WHERE rule_key='service_policy' AND service_code=? LIMIT 1", [k]);
  if (ex) await query('UPDATE pricing_rules SET config=?, is_active=1 WHERE id=?', [cfg, ex.id]);
  else await query("INSERT INTO pricing_rules (rule_key,label,value_type,config,service_code,is_active) VALUES ('service_policy',?, 'json', ?, ?, 1)", [`Toll, parking and permit policy (${k})`, cfg, k]);
  ok(res, { saved: true });
}));

/* ---------- airport destination zones: the road distance from KIA picks the zone, each zone has a fixed fare per vehicle ---------- */
const bool = z.union([z.boolean(), z.number()]).transform((v) => +!!v);
r.get('/airport-zones', wrap(async (_q, res) => {
  const zones = await query('SELECT * FROM airport_zones ORDER BY max_km,id');
  const fares = await query('SELECT * FROM airport_zone_fares');
  ok(res, zones.map((z) => ({ ...z, fares: fares.filter((f) => f.zone_id === z.id) })));
}));
const zoneBody = z.object({ name: z.string().trim().min(2).max(120), max_km: z.number().min(1, 'Enter a distance of at least 1 km').max(600), is_active: bool.default(1) });
r.post('/airport-zones', validate(zoneBody), wrap(async (req, res) => {
  if ((await query('SELECT id FROM airport_zones WHERE name=?', [req.body.name])).length) throw new HttpError(409, 'A zone with this name already exists');
  const x = await query('INSERT INTO airport_zones (name,max_km,is_active) VALUES (?,?,?)', [req.body.name, req.body.max_km, req.body.is_active]);
  ok(res, { id: x.insertId }, 201);
}));
r.put('/airport-zones/:id', validate(zoneBody.partial().extend({ is_active: bool.optional() })), wrap(async (req, res) => {
  const b = req.body;
  if (b.name && (await query('SELECT id FROM airport_zones WHERE name=? AND id<>?', [b.name, req.params.id])).length) throw new HttpError(409, 'A zone with this name already exists');
  await query('UPDATE airport_zones SET name=COALESCE(?,name),max_km=COALESCE(?,max_km),is_active=COALESCE(?,is_active) WHERE id=?', [b.name ?? null, b.max_km ?? null, b.is_active ?? null, req.params.id]);
  ok(res, { updated: true });
}));
r.delete('/airport-zones/:id', wrap(async (req, res) => { await query('DELETE FROM airport_zones WHERE id=?', [req.params.id]); ok(res, { deleted: true }); }));
r.put('/airport-zones/:id/fares', validate(z.object({ fares: z.array(z.object({ vehicle_id: z.number().int(), pickup_fare: z.number().min(1, 'Enter a fare above 0').max(1000000), drop_fare: z.number().min(1).max(1000000).nullable().optional() })).max(50) })), wrap(async (req, res) => {
  const { fares } = req.body;
  if (new Set(fares.map((f) => f.vehicle_id)).size !== fares.length) throw new HttpError(400, 'A vehicle is listed twice');
  await tx(async (c) => {
    const [[zn]] = await c.query('SELECT id FROM airport_zones WHERE id=? FOR UPDATE', [req.params.id]);
    if (!zn) throw new HttpError(404, 'Zone not found');
    for (const f of fares) if (!(await c.query('SELECT id FROM vehicles WHERE id=?', [f.vehicle_id]))[0].length) throw new HttpError(404, 'Vehicle not found');
    await c.query('DELETE FROM airport_zone_fares WHERE zone_id=?', [zn.id]);
    for (const f of fares) await c.query('INSERT INTO airport_zone_fares (zone_id,vehicle_id,pickup_fare,drop_fare) VALUES (?,?,?,?)', [zn.id, f.vehicle_id, f.pickup_fare, f.drop_fare ?? null]);
  });
  ok(res, { saved: true });
}));

/* late-night airport surcharge: a flat amount when the airport time falls in the window */
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
r.get('/airport-night', wrap(async (_q, res) => {
  const x = await one("SELECT value,config,is_active FROM pricing_rules WHERE rule_key='airport_night_surcharge' LIMIT 1");
  const cfg = typeof x?.config === 'string' ? JSON.parse(x.config) : x?.config ?? {};
  ok(res, { amount: x ? Number(x.value) : 0, from: cfg.from || '22:00', to: cfg.to || '05:00', is_active: x ? !!x.is_active : false });
}));
r.put('/airport-night', validate(z.object({ amount: z.number().min(0).max(100000), from: hhmm, to: hhmm, is_active: bool.default(1) })), wrap(async (req, res) => {
  const b = req.body, cfg = JSON.stringify({ from: b.from, to: b.to }), on = b.amount > 0 ? b.is_active : 0;
  const [ex] = await query("SELECT id FROM pricing_rules WHERE rule_key='airport_night_surcharge' LIMIT 1");
  if (ex) await query('UPDATE pricing_rules SET value=?,config=?,is_active=? WHERE id=?', [b.amount, cfg, on, ex.id]);
  else await query("INSERT INTO pricing_rules (rule_key,label,value_type,value,config,service_code,is_active) VALUES ('airport_night_surcharge','Late-night airport surcharge','json',?,?,'airport',?)", [b.amount, cfg, on]);
  ok(res, { saved: true });
}));

/* ---------- corporate monthly contracts: the costs the calculator uses ---------- */
const corpCost = z.object({ per_km_cost: num, driver_monthly: num, other_monthly: num, overtime_per_hour: num, extra_km_rate: num, margin_percent: z.number().min(0).max(200), is_active: bool.default(1) });
r.get('/corporate-costs', wrap(async (_q, res) => {
  const vs = await query('SELECT id,name,seats FROM vehicles WHERE is_active=1 ORDER BY display_order,id');
  const cfg = await query('SELECT * FROM corporate_cost_config');
  ok(res, vs.map((v) => ({ ...v, cost: cfg.find((c) => c.vehicle_id === v.id) ?? null })));
}));
r.put('/corporate-costs/:vehicleId', validate(corpCost), wrap(async (req, res) => {
  const b = req.body;
  if (!(await query('SELECT id FROM vehicles WHERE id=?', [req.params.vehicleId])).length) throw new HttpError(404, 'Vehicle not found');
  if (b.is_active && !(b.per_km_cost > 0 || b.driver_monthly > 0 || b.other_monthly > 0)) throw new HttpError(400, 'Enter at least one cost (cost per km, driver cost or other monthly cost)');
  await query(`INSERT INTO corporate_cost_config (vehicle_id,per_km_cost,driver_monthly,other_monthly,overtime_per_hour,extra_km_rate,margin_percent,is_active) VALUES (?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE per_km_cost=VALUES(per_km_cost),driver_monthly=VALUES(driver_monthly),other_monthly=VALUES(other_monthly),overtime_per_hour=VALUES(overtime_per_hour),extra_km_rate=VALUES(extra_km_rate),margin_percent=VALUES(margin_percent),is_active=VALUES(is_active)`,
  [req.params.vehicleId, b.per_km_cost, b.driver_monthly, b.other_monthly, b.overtime_per_hour, b.extra_km_rate, b.margin_percent, b.is_active]);
  ok(res, { saved: true });
}));
r.delete('/corporate-costs/:vehicleId', wrap(async (req, res) => { await query('DELETE FROM corporate_cost_config WHERE vehicle_id=?', [req.params.vehicleId]); ok(res, { removed: true }); }));
r.post('/corporate/calculate', validate(z.object({
  vehicle_id: z.number().int(), vehicles: z.number().int().min(1).max(50).default(1), working_days: z.number().int().min(1).max(31), daily_km: z.number().min(0).max(2000),
  months: z.number().int().min(1).max(60).default(1), overtime_hours: z.number().min(0).max(500).default(0), extra_km: z.number().min(0).max(50000).default(0),
})), wrap(async (req, res) => {
  const b = req.body, cfg = await one('SELECT * FROM corporate_cost_config WHERE vehicle_id=? AND is_active=1', [b.vehicle_id]);
  if (!cfg) throw new HttpError(400, 'No contract costs are set for this vehicle yet. Set them in Corporate Pricing first.');
  const gst = await one("SELECT value FROM pricing_rules WHERE rule_key='gst_percent' AND is_active=1 AND (service_code IS NULL OR service_code='corporate') ORDER BY service_code IS NULL LIMIT 1");
  ok(res, calculateCorporateContract(cfg, { vehicles: b.vehicles, months: b.months, workingDays: b.working_days, dailyKm: b.daily_km, overtimeHours: b.overtime_hours, extraKm: b.extra_km }, { gstPercent: gst ? Number(gst.value) : 0 }));
}));

/* ---------- which vehicles have a price, and which are still missing one ---------- */
r.get('/summary', wrap(async (_q, res) => {
  const vehicles = await query('SELECT id,name,seats,allowed_services,pricing_category_id FROM vehicles WHERE is_active=1 ORDER BY display_order,id');
  const cats = await query('SELECT id,name,per_km_rate,is_active,approved_at FROM pricing_categories');
  const csp = await query('SELECT category_id,service_code,base_fare FROM category_service_pricing WHERE is_active=1 AND approved_at IS NOT NULL AND base_fare>0');
  const own = await query('SELECT vehicle_id,service_code,base_fare,per_km_rate,pricing_type FROM vehicle_pricing WHERE is_active=1 AND approved_at IS NOT NULL AND service_code IN (\'airport\',\'outstation\',\'wedding\')');
  const corp = await query('SELECT vehicle_id FROM corporate_cost_config WHERE is_active=1 AND (per_km_cost>0 OR driver_monthly>0 OR other_monthly>0)');
  const zoneFares = await query('SELECT f.vehicle_id FROM airport_zone_fares f JOIN airport_zones z ON z.id=f.zone_id WHERE z.is_active=1');
  const pkgs = await query('SELECT id FROM local_packages WHERE is_active=1');
  const lpp = await query('SELECT local_package_id,vehicle_id FROM local_package_prices');
  const lpc = await query('SELECT local_package_id,category_id FROM local_package_category_prices WHERE price>0');
  const offered = (v, svc) => !Array.isArray(v.allowed_services) || !v.allowed_services.length || v.allowed_services.includes(svc);
  const rows = vehicles.map((v) => {
    const cat = cats.find((c) => c.id === v.pricing_category_id);
    const status = (svc, ownOk, catOk) => (!offered(v, svc) ? 'not_offered' : ownOk ? 'vehicle' : catOk ? 'category' : 'missing');
    const wedding = status('wedding', own.some((o) => o.vehicle_id === v.id && o.service_code === 'wedding' && Number(o.base_fare) > 0), false);
    const corporate = !offered(v, 'corporate') ? 'not_offered' : corp.some((c) => c.vehicle_id === v.id) ? 'vehicle' : 'missing';
    const airport = status('airport', own.some((o) => o.vehicle_id === v.id && o.service_code === 'airport' && Number(o.base_fare) > 0) || zoneFares.some((z) => z.vehicle_id === v.id), csp.some((x) => x.category_id === v.pricing_category_id && x.service_code === 'airport'));
    const outstation = status('outstation', own.some((o) => o.vehicle_id === v.id && o.service_code === 'outstation' && Number(o.per_km_rate) > 0), !!cat && cat.is_active && cat.approved_at && Number(cat.per_km_rate) > 0);
    const priced = pkgs.filter((p) => lpp.some((x) => x.local_package_id === p.id && x.vehicle_id === v.id) || lpc.some((x) => x.local_package_id === p.id && x.category_id === v.pricing_category_id)).length;
    const local = !offered(v, 'local') ? 'not_offered' : !pkgs.length || priced === 0 ? 'missing' : priced < pkgs.length ? 'partial' : 'complete';
    return { id: v.id, name: v.name, seats: v.seats, category: cat ? { id: cat.id, name: cat.name } : null, airport, local, local_priced: priced, local_total: pkgs.length, outstation, corporate, wedding };
  });
  const upd = Object.fromEntries((await query('SELECT service_code,MAX(updated_at) u FROM vehicle_pricing WHERE service_code IS NOT NULL GROUP BY service_code')).map((x) => [x.service_code, x.u]));
  const mx = async (sql) => (await query(sql))[0]?.u ?? null;
  const latest = (...d) => d.filter(Boolean).sort().at(-1) ?? null;
  const [inactive] = await query('SELECT COUNT(*) n FROM local_packages WHERE is_active=0');
  const [pending] = await query('SELECT COUNT(*) n FROM vehicle_pricing WHERE approved_at IS NULL AND service_code IS NOT NULL');
  const cells = rows.flatMap((x) => [x.airport, x.local, x.outstation, x.corporate, x.wedding]);
  ok(res, {
    vehicles: rows,
    missing: rows.filter((x) => [x.airport, x.local, x.outstation, x.corporate, x.wedding].some((s) => s === 'missing' || s === 'partial')).length,
    overview: { configured: cells.filter((s) => ['vehicle', 'category', 'complete', 'partial'].includes(s)).length, missing: cells.filter((s) => s === 'missing' || s === 'partial').length, inactive_packages: inactive.n, pending: pending.n },
    updated: {
      airport: upd.airport ?? null, outstation: upd.outstation ?? null, wedding: upd.wedding ?? null, corporate: latest(upd.corporate, await mx('SELECT MAX(updated_at) u FROM corporate_cost_config')),
      local: latest(await mx('SELECT MAX(updated_at) u FROM local_packages'), await mx('SELECT MAX(updated_at) u FROM local_vehicle_extras')), taxes: await mx('SELECT MAX(updated_at) u FROM pricing_rules'),
    },
  });
}));

/* ---------- local rental: extra km / extra hour charge for each vehicle ---------- */
r.get('/local-extras', wrap(async (_q, res) => {
  const vs = await query('SELECT id,name,seats FROM vehicles WHERE is_active=1 ORDER BY display_order,id');
  const ex = await query('SELECT * FROM local_vehicle_extras');
  ok(res, vs.map((v) => ({ ...v, extra: ex.find((e) => e.vehicle_id === v.id) ?? null })));
}));
r.put('/local-extras/:vehicleId', validate(z.object({ extra_km_rate: num, extra_hour_rate: num }).refine((b) => b.extra_km_rate > 0 || b.extra_hour_rate > 0, 'Enter at least one charge')), wrap(async (req, res) => {
  if (!(await query('SELECT id FROM vehicles WHERE id=?', [req.params.vehicleId])).length) throw new HttpError(404, 'Vehicle not found');
  await query('INSERT INTO local_vehicle_extras (vehicle_id,extra_km_rate,extra_hour_rate) VALUES (?,?,?) ON DUPLICATE KEY UPDATE extra_km_rate=VALUES(extra_km_rate),extra_hour_rate=VALUES(extra_hour_rate)',
    [req.params.vehicleId, req.body.extra_km_rate, req.body.extra_hour_rate]);
  ok(res, { saved: true });
}));
r.delete('/local-extras/:vehicleId', wrap(async (req, res) => { await query('DELETE FROM local_vehicle_extras WHERE vehicle_id=?', [req.params.vehicleId]); ok(res, { removed: true }); }));

/* ---------- price preview: the REAL customer pricing engine, with the distance typed in by hand ---------- */
const previewSchema = z.object({
  service: z.enum(['airport', 'local', 'outstation', 'wedding', 'corporate']), vehicle_id: z.number().int(),
  km: z.number().min(0).max(5000).default(0), days: z.number().int().min(1).max(30).default(1), trip_type: z.enum(['one_way', 'round_trip']).default('one_way'),
  airport_direction: z.enum(['pickup', 'drop']).optional(), start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM').optional(), date: z.string().date().optional(),
  local_package_id: z.number().int().optional(), extra_km: z.number().min(0).max(2000).optional(), extra_hours: z.number().min(0).max(48).optional(), waiting_hours: z.number().min(0).max(24).optional(),
  decoration_level: z.enum(['none', 'basic', 'premium', 'custom']).optional(), event_hours: z.number().min(1).max(24).optional(), event_trips: z.number().int().min(1).max(100).optional(),
});
const plusDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
r.post('/preview', validate(previewSchema), wrap(async (req, res) => {
  const b = req.body;
  if (b.service === 'local' && !b.local_package_id) throw new HttpError(400, 'Choose a package');
  const start = b.date ?? new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA'); // a week ahead unless a date is chosen (peak-day charges depend on the date)
  const t = {
    service_code: b.service, trip_type: b.service === 'local' ? 'local' : b.trip_type, vehicle_ids: [b.vehicle_id], passengers: 1, start_date: start, return_date: b.days > 1 ? plusDays(start, b.days - 1) : undefined, stops: [],
    local_package_id: b.local_package_id, airport_direction: b.airport_direction, start_time: b.start_time, extra_km: b.extra_km, extra_hours: b.extra_hours, waiting_hours: b.waiting_hours,
    decoration_level: b.decoration_level, event_hours: b.event_hours, event_trips: b.event_trips,
  };
  const route = b.service === 'local' ? null : { totalKm: b.km, legs: [{ km: b.km, minutes: null }], approximate: false, polyline: null, provider: 'manual' };
  ok(res, { estimate: await estimateTrip(t, route ? { route } : {}), distance_entered_by_hand: b.service !== 'local' });
}));

// Approve every suggested (pending) price, optionally just for one service.
r.post('/approve', validate(z.object({ service_code: z.enum(SERVICES).optional() })), wrap(async (req, res) => {
  const sc = req.body.service_code;
  const x = await query(`UPDATE vehicle_pricing SET approved_at=NOW() WHERE approved_at IS NULL AND service_code IS NOT NULL${sc ? ' AND service_code=?' : ''}`, sc ? [sc] : []);
  const y = sc ? { affectedRows: 0 } : await query('UPDATE pricing_categories SET approved_at=NOW() WHERE approved_at IS NULL AND per_km_rate>0');
  ok(res, { approved: x.affectedRows + y.affectedRows });
}));

export default r;
