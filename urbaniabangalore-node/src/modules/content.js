// Admin CRUD for destinations, places, tour packages (+ days/stops), services, settings
import { Router } from 'express';
import { z } from 'zod';
import { query, one, tx } from '../config/db.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { upload, publicUrl } from '../middleware/upload.js';
import { insertRow, updateRow, deleteRow } from '../utils/sql.js';
import { uniqueSlug } from '../utils/slug.js';
import { wrap, ok, HttpError, json } from '../utils/http.js';

const r = Router();
const bool = z.union([z.boolean(), z.number()]).transform((v) => +!!v);
const status = z.enum(['draft', 'published']);
const str = z.string().trim();

/* ---------------- Destinations ---------------- */
const DEST = ['name', 'slug', 'state', 'country', 'short_description', 'description', 'cover_image', 'starting_location', 'latitude', 'longitude',
  'distance_km', 'travel_time', 'recommended_duration', 'best_season', 'seo_title', 'seo_description', 'status'];
const destSchema = z.object({
  name: str.min(2), state: str.optional(), country: str.default('India'), short_description: str.max(500).optional(),
  description: str.optional(), cover_image: str.optional(), starting_location: str.optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(), longitude: z.number().min(-180).max(180).nullable().optional(),
  distance_km: z.number().int().min(0).nullable().optional(), travel_time: str.optional(), recommended_duration: str.optional(),
  best_season: str.optional(), seo_title: str.max(200).optional(), seo_description: str.max(400).optional(), status: status.default('draft'),
});

r.get('/destinations', wrap(async (_q, res) => ok(res, await query('SELECT * FROM destinations ORDER BY name'))));
r.get('/destinations/:id', wrap(async (req, res) => {
  const d = await one('SELECT * FROM destinations WHERE id=?', [req.params.id]);
  if (!d) throw new HttpError(404, 'Destination not found');
  ok(res, { ...d, gallery: await query('SELECT * FROM destination_images WHERE destination_id=? ORDER BY display_order,id', [d.id]) });
}));
r.post('/destinations', requireRole('manager'), validate(destSchema), wrap(async (req, res) => {
  const id = await insertRow('destinations', { ...req.body, slug: await uniqueSlug('destinations', req.body.name) }, DEST);
  ok(res, { id }, 201);
}));
r.put('/destinations/:id', requireRole('manager'), validate(destSchema.partial()), wrap(async (req, res) => {
  await updateRow('destinations', req.params.id, req.body, DEST.filter((c) => c !== 'slug'));
  ok(res, { updated: true });
}));
r.delete('/destinations/:id', requireRole('super_admin'), wrap(async (req, res) => { await deleteRow('destinations', req.params.id); ok(res, { deleted: true }); }));
r.post('/destinations/:id/cover', requireRole('manager'), upload.single('image'), wrap(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No image');
  await updateRow('destinations', req.params.id, { cover_image: publicUrl(req.file) }, ['cover_image']);
  ok(res, { url: publicUrl(req.file) });
}));
r.post('/destinations/:id/gallery', requireRole('manager'), upload.array('images', 10), wrap(async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'No images');
  for (const [i, f] of req.files.entries()) await query('INSERT INTO destination_images (destination_id,url,display_order) VALUES (?,?,?)', [req.params.id, publicUrl(f), i]);
  ok(res, { uploaded: req.files.length }, 201);
}));
r.delete('/destinations/:id/gallery/:imageId', requireRole('manager'), wrap(async (req, res) => {
  await query('DELETE FROM destination_images WHERE id=? AND destination_id=?', [req.params.imageId, req.params.id]); ok(res, { deleted: true });
}));

/* ---------------- Places to visit ---------------- */
const PLACE = ['destination_id', 'name', 'description', 'photos', 'maps_url', 'latitude', 'longitude', 'address', 'opening_time', 'closing_time',
  'visit_duration_minutes', 'entry_fee_info', 'display_order', 'is_active'];
