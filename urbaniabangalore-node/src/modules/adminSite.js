// Admin endpoints shaped exactly like the cards the React admin screens edit
// (vehicles, destinations/"places", services). Mounted at /api/admin/site and always behind requireAdmin.
import { Router } from 'express';
import { z } from 'zod';
import { query, one, tx } from '../config/db.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { upload, publicUrl } from '../middleware/upload.js';
import { uniqueSlug } from '../utils/slug.js';
import { wrap, ok, HttpError, json } from '../utils/http.js';
import slugify from 'slugify';

const r = Router();
const str = z.string().trim();
const manager = requireRole('manager');

/* ---------- image upload (returns a URL the card then stores) ---------- */
r.post('/uploads', manager, upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No image uploaded');
  ok(res, { url: publicUrl(req.file) }, 201);
}));

/* ---------- vehicles ---------- */
const vehicleCard = (v, imgs, cats = []) => ({
  pricing_category_id: v.pricing_category_id ?? null,
  pricing_category: cats.find((c) => c.id === v.pricing_category_id) ?? null,
  id: v.id, name: v.name, type: v.type || '', seats: v.seats, phone: v.phone || '', description: v.description || '',
  badge: v.badge || '', images: imgs.filter((i) => i.vehicle_id === v.id).map((i) => i.url),
  services: json(v.service_tags, []), status: v.is_active ? 'ACTIVE' : 'INACTIVE',
});
const vehicleSchema = z.object({
  name: str.min(2).max(150), type: str.max(30).optional().default(''), seats: z.number().int().min(1).max(60),
  phone: str.max(25).optional().default(''), description: str.max(2000).optional().default(''), badge: str.max(60).optional().default(''),
  images: z.array(z.string().min(1).max(500)).max(20).default([]), services: z.array(str.max(80)).max(20).default([]),
  pricing_category_id: z.number({ error: 'Choose a pricing category' }).int().positive(),
});
const checkCategory = async (c, id) => {
  const [rows] = await c.query('SELECT id FROM pricing_categories WHERE id=?', [id]);
  if (!rows.length) throw new HttpError(400, 'Choose a pricing category');
};
const setImages = async (c, id, urls) => {
  await c.query('DELETE FROM vehicle_images WHERE vehicle_id=?', [id]);
  for (const [i, url] of urls.entries()) await c.query('INSERT INTO vehicle_images (vehicle_id,url,display_order) VALUES (?,?,?)', [id, url, i]);
};

r.get('/vehicles', wrap(async (_q, res) => {
  const v = await query('SELECT * FROM vehicles ORDER BY display_order,id');
  const imgs = await query('SELECT vehicle_id,url FROM vehicle_images ORDER BY display_order,id');
  const cats = await query('SELECT id,name,per_km_rate,is_active,approved_at FROM pricing_categories');
  ok(res, v.map((x) => vehicleCard(x, imgs, cats)));
}));
r.post('/vehicles', manager, validate(vehicleSchema), wrap(async (req, res) => {
  const b = req.body;
  const id = await tx(async (c) => {
    await checkCategory(c, b.pricing_category_id);
    const slug = await uniqueSlug('vehicles', `${b.name}-${b.seats}`);
    const [[{ m }]] = await c.query('SELECT COALESCE(MAX(display_order),0)+1 m FROM vehicles');
    const [x] = await c.query(`INSERT INTO vehicles (name,slug,type,badge,phone,seats,has_ac,has_recliner,has_charging,description,service_tags,display_order,pricing_category_id)
      VALUES (?,?,?,?,?,?,1,?,1,?,?,?,?)`,
    [b.name, slug, b.type, b.badge, b.phone, b.seats, /recliner/i.test(b.name) ? 1 : 0, b.description, JSON.stringify(b.services), m, b.pricing_category_id]);
    await setImages(c, x.insertId, b.images);
    return x.insertId;
  });
  ok(res, { id }, 201);
}));
r.put('/vehicles/:id', manager, validate(vehicleSchema), wrap(async (req, res) => {
  const b = req.body;
  await tx(async (c) => {
    await checkCategory(c, b.pricing_category_id);
    const [x] = await c.query('UPDATE vehicles SET name=?,type=?,badge=?,phone=?,seats=?,description=?,service_tags=?,pricing_category_id=? WHERE id=?',
      [b.name, b.type, b.badge, b.phone, b.seats, b.description, JSON.stringify(b.services), b.pricing_category_id, req.params.id]);
    if (!x.affectedRows) throw new HttpError(404, 'Vehicle not found');
    await setImages(c, req.params.id, b.images);
  });
  ok(res, { updated: true });
}));
r.patch('/vehicles/:id/active', manager, validate(z.object({ active: z.boolean() })), wrap(async (req, res) => {
  await query('UPDATE vehicles SET is_active=? WHERE id=?', [+req.body.active, req.params.id]); ok(res, { updated: true });
}));
r.delete('/vehicles/:id', manager, wrap(async (req, res) => {
  if (await one('SELECT 1 x FROM booking_vehicles WHERE vehicle_id=? LIMIT 1', [req.params.id]))
    throw new HttpError(409, 'This vehicle has bookings, so it cannot be deleted. Deactivate it instead.');
  const x = await query('DELETE FROM vehicles WHERE id=?', [req.params.id]);
  if (!x.affectedRows) throw new HttpError(404, 'Vehicle not found');
  ok(res, { deleted: true });
}));

