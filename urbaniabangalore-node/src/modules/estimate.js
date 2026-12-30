import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../config/db.js';
import { validate } from '../middleware/validate.js';
import { estimateLimiter, autocompleteLimiter } from '../middleware/rateLimit.js';
import { computeRoute, autocomplete, placeDetails, reverseGeocode, inSouthIndiaBox, textInSouthIndia, SERVICE_AREA_TEXT } from '../config/maps.js';
import { freeVehicleIds } from './availability.js';
import { calculateFare, calculateTransferFare, calculateLocalFare, calculateWeddingFare, customQuoteFare } from '../utils/fareCalculator.js';
import { wrap, ok, HttpError } from '../utils/http.js';

const today = () => new Date().toLocaleDateString('en-CA'); // local calendar date (YYYY-MM-DD)
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000) + 1;
// Rental days. With a departure and return time the REAL duration decides (a 10 pm to 4 am trip is one day, not two);
// without times we count calendar days as before.
export function billingDaysFor(t) {
  const end = t.return_date || t.start_date;
  if (t.return_date && t.start_time && t.return_time) {
    const hours = (new Date(`${end}T${t.return_time}`) - new Date(`${t.start_date}T${t.start_time}`)) / 3600000;
    if (hours > 0) return Math.max(1, Math.ceil(hours / 24 - 1e-9));
  }
  return days(t.start_date, end);
}

export const stopSchema = z.object({
  name: z.string().min(2).max(255), placeId: z.string().max(255).optional(),
  lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional(),
  kind: z.enum(['pickup', 'stop', 'overnight', 'drop']).default('stop'),
}).refine((s) => s.lat == null || s.lng == null || inSouthIndiaBox(s.lat, s.lng), { path: ['name'], message: SERVICE_AREA_TEXT })
  .refine((s) => textInSouthIndia(s.name), { path: ['name'], message: SERVICE_AREA_TEXT });

const tripBase = z.object({
  service_code: z.enum(['airport', 'corporate', 'wedding', 'outstation', 'local', 'custom_tour', 'package']),
  trip_type: z.enum(['one_way', 'round_trip', 'multi_stop', 'local']).default('one_way'),
  vehicle_ids: z.array(z.number().int()).min(1).max(10),
  passengers: z.number().int().min(1).max(60),
  start_date: z.string().date(), return_date: z.string().date().nullable().optional(),
  stops: z.array(stopSchema).max(15).default([]),
  package_id: z.number().int().optional(), local_package_id: z.number().int().optional(),
  decoration: z.boolean().optional(), // wedding (older clients): true = basic decoration
  decoration_level: z.enum(['none', 'basic', 'premium', 'custom']).optional(), // wedding
  airport_direction: z.enum(['pickup', 'drop']).optional(), // airport: from KIA (pickup) or to KIA (drop)
  waiting_hours: z.number().min(0).max(24).optional(),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM').optional(),
  return_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM').nullable().optional(),
  luggage_bags: z.number().int().min(0).max(100).optional(),
  booking_mode: z.enum(['transfer', 'half_day', 'full_day', 'multi_day', 'monthly']).optional(), // corporate
  event_trips: z.number().int().min(1).max(100).optional(), event_hours: z.number().min(1).max(24).optional(), // wedding: trips and hours each day
  extra_hours: z.number().min(0).max(48).optional(), extra_km: z.number().min(0).max(2000).optional(), // local rental usage beyond the package
});