const placeSchema = z.object({
  destination_id: z.number().int(), name: str.min(2), description: str.optional(), photos: z.array(z.string()).optional(),
  maps_url: str.url().optional(), latitude: z.number().nullable().optional(), longitude: z.number().nullable().optional(), address: str.optional(),
  opening_time: str.optional(), closing_time: str.optional(), visit_duration_minutes: z.number().int().min(0).nullable().optional(),
  entry_fee_info: str.optional(), display_order: z.number().int().optional(), is_active: bool.default(1),
});
r.get('/places', wrap(async (req, res) => {
  const d = req.query.destination_id;
  ok(res, await query(`SELECT p.*, d.name destination_name FROM places_to_visit p JOIN destinations d ON d.id=p.destination_id ${d ? 'WHERE p.destination_id=?' : ''} ORDER BY p.destination_id, p.display_order, p.id`, d ? [d] : []));
}));
r.post('/places', requireRole('manager'), validate(placeSchema), wrap(async (req, res) => ok(res, { id: await insertRow('places_to_visit', req.body, PLACE, ['photos']) }, 201)));
r.put('/places/:id', requireRole('manager'), validate(placeSchema.partial()), wrap(async (req, res) => { await updateRow('places_to_visit', req.params.id, req.body, PLACE, ['photos']); ok(res, { updated: true }); }));
r.delete('/places/:id', requireRole('manager'), wrap(async (req, res) => { await deleteRow('places_to_visit', req.params.id); ok(res, { deleted: true }); }));
r.put('/places-reorder', requireRole('manager'), validate(z.object({ ids: z.array(z.number().int()).min(1) })), wrap(async (req, res) => {
  await tx(async (c) => { for (const [i, id] of req.body.ids.entries()) await c.query('UPDATE places_to_visit SET display_order=? WHERE id=?', [i, id]); });
  ok(res, { reordered: true });
}));
r.post('/places/:id/photos', requireRole('manager'), upload.array('images', 10), wrap(async (req, res) => {
  const p = await one('SELECT photos FROM places_to_visit WHERE id=?', [req.params.id]);
  if (!p) throw new HttpError(404, 'Place not found');
  const photos = [...json(p.photos, []), ...req.files.map(publicUrl)];
  await query('UPDATE places_to_visit SET photos=? WHERE id=?', [JSON.stringify(photos), req.params.id]);
  ok(res, { photos });
}));

/* ---------------- Tour packages ---------------- */
const PKG = ['destination_id', 'name', 'slug', 'description', 'cover_image', 'gallery', 'duration_days', 'duration_nights', 'starting_location',
  'final_drop_location', 'estimated_km', 'estimated_travel_time', 'inclusions', 'exclusions', 'valid_from', 'valid_to', 'status'];
const pkgSchema = z.object({
  destination_id: z.number().int(), name: str.min(3), description: str.optional(), cover_image: str.optional(), gallery: z.array(z.string()).optional(),
  duration_days: z.number().int().min(1).max(30), duration_nights: z.number().int().min(0).max(30).default(0),
  starting_location: str.default('Bangalore'), final_drop_location: str.nullable().optional(),
  estimated_km: z.number().int().min(0).nullable().optional(), estimated_travel_time: str.optional(),
  inclusions: z.array(z.string()).optional(), exclusions: z.array(z.string()).optional(),
  valid_from: z.string().date().nullable().optional(), valid_to: z.string().date().nullable().optional(), status: status.default('draft'),
  vehicles: z.array(z.object({ vehicle_id: z.number().int(), price: z.number().min(0).nullable().optional() })).optional(),
  days: z.array(z.object({
    day_number: z.number().int().min(1), title: str.optional(), description: str.optional(), overnight_location: str.optional(),
    stops: z.array(z.object({ place_id: z.number().int().nullable().optional(), label: str.optional() })).default([]),
  })).optional(),
});

async function saveChildren(c, id, b) {
  if (b.vehicles) {
    await c.query('DELETE FROM tour_package_vehicles WHERE package_id=?', [id]);
    for (const v of b.vehicles) await c.query('INSERT INTO tour_package_vehicles (package_id,vehicle_id,price) VALUES (?,?,?)', [id, v.vehicle_id, v.price ?? null]);
  }
  if (b.days) {
    await c.query('DELETE FROM tour_package_days WHERE package_id=?', [id]); // cascades to stops
    for (const d of b.days) {
      const [x] = await c.query('INSERT INTO tour_package_days (package_id,day_number,title,description,overnight_location) VALUES (?,?,?,?,?)',
        [id, d.day_number, d.title ?? null, d.description ?? null, d.overnight_location ?? null]);
      for (const [i, s] of d.stops.entries()) await c.query('INSERT INTO tour_package_stops (day_id,place_id,label,stop_order) VALUES (?,?,?,?)', [x.insertId, s.place_id ?? null, s.label ?? null, i]);
    }
  }
}
const cols = (b) => { const o = { ...b }; delete o.vehicles; delete o.days; return o; };

