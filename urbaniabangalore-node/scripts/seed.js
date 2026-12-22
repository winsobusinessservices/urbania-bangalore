// Seeds the website content that used to be hardcoded in the frontend (src/data/index.js).
// Safe to re-run: every insert is keyed on a unique value and skipped if present.
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { pool, query, one } from '../src/config/db.js';

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// `npm run seed:sync` overwrites vehicles/destinations with the live-site data (use once; it discards admin edits to those rows).
const SYNC = process.argv.includes('--sync');
const OLD_GUESSED_PLACES = ['Palace', 'Chamundi Hills', 'Brindavan Gardens', 'Abbey Falls', 'Dubare', 'Coffee Estates', 'Botanical Garden', 'Doddabetta', 'Toy Train', 'Mullayanagiri', 'Coffee Trails', 'Hebbe Falls', 'Edakkal Caves', 'Banasura Dam', 'Wildlife'];
const PROD = JSON.parse(fs.readFileSync(new URL('./data/production.json', import.meta.url), 'utf8')); // real data taken from the live site

/* ---- super admin ---- */
if (!(await one('SELECT id FROM admin_users LIMIT 1'))) {
  const email = process.env.ADMIN_EMAIL || 'admin@urbaniabangalore.com', pw = process.env.ADMIN_PASSWORD || 'ChangeMe@123';
  await query("INSERT INTO admin_users (name,email,password_hash,role) VALUES ('Super Admin',?,?,'super_admin')", [email, await bcrypt.hash(pw, 12)]);
  console.log('created super admin', email);
}

/* ---- services ---- */
const services = [
  ['airport', 'Airport Transfers', 'Seamless KIA pickups & drops — real-time flight tracking, zero wait time.', 'Plane'],
  ['corporate', 'Corporate Travel', 'GST invoicing, dedicated manager, verified pilots for executive delegations.', 'Building2'],
  ['wedding', 'Wedding Transport', 'Elegant transport for bridal parties — decorated on request.', 'Heart'],
  ['outstation', 'Outstation Tours', 'Coorg, Ooty, Mysore, Wayanad & beyond — highway experts.', 'Route'],
];
for (const [i, [code, title, description, icon]] of services.entries())
  await query('INSERT INTO services (code,title,description,icon,display_order) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE icon=COALESCE(icon,VALUES(icon))', [code, title, description, icon, i]);

/* ---- vehicles: exactly what the live site shows. Rates are PLACEHOLDERS (by seats): ADMIN MUST SET REAL PRICES. ---- */
const placeholderRate = (seats) => (seats <= 7 ? 18 : seats <= 9 ? 24 : seats <= 12 ? 28 : 36);
for (const [i, v] of PROD.vehicles.entries()) {
  const s = slug(v.name);
  const existing = await one('SELECT id FROM vehicles WHERE slug=?', [s]);
  if (existing && !SYNC) continue;
  if (existing) {
    await query('UPDATE vehicles SET type=?,badge=?,phone=?,seats=?,description=?,service_tags=?,display_order=? WHERE id=?', [v.type, v.badge, v.phone, v.seats, v.description, JSON.stringify(v.services), i, existing.id]);
    await query('DELETE FROM vehicle_images WHERE vehicle_id=?', [existing.id]);
    for (const [k, url] of v.images.entries()) await query('INSERT INTO vehicle_images (vehicle_id,url,display_order) VALUES (?,?,?)', [existing.id, url, k]);
    continue;
  }
  const recliner = /recliner/i.test(v.name) ? 1 : 0;
  const r = await query(`INSERT INTO vehicles (name,slug,type,badge,phone,seats,has_ac,has_recliner,has_charging,description,service_tags,display_order)
    VALUES (?,?,?,?,?,?,1,?,1,?,?,?)`, [v.name, s, v.type, v.badge, v.phone, v.seats, recliner, v.description, JSON.stringify(v.services), i]);
  for (const [k, url] of v.images.entries()) await query('INSERT INTO vehicle_images (vehicle_id,url,display_order) VALUES (?,?,?)', [r.insertId, url, k]);
}