const tripRules = (d, ctx) => {
  if (d.start_date < today()) ctx.addIssue({ code: 'custom', path: ['start_date'], message: 'Journey date cannot be in the past' });
  // Same-day return is allowed. Only an earlier date, or a return time that is not after the departure time, is wrong.
  if (d.return_date && d.return_date < d.start_date) ctx.addIssue({ code: 'custom', path: ['return_date'], message: 'Return date cannot be before the travel date' });
  if (d.return_date && d.return_date === d.start_date && d.start_time && d.return_time && d.return_time <= d.start_time) ctx.addIssue({ code: 'custom', path: ['return_time'], message: 'Return time must be later than the departure time' });
  if (d.return_time && !d.return_date) ctx.addIssue({ code: 'custom', path: ['return_date'], message: 'Choose the return date as well' });
  if (d.service_code === 'package' && !d.package_id) ctx.addIssue({ code: 'custom', path: ['package_id'], message: 'package_id required' });
  if (d.service_code === 'local' && !d.local_package_id) ctx.addIssue({ code: 'custom', path: ['local_package_id'], message: 'local_package_id required' });
  if (!['package', 'local'].includes(d.service_code) && !d.local_package_id && d.stops.length < 2) ctx.addIssue({ code: 'custom', path: ['stops'], message: 'Pickup and drop are required' });
};

export const tripSchema = tripBase.superRefine(tripRules);
// same trip but vehicles are chosen by the server (used to price every vehicle at once)
export const compareSchema = tripBase.extend({ vehicle_ids: z.array(z.number().int()).max(10).optional() }).superRefine(tripRules);

const priceService = (c) => (['custom_tour', 'package'].includes(c) ? 'outstation' : c);
const WEDDING_DECORATION_KEY = 'wedding_decoration_charge'; // basic decoration
const WEDDING_PREMIUM_KEY = 'wedding_decoration_premium';

// Only an ACTIVE tariff that the owner has APPROVED is ever used for customer prices.
const legacyRate = (vehicleId, service) =>
  one('SELECT * FROM vehicle_pricing WHERE vehicle_id=? AND service_code=? AND is_active=1 AND approved_at IS NOT NULL ORDER BY id DESC LIMIT 1', [vehicleId, service]);

/**
 * Which price applies to this vehicle and service?  A price set for ONE vehicle always wins; otherwise the price of its PRICING CATEGORY.
 *  - outstation: the vehicle's own per-km price, else the category per-km price.
 *  - wedding: the vehicle's own daily (event) fare. Never per km.
 *  - corporate multi-day: the category per-km price.
 *  - airport, corporate transfer: the vehicle's own fixed fare, else the category fixed fare.
 *  - nothing configured, switched off, or not approved: null -> custom quote. Never another vehicle's price.
 */
async function approvedRate(vehicle, service, corpMode) {
  if (service === 'wedding') { // event pricing: the vehicle's own daily fare, nothing else
    const own = await legacyRate(vehicle.id, service);
    return own && Number(own.base_fare) > 0 ? own : null;
  }
  const perKm = service === 'outstation' || (service === 'corporate' && corpMode !== 'transfer');
  if (perKm) {
    if (service !== 'corporate') {
      const own = await legacyRate(vehicle.id, service);
      if (own && Number(own.per_km_rate) > 0) return own;
    }
    if (vehicle.pricing_category_id) {
      const c = await one('SELECT * FROM pricing_categories WHERE id=? AND is_active=1 AND approved_at IS NOT NULL', [vehicle.pricing_category_id]);
      if (!c || !(Number(c.per_km_rate) > 0)) return null;
      return { ...c, pricing_type: 'PER_KM', base_fare: 0, included_km: 0, waiting_charge_per_hour: 0, extra_hour_rate: 0, category: c.name, category_id: c.id };
    }
    return service === 'corporate' ? legacyRate(vehicle.id, service) : null;
  }
  const own = await legacyRate(vehicle.id, service);
  if (own && (Number(own.base_fare) > 0 || own.pricing_type === 'CUSTOM_QUOTE')) return own;
  if (vehicle.pricing_category_id) {
    const r = await one('SELECT s.*, c.name AS category FROM category_service_pricing s JOIN pricing_categories c ON c.id=s.category_id WHERE s.category_id=? AND s.service_code=? AND s.is_active=1 AND s.approved_at IS NOT NULL', [vehicle.pricing_category_id, service]);
    if (!r || !(Number(r.base_fare) > 0)) return null;
    return { ...r, pricing_type: 'FIXED', per_km_rate: r.extra_km_rate, min_km_per_day: 0, driver_allowance_per_day: 0, night_allowance: 0, extra_hour_rate: 0 };
  }
  return null;
}