/* ---------- destinations ("places" cards) ---------- */
const distanceText = (d) => [d.distance_km != null && `${d.distance_km} km`, d.travel_time].filter(Boolean).join(' · ');
function parseDistance(text = '') {
  const t = text.trim();
  if (!t) return { km: null, time: null };
  const m = t.match(/(\d[\d,]*)\s*km/i);
  const km = m ? parseInt(m[1].replace(/,/g, ''), 10) : null;
  const time = t.replace(/(\d[\d,]*)\s*km/i, '').replace(/^[\s·,|\-–]+|[\s·,|\-–]+$/g, '').trim();
  return { km, time: time || null };
}
const placeCard = (d, names) => ({
  id: d.id, name: d.name, distance: distanceText(d), image: d.cover_image || '', description: d.short_description || '',
  highlights: names.filter((n) => n.destination_id === d.id).map((n) => n.name), status: d.status === 'published' ? 'ACTIVE' : 'INACTIVE',
});
const placeSchema = z.object({
  name: str.min(2).max(150), distance: str.max(120).optional().default(''), description: str.max(2000).optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'), image: z.string().max(500).optional().default(''),
  highlights: z.array(str.min(1).max(150)).max(30).default([]),
});
async function syncHighlights(c, destId, names) {
  const [rows] = await c.query('SELECT id,name FROM places_to_visit WHERE destination_id=?', [destId]);
  const want = [...new Map(names.map((n) => [n.toLowerCase(), n])).values()];
  const keep = new Set(want.map((n) => n.toLowerCase()));
  for (const row of rows) if (!keep.has(row.name.toLowerCase())) await c.query('DELETE FROM places_to_visit WHERE id=?', [row.id]);
  const have = new Map(rows.map((x) => [x.name.toLowerCase(), x.id]));
  for (const [i, n] of want.entries()) {
    if (have.has(n.toLowerCase())) await c.query('UPDATE places_to_visit SET display_order=? WHERE id=?', [i, have.get(n.toLowerCase())]);
    else await c.query('INSERT INTO places_to_visit (destination_id,name,display_order) VALUES (?,?,?)', [destId, n, i]);
  }
}
r.get('/places', wrap(async (_q, res) => {
  const d = await query('SELECT * FROM destinations ORDER BY name');
  const names = await query('SELECT destination_id,name FROM places_to_visit WHERE is_active=1 ORDER BY display_order,id');
  ok(res, d.map((x) => placeCard(x, names)));
}));
r.post('/places', manager, validate(placeSchema), wrap(async (req, res) => {
  const b = req.body, { km, time } = parseDistance(b.distance);
  const id = await tx(async (c) => {
    const slug = await uniqueSlug('destinations', b.name);
    const [x] = await c.query('INSERT INTO destinations (name,slug,short_description,description,cover_image,distance_km,travel_time,status) VALUES (?,?,?,?,?,?,?,?)',
      [b.name, slug, b.description, b.description, b.image || null, km, time, b.status === 'ACTIVE' ? 'published' : 'draft']);
    await syncHighlights(c, x.insertId, b.highlights);
    return x.insertId;
  });
  ok(res, { id }, 201);
}));
r.put('/places/:id', manager, validate(placeSchema), wrap(async (req, res) => {
  const b = req.body, { km, time } = parseDistance(b.distance);
  await tx(async (c) => {
    const [[old]] = await c.query('SELECT short_description,description FROM destinations WHERE id=?', [req.params.id]);
    if (!old) throw new HttpError(404, 'Destination not found');
    // keep a separately-written long description unless it was just a copy of the short one
    const longDesc = !old.description || old.description === old.short_description ? b.description : old.description;
    await c.query('UPDATE destinations SET name=?,short_description=?,description=?,cover_image=?,distance_km=?,travel_time=?,status=? WHERE id=?',
      [b.name, b.description, longDesc, b.image || null, km, time, b.status === 'ACTIVE' ? 'published' : 'draft', req.params.id]);
    await syncHighlights(c, req.params.id, b.highlights);
  });
  ok(res, { updated: true });
}));
r.delete('/places/:id', manager, wrap(async (req, res) => {
  const n = await one('SELECT COUNT(*) n FROM tour_packages WHERE destination_id=?', [req.params.id]);
  if (n.n) throw new HttpError(409, `This destination has ${n.n} tour package(s). Delete or move them first, or set the destination to Inactive.`);
  const x = await query('DELETE FROM destinations WHERE id=?', [req.params.id]);
  if (!x.affectedRows) throw new HttpError(404, 'Destination not found');
  ok(res, { deleted: true });
}));