// shared per-km pricing categories (rates live in the pricing_categories table, editable in Admin > Pricing)
for (const [slugName, like] of [['standard', "name LIKE 'Innova%' OR name LIKE 'Tempo Traveller%'"], ['luxury', "name LIKE '%Recliner%'"], ['premium', "name LIKE 'Force Urbania%'"]])
  await query(`UPDATE vehicles SET pricing_category_id=(SELECT id FROM pricing_categories WHERE slug=?) WHERE pricing_category_id IS NULL AND (${like})`, [slugName]);

/* ---- pricing rules, local packages, settings ---- */
// GST is never assumed: the rule exists but is OFF until the owner confirms the correct rate with their accountant.
if (!(await one("SELECT id FROM pricing_rules WHERE rule_key='gst_percent' AND service_code IS NULL"))) await query("INSERT INTO pricing_rules (rule_key,label,value_type,value,service_code,is_active) VALUES ('gst_percent','GST','percent',5,NULL,0)");
if (!(await one("SELECT id FROM pricing_rules WHERE rule_key='airport_free_waiting_minutes'"))) await query("INSERT INTO pricing_rules (rule_key,label,value_type,value,service_code) VALUES ('airport_free_waiting_minutes','Free waiting time at the airport (minutes)','amount',60,'airport')");

/* Outstation, wedding and multi-day corporate trips are priced per PRICING CATEGORY (Standard / Premium / Luxury, see migration 010),
   so no per-vehicle outstation rows are seeded any more: a price saved for one vehicle would override its category price.
   Airport, corporate-transfer and local prices are not seeded either: no approved numbers exist, so those estimates say
   "price in your quotation" until the owner sets them in Admin > Pricing. */
if (!(await one("SELECT id FROM pricing_rules WHERE rule_key='wedding_decoration_charge'"))) await query("INSERT INTO pricing_rules (rule_key,label,value_type,value,service_code) VALUES ('wedding_decoration_charge','Wedding decoration','amount',3000,'wedding')");
await query("INSERT IGNORE INTO local_packages (id,name,hours,included_km,extra_km_rate,extra_hour_rate,service_area) VALUES (1,'4 Hours / 40 KM',4,40,18,150,'Bangalore city'),(2,'8 Hours / 80 KM',8,80,18,150,'Bangalore city'),(3,'12 Hours / 120 KM',12,120,18,150,'Bangalore city')");
for (const [k, v] of Object.entries({
  site_name: 'Urbania Bangalore', phone: '+919740371016', whatsapp: '+919740371016',
  airport_waiting_rule: 'Free waiting 60 minutes after landing; ₹150/hour thereafter.',
  cancellation_policy: 'Cancellations 48+ hours before the trip: full refund. Within 24–48 hours: 20% fee. Same-day cancellations: 50% fee. No-shows: 100% charged.',
})) await query('INSERT IGNORE INTO site_settings (`key`,value) VALUES (?,?)', [k, v]);

/* ---- destinations: the "places" cards on the live site (30). Distances/details can be added in admin. ---- */
for (const p of PROD.places) {
  const s = slug(p.name);
  const existing = await one('SELECT id FROM destinations WHERE slug=?', [s]);
  if (existing && !SYNC) continue;
  if (existing) {
    await query("UPDATE destinations SET short_description=?,description=?,cover_image=?,distance_km=NULL,travel_time=NULL,status='published' WHERE id=?", [p.description, p.description, p.image, existing.id]);
    await query('DELETE FROM places_to_visit WHERE destination_id=? AND name IN (?)', [existing.id, OLD_GUESSED_PLACES]);
    continue;
  }
  await query(`INSERT INTO destinations (name,slug,short_description,description,cover_image,status) VALUES (?,?,?,?,?,'published')`,
    [p.name, s, p.description, p.description, p.image]);
}