// Airport pickup = the trip starts at KIA; drop = it ends there. The customer's choice is sent explicitly; otherwise it is worked out from the first stop.
const KIA_POINT = { lat: 13.1986, lng: 77.7066 };
const kmApart = (a, b) => { const R = 6371, rad = (x) => (x * Math.PI) / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2)); };
const airportDirection = (t) => t.airport_direction ?? (t.stops?.[0]?.lat != null && kmApart(t.stops[0], KIA_POINT) < 6 ? 'pickup' : 'drop');

// Toll / parking / permit policy for a service: 'actuals' (customer pays on the day) or 'included' (already inside the price).
async function servicePolicy(key) {
  const keys = key === 'wedding' || key === 'corporate' ? [key, 'outstation'] : [key];
  for (const k of keys) {
    const r = await one("SELECT config FROM pricing_rules WHERE rule_key='service_policy' AND is_active=1 AND service_code=? LIMIT 1", [k]);
    if (r?.config) return typeof r.config === 'string' ? JSON.parse(r.config) : r.config;
  }
  return {};
}
const POLICY_ITEMS = { toll: 'Toll charges', parking: 'Parking', permit: 'State entry permits' };
function applyPolicy(f, pol) {
  if (!f.payableAtActuals) return f;
  const included = Object.entries(POLICY_ITEMS).filter(([k]) => pol[k] === 'included').map(([, label]) => label);
  if (!included.length) return f;
  f.payableAtActuals = f.payableAtActuals.filter((x) => !included.includes(x));
  f.includedInPrice = included;
  f.note = `${f.note ?? ''} Included in the price: ${included.join(', ')}.`.trim();
  return f;
}

/**
 * Single source of truth for route + fare. Called by the estimate endpoint AND again at booking time,
 * so any client-sent number is ignored. Each service uses its own pricing engine:
 *   airport / corporate transfer -> fixed fare + extra km (no driver allowance, no daily minimum)
 *   outstation / wedding / corporate multi-day -> max(route km, min km x days) x per-km + driver allowance
 *   local / corporate half & full day -> package price per vehicle (+ extra hours / km)
 *   no approved tariff -> custom quote (admin prices it)
 */
// a vehicle's own extra km / extra hour charge wins over the package's; a blank one falls back to the package
const withVehicleExtras = (pkg, ex) => (!ex ? pkg : { ...pkg, extra_km_rate: Number(ex.extra_km_rate) > 0 ? Number(ex.extra_km_rate) : pkg.extra_km_rate, extra_hour_rate: Number(ex.extra_hour_rate) > 0 ? Number(ex.extra_hour_rate) : pkg.extra_hour_rate });

