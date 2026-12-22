import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../config/db.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { upload, publicUrl } from '../middleware/upload.js';
import { insertRow, updateRow, deleteRow } from '../utils/sql.js';
import { uniqueSlug } from '../utils/slug.js';
import { wrap, ok, HttpError } from '../utils/http.js';

const COLS = ['name', 'slug', 'type', 'badge', 'phone', 'service_tags', 'seats', 'has_ac', 'has_recliner', 'has_charging', 'luggage_capacity', 'features', 'description', 'display_order', 'is_active'];
const bool = z.union([z.boolean(), z.number()]).transform((v) => +!!v);
const vehicleSchema = z.object({
  name: z.string().min(2), type: z.string().max(30).optional(), badge: z.string().max(60).optional(), phone: z.string().max(25).optional(), service_tags: z.array(z.string()).optional(), seats: z.number().int().min(1).max(60),
  has_ac: bool.optional(), has_recliner: bool.optional(), has_charging: bool.optional(),
  luggage_capacity: z.string().optional(), features: z.array(z.string()).optional(),
  description: z.string().optional(), display_order: z.number().int().optional(), is_active: bool.optional(),
});
const pricingSchema = z.object({
  service_code: z.enum(['airport', 'corporate', 'wedding', 'outstation', 'local']), // each service has its own rate; there is no "default for everything" any more
  per_km_rate: z.number().min(0), min_km_per_day: z.number().int().min(0).default(250),
  driver_allowance_per_day: z.number().min(0).default(0), night_allowance: z.number().min(0).default(0),
  extra_km_rate: z.number().min(0).default(0), waiting_charge_per_hour: z.number().min(0).default(0),
  extra_hour_rate: z.number().min(0).default(0), base_fare: z.number().min(0).default(0),
});

const r = Router();

r.get('/', wrap(async (_q, res) => {
  const v = await query('SELECT * FROM vehicles ORDER BY display_order, id');
  const imgs = await query('SELECT * FROM vehicle_images ORDER BY display_order, id');
  ok(res, v.map((x) => ({ ...x, images: imgs.filter((i) => i.vehicle_id === x.id) })));
}));

r.get('/:id', wrap(async (req, res) => {
  const v = await one('SELECT * FROM vehicles WHERE id=?', [req.params.id]);
  if (!v) throw new HttpError(404, 'Vehicle not found');
  ok(res, {
    ...v,
    images: await query('SELECT * FROM vehicle_images WHERE vehicle_id=? ORDER BY display_order,id', [v.id]),
    pricing: await query('SELECT * FROM vehicle_pricing WHERE vehicle_id=?', [v.id]),
    availability: await query('SELECT * FROM vehicle_availability WHERE vehicle_id=? ORDER BY start_date', [v.id]),
    bookings: await query(`SELECT b.id,b.reference,b.status,bv.start_date,bv.end_date,b.customer_name
      FROM booking_vehicles bv JOIN bookings b ON b.id=bv.booking_id WHERE bv.vehicle_id=? ORDER BY bv.start_date DESC LIMIT 100`, [v.id]),
  });
}));

r.post('/', requireRole('manager'), validate(vehicleSchema), wrap(async (req, res) => {
  const id = await insertRow('vehicles', { ...req.body, slug: await uniqueSlug('vehicles', req.body.name + '-' + req.body.seats) }, COLS, ['features', 'service_tags']);
  ok(res, { id }, 201);
}));

r.put('/:id', requireRole('manager'), validate(vehicleSchema.partial()), wrap(async (req, res) => {
  await updateRow('vehicles', req.params.id, req.body, COLS.filter((c) => c !== 'slug'), ['features', 'service_tags']);
  ok(res, { updated: true });
}));

r.delete('/:id', requireRole('super_admin'), wrap(async (req, res) => {
  const used = await one('SELECT 1 x FROM booking_vehicles WHERE vehicle_id=? LIMIT 1', [req.params.id]);
  if (used) throw new HttpError(409, 'Vehicle has bookings; deactivate it instead');
  await deleteRow('vehicles', req.params.id);
  ok(res, { deleted: true });
}));

// multiple images
r.post('/:id/images', requireRole('manager'), upload.array('images', 10), wrap(async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'No images uploaded');
  const [{ m }] = await query('SELECT COALESCE(MAX(display_order),0) m FROM vehicle_images WHERE vehicle_id=?', [req.params.id]);
  let o = m;
  for (const f of req.files) await query('INSERT INTO vehicle_images (vehicle_id,url,display_order) VALUES (?,?,?)', [req.params.id, publicUrl(f), ++o]);
  ok(res, { uploaded: req.files.length }, 201);
}));
r.delete('/:id/images/:imageId', requireRole('manager'), wrap(async (req, res) => {
  await query('DELETE FROM vehicle_images WHERE id=? AND vehicle_id=?', [req.params.imageId, req.params.id]);
  ok(res, { deleted: true });
}));

// pricing — only manager+ may change prices
r.put('/:id/pricing', requireRole('manager'), validate(pricingSchema), wrap(async (req, res) => {
  const b = req.body, sc = b.service_code;
  await query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,per_km_rate,min_km_per_day,driver_allowance_per_day,night_allowance,extra_km_rate,waiting_charge_per_hour,extra_hour_rate,base_fare)
    VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE per_km_rate=VALUES(per_km_rate),min_km_per_day=VALUES(min_km_per_day),
    driver_allowance_per_day=VALUES(driver_allowance_per_day),night_allowance=VALUES(night_allowance),extra_km_rate=VALUES(extra_km_rate),
    waiting_charge_per_hour=VALUES(waiting_charge_per_hour),extra_hour_rate=VALUES(extra_hour_rate),base_fare=VALUES(base_fare)`,
  [req.params.id, sc, b.per_km_rate, b.min_km_per_day, b.driver_allowance_per_day, b.night_allowance, b.extra_km_rate, b.waiting_charge_per_hour, b.extra_hour_rate, b.base_fare]);
  ok(res, { saved: true });
}));

r.delete('/:id/pricing/:pricingId', requireRole('manager'), wrap(async (req, res) => {
  await query('DELETE FROM vehicle_pricing WHERE id=? AND vehicle_id=?', [req.params.pricingId, req.params.id]);
  ok(res, { deleted: true });
}));

// block for maintenance / other
r.post('/:id/block', requireRole('manager'), validate(z.object({
  start_date: z.string().date(), end_date: z.string().date(),
  reason: z.enum(['maintenance', 'blocked', 'other']).default('blocked'), note: z.string().max(255).optional(),
}).refine((d) => d.end_date >= d.start_date, { message: 'end_date must be on/after start_date', path: ['end_date'] })), wrap(async (req, res) => {
  const b = req.body;
  const x = await query('INSERT INTO vehicle_availability (vehicle_id,start_date,end_date,reason,note,created_by) VALUES (?,?,?,?,?,?)',
    [req.params.id, b.start_date, b.end_date, b.reason, b.note ?? null, req.admin.id]);
  ok(res, { id: x.insertId }, 201);
}));
r.delete('/:id/block/:blockId', requireRole('manager'), wrap(async (req, res) => {
  await query('DELETE FROM vehicle_availability WHERE id=? AND vehicle_id=?', [req.params.blockId, req.params.id]);
  ok(res, { deleted: true });
}));

export default r;