/* ---------- services ---------- */
const serviceCard = (s) => ({ id: s.id, title: s.title, description: s.description || '', icon: s.icon || 'Route', status: s.is_active ? 'ACTIVE' : 'INACTIVE' });
const serviceSchema = z.object({ title: str.min(2).max(150), description: str.max(1000).optional().default(''), icon: str.max(30).optional().default('Route') });
r.get('/services', wrap(async (_q, res) => ok(res, (await query('SELECT * FROM services ORDER BY display_order,id')).map(serviceCard))));
r.post('/services', manager, validate(serviceSchema), wrap(async (req, res) => {
  const b = req.body;
  let base = slugify(b.title, { lower: true, strict: true }) || 'service', code = base, n = 1;
  while (await one('SELECT id FROM services WHERE code=?', [code])) code = `${base}-${++n}`;
  const { m } = await one('SELECT COALESCE(MAX(display_order),0)+1 m FROM services');
  const x = await query('INSERT INTO services (code,title,description,icon,display_order) VALUES (?,?,?,?,?)', [code, b.title, b.description, b.icon, m]);
  ok(res, { id: x.insertId }, 201);
}));
r.put('/services/:id', manager, validate(serviceSchema), wrap(async (req, res) => {
  const b = req.body;
  const x = await query('UPDATE services SET title=?,description=?,icon=? WHERE id=?', [b.title, b.description, b.icon, req.params.id]);
  if (!x.affectedRows) throw new HttpError(404, 'Service not found');
  ok(res, { updated: true });
}));
r.delete('/services/:id', manager, wrap(async (req, res) => {
  const x = await query('DELETE FROM services WHERE id=?', [req.params.id]);
  if (!x.affectedRows) throw new HttpError(404, 'Service not found');
  ok(res, { deleted: true });
}));

export default r;