export async function estimateTrip(t, pre = {}) {
  const vehicles = await query('SELECT id,name,seats,luggage_capacity,is_active,allowed_services,pricing_category_id FROM vehicles WHERE id IN (?)', [t.vehicle_ids]);
  if (vehicles.length !== new Set(t.vehicle_ids).size || vehicles.some((v) => !v.is_active)) throw new HttpError(400, 'One or more vehicles are unavailable');
  if (vehicles.reduce((s, v) => s + v.seats, 0) < t.passengers) throw new HttpError(400, 'Selected vehicles cannot seat all passengers');
  const bagSpace = vehicles.reduce((s, v) => s + (Number(v.luggage_capacity) || 0), 0);
  if (t.luggage_bags > 0 && vehicles.every((v) => Number(v.luggage_capacity) > 0) && bagSpace < t.luggage_bags) throw new HttpError(400, `The selected vehicle(s) carry about ${bagSpace} bags. Please choose a bigger vehicle or add one more.`);
  const svc = priceService(t.service_code);
  for (const v of vehicles) if (Array.isArray(v.allowed_services) && v.allowed_services.length && !v.allowed_services.includes(svc)) throw new HttpError(400, `${v.name} is not offered for this service`);

  const end = t.return_date || t.start_date;
  const billingDays = ['one_way', 'local'].includes(t.trip_type) && !t.return_date ? 1 : billingDaysFor(t);

  const rules = await query(`SELECT * FROM pricing_rules WHERE is_active=1 AND (service_code IS NULL OR service_code=?)
    AND (start_date IS NULL OR start_date<=?) AND (end_date IS NULL OR end_date>=?)`, [svc, end, t.start_date]);
  const gstRule = rules.filter((x) => x.rule_key === 'gst_percent').sort((a, b) => !!b.service_code - !!a.service_code)[0];
  const gstPercent = gstRule?.value ?? 0; // no active GST rule = GST not added (never assumed)
  // Peak dates never stack: if several surcharges cover the trip, only one applies (the service's own, then the highest).
  const surchargeRules = rules.filter((x) => x.rule_key === 'special_date_surcharge')
    .sort((a, b) => (!!b.service_code - !!a.service_code) || (Number(b.value) - Number(a.value))).slice(0, 1);
  const surcharges = surchargeRules
    .map((x) => ({ label: x.label, type: x.value_type === 'percent' ? 'percent' : 'amount', value: x.value }));
  const ruleVal = (k) => rules.find((x) => x.rule_key === k)?.value;
  const gstCfg = typeof gstRule?.config === 'string' ? JSON.parse(gstRule.config) : gstRule?.config ?? {};
  const ruleSet = { gstPercent, surcharges, gstMode: gstCfg.mode === 'inclusive' ? 'inclusive' : 'exclusive' };
  if (svc === 'airport') {
    ruleSet.freeWaitingMinutes = ruleVal('airport_free_waiting_minutes') ?? 0;
    ruleSet.fixedExtras = [];
    if (ruleVal('airport_parking_charge')) ruleSet.fixedExtras.push({ label: 'Airport parking', amount: ruleVal('airport_parking_charge') });
    const night = rules.find((x) => x.rule_key === 'airport_night_surcharge');
    if (night && Number(night.value) > 0 && t.start_time) {
      const cfg = typeof night.config === 'string' ? JSON.parse(night.config) : night.config ?? {};
      const from = cfg.from || '22:00', to = cfg.to || '05:00', at = t.start_time;
      if (from > to ? at >= from || at < to : at >= from && at < to) ruleSet.fixedExtras.push({ code: 'night_surcharge', label: `Late-night surcharge (${from}–${to})`, amount: Number(night.value) });
    }
  }
  if (svc === 'corporate') ruleSet.freeWaitingMinutes = ruleVal('airport_free_waiting_minutes') ?? 0;

  // which pricing path does this trip use?
  const pkgMode = t.local_package_id != null; // local rental, or corporate half / full day
  const corpMode = t.booking_mode ?? (t.return_date ? 'multi_day' : 'transfer');
  let route = null, routeKm = 0, fixedPrices = null, localPkg = null;

  if (t.service_code === 'package') {
    const p = await one("SELECT * FROM tour_packages WHERE id=? AND status='published'", [t.package_id]);
    if (!p) throw new HttpError(404, 'Package not found');
    routeKm = p.estimated_km ?? 0;
    fixedPrices = Object.fromEntries((await query('SELECT vehicle_id,price FROM tour_package_vehicles WHERE package_id=?', [p.id])).map((x) => [x.vehicle_id, x.price]));
    if (!t.vehicle_ids.every((id) => id in fixedPrices)) throw new HttpError(400, 'Vehicle is not offered for this package');
  } else if (pkgMode) {
    localPkg = await one('SELECT * FROM local_packages WHERE id=? AND is_active=1', [t.local_package_id]);
    if (!localPkg) throw new HttpError(404, 'Package not found');
    fixedPrices = Object.fromEntries((await query('SELECT vehicle_id,price FROM local_package_prices WHERE local_package_id=?', [localPkg.id])).map((x) => [x.vehicle_id, x.price]));
    // a price set for one vehicle wins; otherwise the price of its pricing category; otherwise a custom quote
    const byCat = Object.fromEntries((await query('SELECT category_id,price FROM local_package_category_prices WHERE local_package_id=?', [localPkg.id])).map((x) => [x.category_id, x.price]));
    for (const v of vehicles) if (v.pricing_category_id && fixedPrices[v.id] == null && byCat[v.pricing_category_id] != null) fixedPrices[v.id] = byCat[v.pricing_category_id]; // a price set for this one vehicle wins
  } else {
    route = pre.route ?? (await computeRoute(t.stops));
    routeKm = route.totalKm;
  }

  // airport: the road distance from KIA picks the destination zone, and each zone has its own fixed fare
  let zone = null, zoneOut = false, zoneFares = {};
  if (svc === 'airport') {
    const zones = await query('SELECT * FROM airport_zones WHERE is_active=1 ORDER BY max_km,id');
    if (zones.length) {
      zone = zones.find((z) => routeKm <= Number(z.max_km)) ?? null;
      zoneOut = !zone;
      if (zone) zoneFares = Object.fromEntries((await query('SELECT * FROM airport_zone_fares WHERE zone_id=?', [zone.id])).map((x) => [x.vehicle_id, x]));
    }
  }
  const policy = await servicePolicy(pkgMode ? 'local' : svc);
  const localExtras = pkgMode ? Object.fromEntries((await query('SELECT * FROM local_vehicle_extras')).map((x) => [x.vehicle_id, x])) : {};
  const breakdowns = [];
  for (const v of vehicles) {
    let f;
    if (t.service_code === 'package' && fixedPrices[v.id] != null) {
      const price = Number(fixedPrices[v.id]);
      const gst = Math.round(price * gstPercent) / 100;
      f = { engine: 'tour_package', routeKm, billingDays, lines: [{ code: 'package', label: 'Package price', amount: price }], subtotal: price, gstPercent, gst, total: +(price + gst).toFixed(2),
        note: 'Fixed package price. Tolls, parking and entry tickets billed at actuals unless included.' };
    } else if (pkgMode) {
      const price = fixedPrices?.[v.id];
      f = price == null ? customQuoteFare() : calculateLocalFare(withVehicleExtras(localPkg, localExtras[v.id]), Number(price), { extraHours: t.extra_hours, extraKm: t.extra_km, vehicles: 1 }, ruleSet);
      if (!f.customQuote) {
        f.startPolicy = localPkg.start_policy;
        f.note = `${f.note ?? ''} ${localPkg.start_policy === 'garage' ? 'Hours and km are counted from our garage and back to the garage.' : 'Hours and km are counted from the customer\'s pickup to the final drop.'}`.trim();
        applyPolicy(f, policy);
      }
    } else if (svc === 'corporate' && corpMode === 'monthly') {
      f = customQuoteFare('Monthly contract: the price will be confirmed in your quotation');
    } else if (svc === 'airport' && zoneOut) {
      f = customQuoteFare('This destination is outside our airport zones: the price will be confirmed in your quotation');
    } else {
      let rate = await approvedRate(v, svc, corpMode);
      const zf = svc === 'airport' ? zoneFares[v.id] : null;
      if (zf) rate = { pricing_type: 'FIXED', base_fare: zf.pickup_fare, drop_fare: zf.drop_fare, included_km: 0, extra_km_rate: 0, per_km_rate: 0, waiting_charge_per_hour: rate?.waiting_charge_per_hour ?? 0, free_waiting_minutes: rate?.free_waiting_minutes ?? null };
      if (!rate || rate.pricing_type === 'CUSTOM_QUOTE') f = customQuoteFare();
      else if (svc === 'airport' || (svc === 'corporate' && corpMode === 'transfer')) {
        if (!(rate.base_fare > 0)) f = customQuoteFare();
        else {
          const dir = svc === 'airport' ? airportDirection(t) : null;
          const fixed = dir === 'drop' && Number(rate.drop_fare) > 0 ? rate.drop_fare : rate.base_fare;
          const rs = rate.free_waiting_minutes != null ? { ...ruleSet, freeWaitingMinutes: Number(rate.free_waiting_minutes) } : ruleSet;
          f = calculateTransferFare({ ...rate, base_fare: fixed }, { routeKm, waitingHours: t.waiting_hours, fareLabel: dir ? `${dir === 'pickup' ? 'Airport pickup fare' : 'Airport drop fare'}${zone ? ` — ${zone.name}` : ''}` : 'Corporate transfer fare' }, rs);
          if (dir) f.direction = dir;
          if (zone && zf) { f.zone = zone.name; f.note = `${f.note ?? ''} Fixed fare for the ${zone.name} zone: no per-km charge.`.trim(); }
          if (svc === 'airport' && t.trip_type === 'round_trip') {
            // A return transfer is a SEPARATE journey: priced on its own (opposite direction, same road distance), never as a discount or a free leg.
            const back = dir === 'pickup' ? 'drop' : 'pickup';
            const fixedBack = back === 'drop' && Number(rate.drop_fare) > 0 ? rate.drop_fare : rate.base_fare;
            const rsBack = { ...rs, fixedExtras: (rs.fixedExtras ?? []).filter((x) => x.code !== 'night_surcharge') }; // the return time is not known yet
            const f2 = calculateTransferFare({ ...rate, base_fare: fixedBack }, { routeKm, waitingHours: 0, fareLabel: `${back === 'pickup' ? 'Airport pickup fare' : 'Airport drop fare'}${zone ? ` — ${zone.name}` : ''}` }, rsBack);
            const r2 = (n) => Math.round(n * 100) / 100;
            f.lines = [...f.lines.map((l) => ({ ...l, label: `Journey 1: ${l.label}` })), ...f2.lines.map((l) => ({ ...l, label: `Journey 2 (return): ${l.label}` }))];
            f.subtotal = r2(f.subtotal + f2.subtotal); f.gst = r2(f.gst + f2.gst); f.total = r2(f.total + f2.total); f.returnJourney = true;
            f.note = `${f.note ?? ''} The return transfer is a separate journey and is charged on its own. Any late-night surcharge for it is confirmed once the return time is known.`.trim();
          }
          applyPolicy(f, policy);
        }
      } else if (svc === 'wedding') {
        const other = [];
        const level = t.decoration_level ?? (t.decoration ? 'basic' : 'none');
        let customDeco = level === 'custom'; // custom decoration is always priced by the owner in the quotation
        if (level === 'basic' || level === 'premium') {
          const d = await one('SELECT value FROM pricing_rules WHERE rule_key=? AND is_active=1 LIMIT 1', [level === 'premium' ? WEDDING_PREMIUM_KEY : WEDDING_DECORATION_KEY]);
          const own = Number(level === 'premium' ? rate.decoration_premium : rate.decoration_basic) || 0; // this vehicle's own decoration price wins
          const amt = own > 0 ? own : Number(d?.value) || 0;
          if (amt > 0) other.push({ label: level === 'premium' ? 'Premium vehicle decoration' : 'Vehicle decoration', amount: amt });
          else customDeco = true; // no price set for the chosen decoration: never charge it as zero
        }
        f = customDeco ? customQuoteFare('Decoration: the price will be confirmed in your quotation') : rate.base_fare > 0 ? applyPolicy(calculateWeddingFare(rate, { routeKm, days: billingDays, hours: t.event_hours, trips: t.event_trips, waitingHours: t.waiting_hours, otherCharges: other }, ruleSet), policy) : customQuoteFare();
      } else {
        const other = [];
        if (t.decoration && t.service_code === 'wedding') {
          const d = await one('SELECT value FROM pricing_rules WHERE rule_key=? AND is_active=1 LIMIT 1', [WEDDING_DECORATION_KEY]);
          if (d?.value) other.push({ label: 'Vehicle decoration', amount: d.value });
        }
        if (svc === 'outstation' && t.trip_type === 'one_way' && rate.per_km_rate > 0) { // an explicit, owner-chosen policy: never silent
          const pct = Number(rules.find((x) => x.rule_key === 'oneway_return_charge')?.value ?? 0);
          if (pct > 0) other.push({ label: `Return trip charge (${pct}% of the one-way distance)`, amount: Math.round(routeKm * Number(rate.per_km_rate) * pct) / 100 });
        }
        f = rate.per_km_rate > 0
          ? applyPolicy(calculateFare(rate, { routeKm, days: billingDays, nights: billingDays - 1, waitingHours: t.waiting_hours, otherCharges: other }, ruleSet), policy)
          : customQuoteFare();
      }
    }
    breakdowns.push({ vehicle_id: v.id, vehicle: v.name, ...f });
  }

  const subtotal = +breakdowns.reduce((s, b) => s + b.subtotal, 0).toFixed(2);
  const gst = +breakdowns.reduce((s, b) => s + b.gst, 0).toFixed(2);
  return { route, billingDays, vehicles: breakdowns, subtotal, gst, total: +(subtotal + gst).toFixed(2), currency: 'INR',
    customQuote: breakdowns.some((b) => b.customQuote), gstApplied: gstPercent > 0 };
}

