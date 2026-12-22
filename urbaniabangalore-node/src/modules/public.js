// Public read-only endpoints. Everything respects publish/active flags so admin changes appear automatically.
import { Router } from 'express';
import { query, one } from '../config/db.js';
import { wrap, ok, HttpError, json } from '../utils/http.js';

const r = Router();
const pubSettings = ['site_name', 'phone', 'whatsapp', 'email', 'address', 'about', 'terms', 'cancellation_policy', 'airport_waiting_rule'];

r.get('/services', wrap(async (_q, res) => ok(res, await query('SELECT id,code,title,description,icon,image_url,form_options FROM services WHERE is_active=1 ORDER BY display_order'))));

r.get('/faqs', wrap(async (_q, res) => ok(res, await query('SELECT id,question,answer FROM faqs WHERE is_active=1 ORDER BY display_order,id'))));
r.get('/reviews', wrap(async (_q, res) => ok(res, await query('SELECT id,initials,name,trip,text FROM reviews WHERE is_active=1 ORDER BY display_order,id'))));

// Same shape the existing frontend uses for its "places" cards, built from published destinations
r.get('/places', wrap(async (_q, res) => {
  const d = await query("SELECT id,name,slug,state,latitude,longitude,short_description,cover_image,distance_km,travel_time FROM destinations WHERE status='published' ORDER BY name");
  const pl = await query('SELECT destination_id,name FROM places_to_visit WHERE is_active=1 ORDER BY display_order,id');
  ok(res, d.map((x) => ({
    id: x.id, name: x.name, slug: x.slug, state: x.state, lat: x.latitude, lng: x.longitude,
    distance: [x.distance_km && `${x.distance_km} km`, x.travel_time].filter(Boolean).join(' · '),
    image: x.cover_image, description: x.short_description,
    highlights: pl.filter((p) => p.destination_id === x.id).map((p) => p.name), status: 'Active',
  })));
}));

r.get('/vehicles', wrap(async (req, res) => {
  const pax = Number(req.query.passengers) || 0;
  const v = await query('SELECT * FROM vehicles WHERE is_active=1 AND seats>=? ORDER BY seats, display_order', [pax]);
  const imgs = await query('SELECT vehicle_id,url FROM vehicle_images ORDER BY display_order,id');
  ok(res, v.map((x) => ({ ...x, services: json(x.service_tags, []), images: imgs.filter((i) => i.vehicle_id === x.id).map((i) => i.url) })));
}));

r.get('/destinations', wrap(async (_q, res) => ok(res, await query(
  `SELECT id,name,slug,state,short_description,cover_image,distance_km,travel_time,recommended_duration,best_season
   FROM destinations WHERE status='published' ORDER BY name`))));

r.get('/destinations/:slug', wrap(async (req, res) => {
  const d = await one("SELECT * FROM destinations WHERE slug=? AND status='published'", [req.params.slug]);
  if (!d) throw new HttpError(404, 'Destination not found');
  ok(res, {
    ...d,
    gallery: (await query('SELECT url FROM destination_images WHERE destination_id=? ORDER BY display_order,id', [d.id])).map((i) => i.url),
    places: (await query('SELECT id,name,description,photos,maps_url,address,opening_time,closing_time,visit_duration_minutes,entry_fee_info FROM places_to_visit WHERE destination_id=? AND is_active=1 ORDER BY display_order,id', [d.id]))
      .map((p) => ({ ...p, photos: json(p.photos, []) })),
    packages: await query(`SELECT id,name,slug,cover_image,duration_days,duration_nights,estimated_km FROM tour_packages
      WHERE destination_id=? AND status='published' AND (valid_to IS NULL OR valid_to>=CURDATE()) ORDER BY duration_days`, [d.id]),
  });
}));

r.get('/tour-packages', wrap(async (req, res) => {
  const w = ["t.status='published'", '(t.valid_to IS NULL OR t.valid_to>=CURDATE())'], p = [];
  if (req.query.destination) { w.push('d.slug=?'); p.push(req.query.destination); }
  const rows = await query(`SELECT t.id,t.name,t.slug,t.description,t.cover_image,t.duration_days,t.duration_nights,t.starting_location,t.estimated_km,
      d.name destination_name,d.slug destination_slug FROM tour_packages t JOIN destinations d ON d.id=t.destination_id AND d.status='published'
      WHERE ${w.join(' AND ')} ORDER BY d.name,t.duration_days`, p);
  ok(res, rows);
}));

r.get('/tour-packages/:id', wrap(async (req, res) => {
  const col = /^\d+$/.test(req.params.id) ? 'id' : 'slug';
  const t = await one(`SELECT * FROM tour_packages WHERE ${col}=? AND status='published' AND (valid_to IS NULL OR valid_to>=CURDATE())`, [req.params.id]);
  if (!t) throw new HttpError(404, 'Package not found');
  const days = await query('SELECT id,day_number,title,description,overnight_location FROM tour_package_days WHERE package_id=? ORDER BY day_number', [t.id]);
  for (const d of days) d.stops = await query(`SELECT s.label, p.id place_id, p.name place_name FROM tour_package_stops s LEFT JOIN places_to_visit p ON p.id=s.place_id WHERE s.day_id=? ORDER BY s.stop_order`, [d.id]);
  const j = (v) => json(v, []);
  ok(res, { ...t, gallery: j(t.gallery), inclusions: j(t.inclusions), exclusions: j(t.exclusions), days,
    vehicles: await query(`SELECT v.id,v.name,v.seats,tv.price FROM tour_package_vehicles tv JOIN vehicles v ON v.id=tv.vehicle_id AND v.is_active=1 WHERE tv.package_id=?`, [t.id]) });
}));

r.get('/local-packages', wrap(async (_q, res) => {
  const lp = await query('SELECT id,name,hours,included_km,extra_km_rate,extra_hour_rate,service_area,start_policy FROM local_packages WHERE is_active=1 ORDER BY hours');
  const pr = [
    ...(await query('SELECT p.* FROM local_package_prices p JOIN vehicles v ON v.id=p.vehicle_id WHERE v.pricing_category_id IS NULL')),
    ...(await query('SELECT cp.local_package_id, v.id AS vehicle_id, cp.price FROM local_package_category_prices cp JOIN vehicles v ON v.pricing_category_id=cp.category_id AND v.is_active=1')),
  ];
  ok(res, lp.map((x) => ({ ...x, prices: pr.filter((p) => p.local_package_id === x.id) })));
}));

r.get('/settings', wrap(async (_q, res) => {
  const rows = await query('SELECT `key`,value FROM site_settings WHERE `key` IN (?)', [pubSettings]);
  ok(res, Object.fromEntries(rows.map((s) => [s.key, s.value])));
}));

export default r;