r.get('/packages', wrap(async (_q, res) => ok(res, await query(`SELECT t.*, d.name destination_name FROM tour_packages t JOIN destinations d ON d.id=t.destination_id ORDER BY t.id DESC`))));
r.get('/packages/:id', wrap(async (req, res) => {
  const p = await one('SELECT * FROM tour_packages WHERE id=?', [req.params.id]);
  if (!p) throw new HttpError(404, 'Package not found');
  const days = await query('SELECT * FROM tour_package_days WHERE package_id=? ORDER BY day_number', [p.id]);
  for (const d of days) d.stops = await query(`SELECT s.id,s.place_id,s.label,p.name place_name FROM tour_package_stops s LEFT JOIN places_to_visit p ON p.id=s.place_id WHERE s.day_id=? ORDER BY s.stop_order`, [d.id]);
  ok(res, { ...p, days, vehicles: await query('SELECT * FROM tour_package_vehicles WHERE package_id=?', [p.id]) });
}));
r.post('/packages', requireRole('manager'), validate(pkgSchema), wrap(async (req, res) => {
  const id = await tx(async (c) => {
    const slug = await uniqueSlug('tour_packages', req.body.name);
    const o = cols({ ...req.body, slug });
    const keys = PKG.filter((k) => o[k] !== undefined);
    const [x] = await c.query(`INSERT INTO tour_packages (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
      keys.map((k) => (['gallery', 'inclusions', 'exclusions'].includes(k) ? JSON.stringify(o[k]) : o[k])));
    await saveChildren(c, x.insertId, req.body);
    return x.insertId;
  });
  ok(res, { id }, 201);
}));
r.put('/packages/:id', requireRole('manager'), validate(pkgSchema.partial()), wrap(async (req, res) => {
  await tx(async (c) => {
    const o = cols(req.body);
    const keys = PKG.filter((k) => k !== 'slug' && o[k] !== undefined);
    if (keys.length) await c.query(`UPDATE tour_packages SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`,
      [...keys.map((k) => (['gallery', 'inclusions', 'exclusions'].includes(k) ? JSON.stringify(o[k]) : o[k])), req.params.id]);
    await saveChildren(c, req.params.id, req.body);
  });
  ok(res, { updated: true });
}));
r.delete('/packages/:id', requireRole('manager'), wrap(async (req, res) => { await deleteRow('tour_packages', req.params.id); ok(res, { deleted: true }); }));

/* ---------------- Services ---------------- */
r.get('/services', wrap(async (_q, res) => ok(res, await query('SELECT * FROM services ORDER BY display_order'))));
r.put('/services/:id', requireRole('manager'), validate(z.object({
  title: str.min(2).optional(), description: str.optional(), icon: str.max(30).optional(), image_url: str.optional(), form_options: z.record(z.string(), z.any()).nullable().optional(),
  display_order: z.number().int().optional(), is_active: bool.optional(),
})), wrap(async (req, res) => {
  await updateRow('services', req.params.id, req.body, ['title', 'description', 'icon', 'image_url', 'form_options', 'display_order', 'is_active'], ['form_options']);
  ok(res, { updated: true });
}));

/* ---------------- Website settings ---------------- */
r.get('/settings', wrap(async (_q, res) => ok(res, Object.fromEntries((await query('SELECT `key`,value FROM site_settings')).map((s) => [s.key, s.value])))));
r.put('/settings', requireRole('manager'), validate(z.record(z.string(), z.string().max(5000))), wrap(async (req, res) => {
  for (const [k, v] of Object.entries(req.body)) await query('INSERT INTO site_settings (`key`,value) VALUES (?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [k, v]);
  ok(res, { saved: true });
}));

/* ---------------- FAQs & reviews (homepage / contact content) ---------------- */
const simple = (path, table, schema, cols) => {
  r.get(path, wrap(async (_q, res) => ok(res, await query(`SELECT * FROM ${table} ORDER BY display_order,id`))));
  r.post(path, requireRole('manager'), validate(schema), wrap(async (req, res) => ok(res, { id: await insertRow(table, req.body, cols) }, 201)));
  r.put(path + '/:id', requireRole('manager'), validate(schema.partial()), wrap(async (req, res) => { await updateRow(table, req.params.id, req.body, cols); ok(res, { updated: true }); }));
  r.delete(path + '/:id', requireRole('manager'), wrap(async (req, res) => { await deleteRow(table, req.params.id); ok(res, { deleted: true }); }));
};
simple('/faqs', 'faqs', z.object({ question: str.min(3).max(300), answer: str.min(2), display_order: z.number().int().optional(), is_active: bool.optional() }),
  ['question', 'answer', 'display_order', 'is_active']);
simple('/reviews', 'reviews', z.object({ initials: str.min(1).max(5), name: str.min(2).max(120), trip: str.max(150).optional(), text: str.min(5), display_order: z.number().int().optional(), is_active: bool.optional() }),
  ['initials', 'name', 'trip', 'text', 'display_order', 'is_active']);

export default r;