/* ---- destination coordinates (approximate, used for location search + distance when no Google key) ---- */
const COORDS = { coorg: [12.4244, 75.7382], mysore: [12.2958, 76.6394], hampi: [15.335, 76.46], chikmagalur: [13.3161, 75.772], gokarna: [14.5479, 74.3188],
  kabini: [11.9667, 76.3667], ooty: [11.4102, 76.695], kodaikanal: [10.2381, 77.4892], mahabalipuram: [12.6269, 80.1927], madurai: [9.9252, 78.1198],
  rameswaram: [9.2876, 79.3129], kanyakumari: [8.0883, 77.5385], munnar: [10.0889, 77.0595], alleppey: [9.4981, 76.3388], wayanad: [11.6103, 76.083],
  kochi: [9.9312, 76.2673], thekkady: [9.5993, 77.1608], varkala: [8.7379, 76.7163], tirupati: [13.6288, 79.4192], 'araku-valley': [18.3273, 82.8771],
  visakhapatnam: [17.6868, 83.2185], srisailam: [16.074, 78.868], gandikota: [14.8143, 78.2824], papikondalu: [17.0005, 81.804],
  'north-goa-beaches': [15.544, 73.755], 'south-goa-beaches': [15.2793, 73.9114], dudhsagar: [15.3144, 74.3143], 'old-goa': [15.5009, 73.9116],
  'fort-aguada': [15.4925, 73.7731], 'spice-plantations': [15.403, 74.015] };
for (const [sl, [lat, lng]] of Object.entries(COORDS)) await query('UPDATE destinations SET latitude=?,longitude=? WHERE slug=? AND latitude IS NULL', [lat, lng, sl]);

/* ---- FAQs & reviews ---- */
const faqs = [
  ['Do you provide vehicles with drivers only?', 'Yes, we exclusively provide chauffeur-driven vehicles. All our pilots are professionally trained and background-verified to ensure safety and service standards.'],
  ['Are GST invoices provided for corporate bookings?', 'Absolutely. We provide proper GST-compliant invoices for all bookings. Corporate clients can also set up monthly credit accounts subject to approval.'],
  ['How far in advance should I book?', 'We recommend booking at least 48 hours in advance for regular trips and 1–2 weeks ahead for weddings or peak travel seasons.'],
  ['Do you cover routes outside Bangalore?', 'Yes — we cover all of Karnataka plus popular routes to Tamil Nadu, Kerala, Goa, and Andhra Pradesh.'],
  ['What is the cancellation policy?', 'Cancellations 48+ hours before the trip: full refund. Within 24–48 hours: 20% fee. Same-day cancellations: 50% fee. No-shows: 100% charged.'],
  ['Are your drivers experienced?', 'Every pilot undergoes background verification, holds a valid commercial license, has a minimum of 5 years of highway experience, and is trained in defensive driving and soft skills.'],
  ['Are the vehicles air-conditioned?', 'Yes, 100% of our fleet is fully air-conditioned with individual or roof-mounted vents for optimal cooling even in peak summer.'],
];
if (!(await one('SELECT id FROM faqs LIMIT 1'))) for (const [i, [q, a]] of faqs.entries()) await query('INSERT INTO faqs (question,answer,display_order) VALUES (?,?,?)', [q, a, i]);

const reviews = [
  ['AS', 'Ananya Shah', 'Weekend escape to Coorg', 'They didn’t just get us to Coorg. They gave our family the rare luxury of actually enjoying the way there.'],
  ['RK', 'Rahul Khanna', 'Corporate travel', 'Impeccable service, a superbly maintained vehicle and wonderfully attentive chauffeur.'],
  ['PM', 'Priya Menon', 'Wedding celebration', 'Every guest spoke about how comfortable and seamless the travel experience was.'],
];
if (!(await one('SELECT id FROM reviews LIMIT 1'))) for (const [i, [a, b, c, d]] of reviews.entries()) await query('INSERT INTO reviews (initials,name,trip,text,display_order) VALUES (?,?,?,?,?)', [a, b, c, d, i]);

/* ---- ready-made tour packages (idempotent by slug) ----
   Vehicles are linked with price NULL, so the fare is computed from the per-km rates set in Admin > Pricing.
   Admin can switch any vehicle to a fixed package price later. */