const r = Router();

r.post('/routes/estimate', estimateLimiter, validate(z.object({ stops: z.array(stopSchema).min(2).max(15) })), wrap(async (req, res) => ok(res, await computeRoute(req.body.stops))));
r.post('/fares/estimate', estimateLimiter, validate(tripSchema), wrap(async (req, res) => ok(res, await estimateTrip(req.body))));

// Price EVERY active vehicle for this trip in one call (route is computed once): powers the vehicle picker.
r.post('/fares/compare', estimateLimiter, validate(compareSchema), wrap(async (req, res) => {
  const t = req.body;
  const route = ['package', 'local'].includes(t.service_code) || t.local_package_id ? null : await computeRoute(t.stops);
  const free = new Set(await freeVehicleIds(t.start_date, t.return_date || t.start_date));
  const vehicles = await query('SELECT id,seats,allowed_services FROM vehicles WHERE is_active=1 ORDER BY seats,display_order');
  const out = [];
  for (const v of vehicles) {
    const item = { vehicle_id: v.id, seats: v.seats, available: free.has(v.id), fits: v.seats >= t.passengers, total: null, offered: true };
    const svc = priceService(t.service_code);
    if (Array.isArray(v.allowed_services) && v.allowed_services.length && !v.allowed_services.includes(svc)) { item.offered = false; item.note = 'Not offered for this service'; }
    else if (item.fits) {
      try {
        const e = await estimateTrip({ ...t, vehicle_ids: [v.id] }, { route });
        item.custom_quote = !!e.customQuote;
        item.total = e.customQuote ? null : e.total;
      }
      catch (err) { item.offered = false; item.note = err.message; } // e.g. no price configured / not part of package
    }
    out.push(item);
  }
  ok(res, { route, vehicles: out });
}));
r.post('/places/reverse', autocompleteLimiter, validate(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })), wrap(async (req, res) => ok(res, await reverseGeocode(req.body.lat, req.body.lng))));
r.post('/places/details', autocompleteLimiter, validate(z.object({ placeId: z.string().min(5).max(255) })), wrap(async (req, res) => ok(res, await placeDetails(req.body.placeId))));
r.post('/places/autocomplete', autocompleteLimiter, validate(z.object({ input: z.string().min(2).max(120), sessionToken: z.string().max(64).optional(), near_bangalore: z.boolean().optional() })),
  wrap(async (req, res) => ok(res, await autocomplete(req.body.input, req.body.sessionToken, { nearBangalore: !!req.body.near_bangalore }))));

export default r;