const PACKAGES = [
  ['coorg', 'Coorg 2 Days / 1 Night', 2, 1, 540, '9 hr drive in total', ['Bangalore → Abbey Falls → Raja\'s Seat → Overnight in Coorg', 'Dubare Elephant Camp → Nisargadhama → Back to Bangalore'], ['Coorg'],
    'A relaxed weekend in the hills: waterfalls, viewpoints and an elephant camp.'],
  ['mysore', 'Mysore 1 Day Trip', 1, 0, 300, '7 hr drive in total', ['Bangalore → Srirangapatna → Mysore Palace → Chamundi Hills → Brindavan Gardens → Bangalore'], [],
    'See the best of Mysore in a single day and be home by night.'],
  ['ooty', 'Ooty 3 Days / 2 Nights', 3, 2, 640, '11 hr drive in total', ['Bangalore → Mysore → Ooty (overnight)', 'Botanical Garden → Ooty Lake → Doddabetta Peak → Overnight in Ooty', 'Ooty → Bandipur → Bangalore'], ['Ooty', 'Ooty'],
    'Tea gardens, lakes and misty hills, with a stop in Bandipur on the way back.'],
  ['wayanad', 'Wayanad 3 Days / 2 Nights', 3, 2, 640, '11 hr drive in total', ['Bangalore → Mysore → Wayanad (overnight)', 'Edakkal Caves → Banasura Sagar Dam → Overnight in Wayanad', 'Wayanad → Bangalore'], ['Wayanad', 'Wayanad'],
    'Forests, caves and a huge earth dam in the green heart of Kerala.'],
  ['chikmagalur', 'Chikmagalur 2 Days / 1 Night', 2, 1, 520, '8 hr drive in total', ['Bangalore → Hebbe Falls → Mullayanagiri → Overnight in Chikmagalur', 'Coffee estate visit → Belur → Bangalore'], ['Chikmagalur'],
    'Coffee country, the highest peak in Karnataka and quiet waterfalls.'],
  ['hampi', 'Hampi 3 Days / 2 Nights', 3, 2, 720, '12 hr drive in total', ['Bangalore → Hampi (overnight)', 'Virupaksha Temple → Vittala Temple → Hampi Bazaar → Overnight in Hampi', 'Matanga Hill sunrise → Bangalore'], ['Hampi', 'Hampi'],
    'The ruins of the Vijayanagara empire, best seen over two relaxed days.'],
];
const allVehicles = await query('SELECT id FROM vehicles WHERE is_active=1');
for (const [dslug, name, days, nights, km, time, itinerary, overnights, desc] of PACKAGES) {
  const d = await one('SELECT id,cover_image FROM destinations WHERE slug=?', [dslug]);
  if (!d || (await one('SELECT id FROM tour_packages WHERE slug=?', [slug(name)]))) continue;
  const incl = JSON.stringify(['Vehicle with driver', 'Driver allowance', 'Fuel', 'Driver night halt charges']);
  const excl = JSON.stringify(['Hotel stay', 'Meals', 'Toll and parking', 'Entry tickets', 'Personal expenses']);
  const r = await query(`INSERT INTO tour_packages (destination_id,name,slug,description,cover_image,duration_days,duration_nights,starting_location,final_drop_location,estimated_km,estimated_travel_time,inclusions,exclusions,status)
    VALUES (?,?,?,?,?,?,?,'Bangalore','Bangalore',?,?,?,?,'published')`, [d.id, name, slug(name), desc, d.cover_image, days, nights, km, time, incl, excl]);
  for (const v of allVehicles) await query('INSERT INTO tour_package_vehicles (package_id,vehicle_id,price) VALUES (?,?,NULL)', [r.insertId, v.id]);
  for (const [i, plan] of itinerary.entries()) {
    const day = await query('INSERT INTO tour_package_days (package_id,day_number,title,overnight_location) VALUES (?,?,?,?)', [r.insertId, i + 1, plan, overnights[i] ?? null]);
    await query('INSERT INTO tour_package_stops (day_id,label,stop_order) VALUES (?,?,0)', [day.insertId, plan]);
  }
}

console.log('seed complete');
await pool.end();
