import { Router } from 'express';
import { env } from '../config/env.js';
import crypto from 'node:crypto';
import { z } from 'zod';
import { query, one, tx } from '../config/db.js';
import { validate } from '../middleware/validate.js';
import { bookingLimiter } from '../middleware/rateLimit.js';
import { requireAdmin, requireRole } from '../middleware/auth.js';
import { tripSchema, estimateTrip } from './estimate.js';
import { freeVehicleIds } from './availability.js';
import { notifyBooking, customerChatLink, waLink, waNumber } from '../utils/notify.js';
import { buildDriverMessage } from '../utils/driverMessage.js';
import { createInvoice, renderInvoicePdf } from '../utils/invoice.js';
import { CARD_SQL } from '../utils/bookingCards.js';
import { wrap, ok, HttpError, json } from '../utils/http.js';

const STATUSES = ['new', 'pending_confirmation', 'quote_sent', 'confirmed', 'rejected', 'cancelled', 'completed'];
const MAX_PRICE = 2000000;
const FLOW = { // allowed admin transitions
  new: ['pending_confirmation', 'quote_sent', 'rejected', 'cancelled'],
  pending_confirmation: ['quote_sent', 'confirmed', 'rejected', 'cancelled'],
  quote_sent: ['pending_confirmation', 'confirmed', 'rejected', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  rejected: [], cancelled: [], completed: [],
};
const EVENT = { pending_confirmation: 'checking_availability', quote_sent: 'quotation_shared', confirmed: 'booking_confirmed', rejected: 'booking_rejected', cancelled: 'booking_cancelled', completed: 'trip_completed' };

const mobile = z.string().trim().regex(/^(\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number');
const gst = z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z]\dZ[A-Z\d]$/, 'Invalid GST number');
const dt = z.string().min(1).max(100);

const details = {
  airport: z.object({ direction: z.enum(['pickup', 'drop']), flight_number: z.string().trim().min(2).max(10), airline: z.string().min(2).max(80), flight_datetime: dt, luggage_details: z.string().max(200).optional() }),
  corporate: z.object({ company_name: z.string().min(2).max(150), contact_person: z.string().min(2).max(100), gst_number: gst.optional().or(z.literal('')), vehicles_required: z.number().int().min(1).max(20).optional(), recurring: z.boolean().default(false), working_days: z.number().int().min(1).max(31).optional(), employee_count: z.number().int().min(1).max(5000).optional(), contract_months: z.number().int().min(1).max(60).optional(), recurrence_note: z.string().max(300).optional(), booking_mode: z.enum(['transfer', 'half_day', 'full_day', 'multi_day', 'monthly']).optional(), event_days: z.number().int().min(1).max(60).optional() }),
  wedding: z.object({ event_date: z.string().date(), venue: z.string().min(2).max(200), pickup_locations: z.array(z.string().max(200)).max(10).default([]), pickup_times: z.array(z.string().max(20)).max(10).default([]), decoration: z.boolean().default(false), decoration_level: z.enum(['none', 'basic', 'premium', 'custom']).optional(), trips: z.number().int().min(1).max(100).optional(), hours_per_day: z.number().min(1).max(24).optional(), instructions: z.string().max(1000).optional() }),
  outstation: z.object({ sightseeing: z.array(z.string().max(150)).max(40).default([]), overnight_required: z.boolean().default(false), overnight_locations: z.array(z.string().max(150)).max(15).default([]) }),
  local: z.object({}).passthrough(), custom_tour: z.object({ sightseeing: z.array(z.string().max(150)).max(40).default([]), overnight_required: z.boolean().default(false), overnight_locations: z.array(z.string().max(150)).max(15).default([]) }), package: z.object({}).passthrough(),
};

const customer = z.object({
  customer_name: z.string().trim().min(2).max(150), customer_mobile: mobile, customer_email: z.string().trim().email().max(190),
  luggage: z.string().max(255).optional(), customer_offer: z.number().min(100, 'Enter a price of at least ₹100').max(MAX_PRICE).optional(), special_requirements: z.string().max(2000).optional(),
  service_details: z.record(z.string(), z.any()).default({}),
  website: z.string().max(0).optional(), // honeypot: bots fill this, humans never see it
});
const bookingSchema = tripSchema.and(customer);

const pub = (b) => ({ reference: b.reference, status: b.status, service_code: b.service_code, start_date: b.start_date, return_date: b.return_date,
  passengers: b.passengers, total_amount: b.total_amount, customer_name: b.customer_name, created_at: b.created_at });

export const publicRouter = Router();

publicRouter.post('/', bookingLimiter, validate(bookingSchema), wrap(async (req, res) => {
  const b = req.body;
  if (b.website) return ok(res, { reference: 'UB-OK' }, 201); // silently drop bots
  const d = details[b.service_code].parse(b.service_details); // service-specific validation

  const est = await estimateTrip(b); // server-side fare — client numbers are never trusted
  const endDate = b.return_date || b.start_date;
  const free = await freeVehicleIds(b.start_date, endDate, { ids: b.vehicle_ids });
  if (free.length !== b.vehicle_ids.length) throw new HttpError(409, 'One or more selected vehicles are not available on these dates');

  const out = await tx(async (c) => {
    const token = crypto.randomBytes(16).toString('hex');
    const [x] = await c.query(`INSERT INTO bookings (reference,access_token,service_code,trip_type,package_id,local_package_id,start_date,start_time,return_date,return_time,passengers,luggage,
      customer_name,customer_mobile,customer_email,special_requirements,service_details,total_km,total_amount,route_polyline,route_approximate,custom_quote,customer_offer) VALUES ('TMP',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [token, b.service_code, b.trip_type, b.package_id ?? null, b.local_package_id ?? null, b.start_date, b.start_time ?? null, b.return_date ?? null, b.return_time ?? null, b.passengers, b.luggage ?? null,
      b.customer_name, b.customer_mobile, b.customer_email, b.special_requirements ?? null, JSON.stringify(d), est.route?.totalKm ?? null, est.customQuote ? null : est.total,
      est.route?.polyline ?? null, est.route?.approximate ? 1 : 0, est.customQuote ? 1 : 0, b.customer_offer ?? null]);
    const id = x.insertId;
    const reference = `UB-${new Date().getFullYear()}-${String(id).padStart(5, '0')}`;
    await c.query('UPDATE bookings SET reference=? WHERE id=?', [reference, id]);
    for (const [i, s] of b.stops.entries()) {
      const leg = i > 0 ? est.route?.legs?.[i - 1] : null;
      await c.query('INSERT INTO booking_stops (booking_id,stop_order,kind,location_name,place_id,latitude,longitude,leg_km,leg_minutes) VALUES (?,?,?,?,?,?,?,?,?)',
        [id, i, i === 0 ? 'pickup' : i === b.stops.length - 1 ? 'drop' : s.kind, s.name, s.placeId ?? null, s.lat ?? null, s.lng ?? null, leg?.km ?? null, leg?.minutes ?? null]);
    }
    for (const vid of b.vehicle_ids) await c.query('INSERT INTO booking_vehicles (booking_id,vehicle_id,start_date,end_date) VALUES (?,?,?,?)', [id, vid, b.start_date, endDate]);
    await c.query('INSERT INTO booking_fare_breakdown (booking_id,source,breakdown,total) VALUES (?,?,?,?)', [id, 'estimate', JSON.stringify(est), est.total]);
    await c.query("INSERT INTO booking_status_history (booking_id,to_status,note) VALUES (?, 'new', 'Booking request submitted')", [id]);
    return { id, reference, token };
  });

  const booking = await one('SELECT * FROM bookings WHERE id=?', [out.id]);
  await notifyBooking(booking, 'booking_created', { total: est.total, customQuote: est.customQuote, offer: b.customer_offer ?? null });
  ok(res, { reference: out.reference, access_token: out.token, status: 'new', estimate: est, offer_noted: b.customer_offer ?? null, whatsapp_link: await customerChatLink(booking, est.total),
    message: 'Quotation request received. Nothing is booked yet — our team will check availability and send you a final quotation.' }, 201);
}));

// Customer view: needs BOTH reference and token (booking refs are guessable on their own)
publicRouter.get('/:reference', wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE reference=?', [req.params.reference]);
  const t = String(req.query.token || '');
  if (!b || t.length !== b.access_token.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(b.access_token))) throw new HttpError(404, 'Booking not found');
  const quote = await one("SELECT quote_number,breakdown,total,valid_until,terms FROM quotations WHERE booking_id=? AND status IN ('sent','accepted') ORDER BY id DESC LIMIT 1", [b.id]);
  const inv = await one('SELECT invoice_number FROM invoices WHERE booking_id=?', [b.id]);
  ok(res, { ...pub(b), customer_accepted: !!b.customer_accepted_at, invoice_number: inv?.invoice_number ?? null, stops: await query('SELECT kind,location_name,leg_km FROM booking_stops WHERE booking_id=? ORDER BY stop_order', [b.id]),
    quotation: quote ? { ...quote, breakdown: json(quote.breakdown) } : null });
}));

// Invoice PDF (confirmed or completed bookings). Needs reference + token, like the quote page.
publicRouter.get('/:reference/invoice.pdf', wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE reference=?', [req.params.reference]);
  const t = String(req.query.token || '');
  if (!b || t.length !== b.access_token.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(b.access_token))) throw new HttpError(404, 'Booking not found');
  const inv = await one('SELECT * FROM invoices WHERE booking_id=?', [b.id]);
  if (!inv || !['confirmed', 'completed'].includes(b.status)) throw new HttpError(404, 'The invoice is not ready yet');
  res.setHeader('Content-Type', 'application/pdf');
  // The website shows this PDF inside its own page (invoice preview). The backend is on another address, so it must
  // allow being framed by the website, otherwise the browser says "refused to connect". Only this route is opened up.
  res.removeHeader('X-Frame-Options');
  res.setHeader('Content-Security-Policy', `frame-ancestors 'self' ${env.corsOrigins.join(' ')}`);
  // Which document: the original (issued at confirmation) or, once the trip is completed, the final one. Pending extras are never shown.
  const which = inv.status === 'final' && req.query.doc !== 'original' ? 'final' : 'original';
  res.setHeader('Content-Disposition', `inline; filename="${which === 'final' && inv.final_invoice_number ? inv.final_invoice_number : inv.invoice_number}.pdf"`);
  const sum = await paymentSummary(inv.id, which === 'final' ? inv.total : inv.original_total ?? inv.total);
  renderInvoicePdf(inv, res, which, sum);
}));

// Customer accepts the quotation we sent (link in the WhatsApp/email). This only records acceptance;
// the booking is confirmed by the owner after the vehicle availability check.
publicRouter.post('/:reference/accept', wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE reference=?', [req.params.reference]);
  const t = String(req.query.token || req.body?.token || '');
  if (!b || t.length !== b.access_token.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(b.access_token))) throw new HttpError(404, 'Booking not found');
  if (b.status !== 'quote_sent') throw new HttpError(400, 'There is no price waiting for your reply on this request');
  if (b.customer_accepted_at) return ok(res, { accepted: true });
  await query('UPDATE bookings SET customer_accepted_at=NOW() WHERE id=?', [b.id]);
  await query("INSERT INTO booking_status_history (booking_id,from_status,to_status,note) VALUES (?,?,?,?)", [b.id, b.status, b.status, 'Customer accepted the price']);
  await notifyBooking(b, 'customer_accepted');
  ok(res, { accepted: true });
}));

/* ---------------- Admin ---------------- */
export const adminRouter = Router();
adminRouter.use(requireAdmin);

adminRouter.get('/', wrap(async (req, res) => {
  const { status, service, q, from, to } = req.query, w = ['1=1'], p = [];
  const sts = String(status || '').split(',').filter((x) => STATUSES.includes(x)); // "rejected,cancelled" works too
  if (sts.length) { w.push('b.status IN (?)'); p.push(sts); }
  if (service) { w.push('b.service_code=?'); p.push(service); }
  if (from) { w.push('b.start_date>=?'); p.push(from); }
  if (to) { w.push('b.start_date<=?'); p.push(to); }
  if (q) { w.push('(b.reference LIKE ? OR b.customer_name LIKE ? OR b.customer_mobile LIKE ?)'); p.push(...Array(3).fill(`%${q}%`)); }
  const page = Math.max(1, +req.query.page || 1), size = Math.min(100, +req.query.size || 20);
  // new requests first, then by trip date
  const rows = await query(`${CARD_SQL} WHERE ${w.join(' AND ')} ORDER BY (b.status='new') DESC, b.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]);
  const [{ n }] = await query(`SELECT COUNT(*) n FROM bookings b WHERE ${w.join(' AND ')}`, p);
  const counts = Object.fromEntries((await query('SELECT status, COUNT(*) n FROM bookings GROUP BY status')).map((c) => [c.status, c.n]));
  ok(res, { items: rows, total: n, page, size, counts });
}));

// Selected vehicles + whether each is really free for this booking's dates right now
async function bookingVehicles(b) {
  const vs = await query('SELECT bv.*,v.name,v.seats FROM booking_vehicles bv JOIN vehicles v ON v.id=bv.vehicle_id WHERE bv.booking_id=?', [b.id]);
  const free = new Set(await freeVehicleIds(b.start_date, b.return_date || b.start_date, { ids: vs.map((v) => v.vehicle_id), excludeBookingId: b.id }));
  return vs.map((v) => ({ ...v, available: free.has(v.vehicle_id) }));
}

/** What has been paid on an invoice. Refunds reduce it; voided entries are ignored. */
async function paymentSummary(invoiceId, total) {
  const rows = await query('SELECT * FROM payments WHERE invoice_id=? ORDER BY paid_on DESC, id DESC', [invoiceId]);
  const live = rows.filter((p) => !p.voided_at);
  const net = (list) => +list.reduce((t, p) => t + (p.kind === 'refund' ? -1 : 1) * Number(p.amount), 0).toFixed(2);
  const paid = net(live.filter((p) => p.verified_at)); // only money an admin has VERIFIED counts as paid
  const unverified = net(live.filter((p) => !p.verified_at)); // entered, waiting for verification
  const balance = +(Number(total) - paid).toFixed(2);
  const payment_status = paid >= Number(total) && paid > 0 ? (paid > Number(total) ? 'overpaid' : 'paid') : paid > 0 ? 'partly_paid' : unverified > 0 ? 'pending_verification' : 'unpaid';
  return { paid, unverified, recorded: +(paid + unverified).toFixed(2), balance, payment_status, payments: rows };
}

adminRouter.get('/:id', wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE id=?', [req.params.id]);
  if (!b) throw new HttpError(404, 'Booking not found');
  const j = (v) => json(v);
  ok(res, { ...b, service_details: j(b.service_details),
    stops: await query('SELECT * FROM booking_stops WHERE booking_id=? ORDER BY stop_order', [b.id]),
    vehicles: await bookingVehicles(b),
    invoice: await (async () => { const v = await one('SELECT * FROM invoices WHERE booking_id=?', [b.id]); return v ? { id: v.id, invoice_number: v.invoice_number, base_subtotal: v.base_subtotal, subtotal: v.subtotal, gst_percent: v.gst_percent, gst: v.gst, total: v.total, adjustments: json(v.adjustments) ?? [], issued_at: v.issued_at,
      original_subtotal: v.original_subtotal, original_gst: v.original_gst, original_total: v.original_total, final_invoice_number: v.final_invoice_number,
      extras_status: v.extras_status, extras_confirmed_at: v.extras_confirmed_at, extras_confirmed_by_name: v.extras_confirmed_by ? (await one('SELECT name FROM admin_users WHERE id=?', [v.extras_confirmed_by]))?.name ?? null : null,
      customer_approved_at: v.customer_approved_at, customer_approval_method: v.customer_approval_method, customer_approval_note: v.customer_approval_note,
      message_prepared_at: v.message_prepared_at, sent_via: v.sent_via, status: v.status, sent_at: v.sent_at, finalized_at: v.finalized_at, updated_at: v.updated_at, ...(await paymentSummary(v.id, v.total)) } : null; })(),
    usage_config: await usageConfigFor(b.id),
    // local rental / corporate half-day & full-day: the vehicle's own extra km / hour charge, else the package's; other services: the vehicle's outstation rates
    extra_rates: b.local_package_id
      ? await one(`SELECT IF(lve.extra_km_rate>0, lve.extra_km_rate, lp.extra_km_rate) extra_km, IF(lve.extra_hour_rate>0, lve.extra_hour_rate, lp.extra_hour_rate) extra_hour
          FROM local_packages lp JOIN booking_vehicles bv ON bv.booking_id=? LEFT JOIN local_vehicle_extras lve ON lve.vehicle_id=bv.vehicle_id WHERE lp.id=? LIMIT 1`, [b.id, b.local_package_id])
      : await one("SELECT IF(vp.extra_km_rate>0, vp.extra_km_rate, vp.per_km_rate) extra_km, vp.extra_hour_rate extra_hour FROM booking_vehicles bv JOIN vehicle_pricing vp ON vp.vehicle_id=bv.vehicle_id AND vp.service_code=? AND vp.is_active=1 AND vp.approved_at IS NOT NULL WHERE bv.booking_id=? LIMIT 1", [b.service_code, b.id]),
    fares: (await query('SELECT * FROM booking_fare_breakdown WHERE booking_id=? ORDER BY id', [b.id])).map((f) => ({ ...f, breakdown: j(f.breakdown) })),
    quotations: (await query('SELECT * FROM quotations WHERE booking_id=? ORDER BY id DESC', [b.id])).map((f) => ({ ...f, breakdown: j(f.breakdown) })),
    history: await query('SELECT h.*,a.name changed_by_name FROM booking_status_history h LEFT JOIN admin_users a ON a.id=h.changed_by WHERE booking_id=? ORDER BY h.id', [b.id]),
  });
}));

adminRouter.patch('/:id/status', validate(z.object({ status: z.enum(STATUSES), note: z.string().max(500).optional() })), wrap(async (req, res) => {
  const { status, note } = req.body;
  if (status === 'quote_sent') throw new HttpError(400, 'Use “Send quotation” to send the price. The status changes by itself.');
  if (['rejected', 'cancelled'].includes(status) && (note ?? '').trim().length < 3) throw new HttpError(400, 'Please write a short reason (at least 3 letters).');
  if (status === 'confirmed' && !['manager', 'super_admin'].includes(req.admin.role)) throw new HttpError(403, 'Only managers can confirm bookings');
  let invoice = null;
  const booking = await tx(async (c) => {
    const [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (!FLOW[b.status].includes(status)) throw new HttpError(400, `Cannot move booking from ${b.status} to ${status}`);
    if (status === 'confirmed') {
      if (!b.customer_accepted_at) throw new HttpError(400, 'The customer has not accepted the price yet. Record their acceptance first.');
      const vs = await c.query('SELECT vehicle_id,start_date,end_date FROM booking_vehicles WHERE booking_id=?', [b.id]);
      await c.query('SELECT id FROM vehicles WHERE id IN (?) FOR UPDATE', [vs[0].map((v) => v.vehicle_id)]); // serialise concurrent confirms
      const ids = vs[0].map((v) => v.vehicle_id);
      const free = await freeVehicleIds(vs[0][0].start_date, vs[0][0].end_date, { ids, excludeBookingId: b.id, conn: c });
      if (free.length !== ids.length) throw new HttpError(409, 'A vehicle is no longer available for these dates (overlapping confirmed booking or block)');
      await c.query('UPDATE booking_vehicles SET is_confirmed=1, hold_until=NULL WHERE booking_id=?', [b.id]);
      invoice = await createInvoice(c, b, req.admin.id);
    }
    if (status === 'completed') {
      const [[pend]] = await c.query("SELECT extras_status FROM invoices WHERE booking_id=?", [b.id]);
      if (pend?.extras_status === 'pending') throw new HttpError(400, 'There are extra charges waiting for your confirmation. Confirm them (or remove them) before completing the trip, so the final invoice is correct.');
      await c.query("UPDATE invoices SET status='final', finalized_at=NOW(), final_invoice_number=CONCAT(invoice_number,'-F') WHERE booking_id=? AND status='issued'", [b.id]); // the final invoice is locked when the trip is completed
      [[invoice]] = await c.query('SELECT * FROM invoices WHERE booking_id=?', [b.id]);
    }
    if (['cancelled', 'rejected'].includes(status)) await c.query('UPDATE booking_vehicles SET is_confirmed=0, hold_until=NULL WHERE booking_id=?', [b.id]);
    await c.query('UPDATE bookings SET status=? WHERE id=?', [status, b.id]);
    await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, status, note?.trim() || null, req.admin.id]);
    return { ...b, status, prev: b.status };
  });
  // the customer is only messaged for "checking availability" the first time (not when a sent price is re-opened)
  if (EVENT[status] && !(status === 'pending_confirmation' && booking.prev !== 'new')) await notifyBooking(booking, EVENT[status], { invoice, reason: note?.trim() });
  ok(res, { status });
}));

// Step 1 of the quote workflow: admin confirms the chosen vehicle(s) are free for the trip dates.
adminRouter.post('/:id/confirm-availability', wrap(async (req, res) => {
  await tx(async (c) => {
    const [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (!['pending_confirmation', 'quote_sent'].includes(b.status)) throw new HttpError(400, b.status === 'new' ? 'Start checking availability first.' : 'Availability can only be confirmed while the request is open.');
    const [vs] = await c.query('SELECT vehicle_id,start_date,end_date FROM booking_vehicles WHERE booking_id=?', [b.id]);
    if (!vs.length) throw new HttpError(400, 'No vehicle is selected for this request.');
    const ids = vs.map((v) => v.vehicle_id);
    const free = await freeVehicleIds(vs[0].start_date, vs[0].end_date, { ids, excludeBookingId: b.id, conn: c });
    if (free.length !== ids.length) throw new HttpError(409, 'A selected vehicle is not free on these dates. Choose another vehicle or decline the request.');
    await c.query('UPDATE bookings SET availability_confirmed_at=COALESCE(availability_confirmed_at,NOW()) WHERE id=?', [b.id]);
    await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, 'Vehicle availability confirmed', req.admin.id]);
  });
  ok(res, { availability_confirmed: true });
}));

// Admin records that the customer agreed (e.g. replied "OK" on WhatsApp / phone)
adminRouter.post('/:id/customer-accepted', wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE id=?', [req.params.id]);
  if (!b) throw new HttpError(404, 'Booking not found');
  if (b.status !== 'quote_sent') throw new HttpError(400, 'Send the price to the customer first');
  await query('UPDATE bookings SET customer_accepted_at=COALESCE(customer_accepted_at,NOW()) WHERE id=?', [b.id]);
  await query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, 'Customer accepted the price (recorded by admin)', req.admin.id]);
  ok(res, { accepted: true });
}));

adminRouter.patch('/:id/notes', validate(z.object({ admin_notes: z.string().max(3000) })), wrap(async (req, res) => {
  await query('UPDATE bookings SET admin_notes=? WHERE id=?', [req.body.admin_notes, req.params.id]); ok(res, { saved: true });
}));

// Local rental: the real km / hours of the trip -> extra charges using the package that was QUOTED (never today's prices).
async function usageConfigFor(bookingId) {
  const f = await one('SELECT breakdown FROM booking_fare_breakdown WHERE booking_id=? AND source=\'estimate\' ORDER BY id LIMIT 1', [bookingId]); // the package as it was quoted
  const list = json(f?.breakdown)?.vehicles ?? [];
  const v = list[0];
  return v?.engine === 'local' && v.config ? { package: v.config.package, hours: v.config.hours, included_km: v.config.included_km, extra_km_rate: v.config.extra_km_rate, extra_hour_rate: v.config.extra_hour_rate, package_price: v.config.package_price, vehicles: list.length } : null;
}
/** Extra km / hours beyond the booked package, at the rates that were quoted. Pure calculation: nothing is saved. */
function usageLines(cfg, actualKm, actualHours) {
  const extraKm = Math.max(0, +(actualKm - Number(cfg.included_km)).toFixed(1));
  const extraHours = Math.max(0, Math.ceil(actualHours - Number(cfg.hours) - 1e-9)); // every started hour beyond the package counts as one hour
  const kmRate = Number(cfg.extra_km_rate), hrRate = Number(cfg.extra_hour_rate), lines = [], warnings = [];
  if (extraKm > 0) { if (kmRate > 0) lines.push({ label: `Extra distance: ${extraKm} km × ₹${kmRate}`, amount: +(extraKm * kmRate).toFixed(2) }); else warnings.push('No price per extra km is set for this package.'); }
  if (extraHours > 0) { if (hrRate > 0) lines.push({ label: `Extra hours: ${extraHours} hr × ₹${hrRate}`, amount: +(extraHours * hrRate).toFixed(2) }); else warnings.push('No price per extra hour is set for this package.'); }
  return { included_km: Number(cfg.included_km), included_hours: Number(cfg.hours), actual_km: actualKm, actual_hours: actualHours, extra_km: extraKm, extra_hours: extraHours, kmRate, hrRate, lines, warnings };
}
// Calculation only (used by the "Complete trip" form to show the working before anything is saved).
adminRouter.post('/:id/actual-usage', requireRole('manager'), validate(z.object({ actual_km: z.number().min(0).max(5000), actual_hours: z.number().min(0).max(72) })), wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE id=?', [req.params.id]);
  if (!b) throw new HttpError(404, 'Booking not found');
  if (b.status !== 'confirmed') throw new HttpError(400, 'Trip usage can be entered while the booking is confirmed (before it is marked completed).');
  const cfg = await usageConfigFor(b.id);
  if (!cfg) throw new HttpError(400, 'Trip usage applies to local rental packages only.');
  if (cfg.vehicles > 1) throw new HttpError(400, 'This booking has more than one vehicle. Please add the extra charges by hand.');
  ok(res, usageLines(cfg, req.body.actual_km, req.body.actual_hours)); // nothing is stored here
}));

// COMPLETE THE TRIP in one step: record the real km / hours once, confirm the extra charges (the admin's confirmation, NOT the customer's approval),
// lock the final invoice and mark the booking completed. Everything happens together or not at all.
adminRouter.post('/:id/complete-trip', requireRole('manager'), validate(z.object({
  actual_km: z.number().min(0).max(5000).optional(), actual_hours: z.number().min(0).max(72).optional(),
  extras: z.array(z.object({ label: z.string().trim().min(2).max(150), amount: z.number().refine((n) => n !== 0, 'Amount cannot be 0') })).max(20).default([]),
}).refine((d) => (d.actual_km == null) === (d.actual_hours == null), { message: 'Enter both the km driven and the hours used' })), wrap(async (req, res) => {
  const { actual_km, actual_hours } = req.body;
  const out = await tx(async (c) => {
    const [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.status !== 'confirmed') throw new HttpError(400, b.status === 'completed' ? 'This trip is already completed.' : 'Only a confirmed booking can be completed.');
    const [[inv]] = await c.query('SELECT * FROM invoices WHERE booking_id=? FOR UPDATE', [b.id]);
    if (!inv) throw new HttpError(400, 'This booking has no invoice yet.');
    let usage = null;
    if (actual_km != null) {
      const cfg = await usageConfigFor(b.id);
      if (!cfg) throw new HttpError(400, 'Km and hours apply to local rental packages only. Add any extra charge as a line instead.');
      if (cfg.vehicles > 1) throw new HttpError(400, 'This booking has more than one vehicle. Please add the extra charges by hand.');
      usage = usageLines(cfg, actual_km, actual_hours);
    }
    const lines = [...(usage?.lines ?? []), ...req.body.extras];
    const extra = +lines.reduce((t, l) => t + Number(l.amount), 0).toFixed(2);
    const subtotal = +(Number(inv.original_subtotal) + extra).toFixed(2);
    const gst = +(subtotal * Number(inv.gst_percent) / 100).toFixed(2), total = +(subtotal + gst).toFixed(2);
    if (!(total > 0) || total > MAX_PRICE) throw new HttpError(400, 'The final total must be more than ₹0 and within the allowed maximum.');
    const [[pp]] = await c.query("SELECT COALESCE(SUM(IF(kind='refund',-amount,amount)),0) p FROM payments WHERE invoice_id=? AND voided_at IS NULL", [inv.id]);
    if (Number(pp.p) > total + 0.001) throw new HttpError(400, `The final total would be less than the payments already entered (${pp.p}).`);
    if (usage) {
      await c.query('UPDATE bookings SET actual_km=?, actual_hours=? WHERE id=?', [actual_km, actual_hours, b.id]);
      await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, `Trip usage recorded: ${actual_km} km, ${actual_hours} hours (package: ${usage.included_hours} hours / ${usage.included_km} km)`, req.admin.id]);
    }
    if (lines.length) {
      await c.query("UPDATE invoices SET adjustments=?, subtotal=?, gst=?, total=?, extras_status='confirmed', extras_confirmed_by=?, extras_confirmed_at=NOW(), customer_approved_at=NULL, customer_approval_method=NULL, customer_approval_note=NULL, customer_approval_recorded_by=NULL WHERE id=?", [JSON.stringify(lines), subtotal, gst, total, req.admin.id, inv.id]);
      await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, `Extra charges confirmed by ${req.admin.name ?? 'admin'}: ${lines.map((l) => `${l.label} ${l.amount}`).join(', ')}. Bill is now ${total} (booking price ${inv.original_total}). The customer is asked to approve; approval is not recorded yet.`, req.admin.id]);
    } else {
      await c.query("UPDATE invoices SET adjustments=NULL, extras_status='none', extras_confirmed_by=NULL, extras_confirmed_at=NULL, subtotal=original_subtotal, gst=original_gst, total=original_total WHERE id=?", [inv.id]);
    }
    await c.query("UPDATE invoices SET status='final', finalized_at=NOW(), final_invoice_number=CONCAT(invoice_number,'-F') WHERE id=? AND status='issued'", [inv.id]);
    await c.query("UPDATE bookings SET status='completed' WHERE id=?", [b.id]);
    await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, 'completed', lines.length ? 'Trip completed. Final invoice issued with the extra charges.' : 'Trip completed. Final invoice issued (no extra charges).', req.admin.id]);
    const [[fresh]] = await c.query('SELECT * FROM invoices WHERE id=?', [inv.id]);
    return { b: { ...b, status: 'completed' }, invoice: fresh, lines, extra, original: Number(inv.original_total), total };
  });
  if (out.lines.length) await notifyBooking(out.b, 'additional_charges', { invoice: out.invoice, extras: out.lines, extraTotal: out.extra, original: out.original, revised: out.total });
  await notifyBooking(out.b, 'trip_completed', { invoice: out.invoice });
  ok(res, { status: 'completed', total: out.total, original_total: out.original, final_invoice_number: out.invoice.final_invoice_number, extra_charges: out.extra });
}));


// ---- payments on the invoice ----
const paymentBody = z.object({
  kind: z.enum(['advance', 'payment', 'refund']).default('payment'),
  amount: z.number().positive().max(10000000),
  method: z.enum(['cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other']),
  paid_on: z.string().date(),
  reference: z.string().trim().max(100).optional(), note: z.string().trim().max(255).optional(),
});
adminRouter.post('/:id/payments', requireRole('manager'), validate(paymentBody), wrap(async (req, res) => {
  const b = req.body;
  const out = await tx(async (c) => {
    const [[bk]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!bk) throw new HttpError(404, 'Booking not found');
    const [[inv]] = await c.query('SELECT * FROM invoices WHERE booking_id=? FOR UPDATE', [bk.id]);
    if (!inv) throw new HttpError(400, 'Create the invoice first (confirm the booking), then record payments.');
    if (inv.status === 'cancelled') throw new HttpError(400, 'This invoice is cancelled.');
    if (!['confirmed', 'completed'].includes(bk.status)) throw new HttpError(400, 'Payments can be entered only for a confirmed or completed booking.');
    if (b.method !== 'cash' && !b.reference) throw new HttpError(400, 'Enter the transaction reference (UPI, bank or cheque number) so the payment can be verified.');
    if (b.paid_on > new Date().toLocaleDateString('en-CA')) throw new HttpError(400, 'The payment date cannot be in the future.');
    const [rows] = await c.query('SELECT kind,amount FROM payments WHERE invoice_id=? AND voided_at IS NULL', [inv.id]); // verified or not: guards against entering the same money twice
    const paid = rows.reduce((t, p) => t + (p.kind === 'refund' ? -1 : 1) * Number(p.amount), 0);
    if (b.kind === 'refund' ? b.amount > paid + 0.001 : b.amount > Number(inv.total) - paid + 0.001)
      throw new HttpError(400, b.kind === 'refund' ? `You can refund at most ${paid.toFixed(2)} (what was paid).` : `This is more than the balance due (${(Number(inv.total) - paid).toFixed(2)}).`);
    const [r] = await c.query('INSERT INTO payments (booking_id,invoice_id,kind,amount,method,paid_on,reference,note,recorded_by) VALUES (?,?,?,?,?,?,?,?,?)',
      [bk.id, inv.id, b.kind, b.amount, b.method, b.paid_on, b.reference ?? null, b.note ?? null, req.admin.id]);
    await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)',
      [bk.id, bk.status, bk.status, `${b.kind === 'refund' ? 'Refund' : b.kind === 'advance' ? 'Advance' : 'Payment'} of ₹${b.amount} recorded (${b.method})`, req.admin.id]);
    return { id: r.insertId, booking: bk, inv };
  });
  const sum = await paymentSummary(out.inv.id, out.inv.total);
  ok(res, { id: out.id, paid: sum.paid, unverified: sum.unverified, balance: sum.balance, payment_status: sum.payment_status }, 201); // no message to the customer until the payment is verified
}));
adminRouter.delete('/:id/payments/:pid', requireRole('manager'), validate(z.object({ reason: z.string().trim().min(3, 'Say why this entry is being cancelled').max(255) })), wrap(async (req, res) => {
  const p = await one('SELECT * FROM payments WHERE id=? AND booking_id=?', [req.params.pid, req.params.id]);
  if (!p) throw new HttpError(404, 'Payment not found');
  if (p.voided_at) throw new HttpError(400, 'This entry is already cancelled.');
  await query('UPDATE payments SET voided_at=NOW(), void_reason=? WHERE id=?', [req.body.reason, p.id]);
  await query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) SELECT id,status,status,?,? FROM bookings WHERE id=?', [`Payment entry of ₹${p.amount} cancelled: ${req.body.reason}`, req.admin.id, p.booking_id]);
  ok(res, { voided: true });
}));
// An admin verifies that the money really arrived (bank/UPI statement checked, cash counted). Only then it counts as paid.
adminRouter.post('/:id/payments/:pid/verify', requireRole('manager'), validate(z.object({ note: z.string().trim().max(255).optional() })), wrap(async (req, res) => {
  const p = await one('SELECT * FROM payments WHERE id=? AND booking_id=?', [req.params.pid, req.params.id]);
  if (!p) throw new HttpError(404, 'Payment not found');
  if (p.voided_at) throw new HttpError(400, 'This entry was cancelled.');
  if (p.verified_at) throw new HttpError(400, 'This payment is already verified.');
  await query('UPDATE payments SET verified_at=NOW(), verified_by=?, verification_note=? WHERE id=?', [req.admin.id, req.body.note ?? null, p.id]);
  await query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) SELECT id,status,status,?,? FROM bookings WHERE id=?', [`${p.kind === 'refund' ? 'Refund' : 'Payment'} of ₹${p.amount} (${p.method}${p.reference ? `, ref ${p.reference}` : ''}) VERIFIED as received`, req.admin.id, p.booking_id]);
  const b = await one('SELECT * FROM bookings WHERE id=?', [p.booking_id]);
  const inv = await one('SELECT * FROM invoices WHERE id=?', [p.invoice_id]);
  const sum = await paymentSummary(inv.id, inv.total);
  if (p.kind !== 'refund') await notifyBooking(b, 'payment_received', { amount: Number(p.amount), paid: sum.paid, balance: sum.balance, invoice: inv });
  ok(res, { verified: true, paid: sum.paid, balance: sum.balance, payment_status: sum.payment_status });
}));
// Staff confirm they really sent the invoice (WhatsApp / email / by hand). Preparing a message does not count.
adminRouter.post('/:id/invoice/mark-sent', requireRole('manager'), validate(z.object({ via: z.enum(['whatsapp', 'email', 'in_person', 'other']) })), wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE id=?', [req.params.id]);
  if (!b) throw new HttpError(404, 'Booking not found');
  const inv = await one('SELECT * FROM invoices WHERE booking_id=?', [b.id]);
  if (!inv) throw new HttpError(400, 'There is no invoice yet.');
  await query('UPDATE invoices SET sent_at=NOW(), sent_by=?, sent_via=? WHERE id=?', [req.admin.id, req.body.via, inv.id]);
  await query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, `Invoice ${inv.status === 'final' ? inv.final_invoice_number : inv.invoice_number} marked as SENT to the customer via ${req.body.via}`, req.admin.id]);
  ok(res, { sent: true });
}));
// Trip details for the DRIVER with Google Maps links. Like the customer messages, WhatsApp is opened by hand: we prepare the text and the link.
// Permanently removes a booking (for test or duplicate requests). Bookings that carry real money records are protected:
// a payment entry that has not been cancelled, or an invoice that was sent to the customer or finalised, blocks the delete.
// A short record (who, when, why) is kept in booking_deletions.
adminRouter.delete('/:id', requireRole('manager'), validate(z.object({ reason: z.string().trim().min(3, 'Say why this booking is being deleted').max(255) })), wrap(async (req, res) => {
  const out = await tx(async (c) => {
    const [[bk]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!bk) throw new HttpError(404, 'Booking not found');
    const [[pay]] = await c.query('SELECT COUNT(*) n FROM payments WHERE booking_id=? AND voided_at IS NULL', [bk.id]);
    if (pay.n > 0) throw new HttpError(400, 'This booking has payment entries, so it cannot be deleted. Cancel the booking instead (cancel the payment entries first if they were a mistake).');
    const [[inv]] = await c.query('SELECT total,status,sent_at FROM invoices WHERE booking_id=?', [bk.id]);
    if (inv && (inv.sent_at || inv.status === 'final')) throw new HttpError(400, 'An invoice was already sent or finalised for this booking, so it cannot be deleted. Cancel the booking instead.');
    await c.query('INSERT INTO booking_deletions (booking_id,reference,customer_name,customer_mobile,service_code,status,total,reason,deleted_by) VALUES (?,?,?,?,?,?,?,?,?)',
      [bk.id, bk.reference, bk.customer_name ?? null, bk.customer_mobile ?? null, bk.service_code ?? null, bk.status, inv?.total ?? null, req.body.reason, req.admin.id]);
    await c.query('DELETE FROM bookings WHERE id=?', [bk.id]); // stops, vehicles, fare lines, history, invoice and messages go with it (ON DELETE CASCADE)
    return bk.reference;
  });
  ok(res, { deleted: true, reference: out });
}));
adminRouter.post('/:id/driver-message', requireRole('manager'), validate(z.object({
  driver_name: z.string().trim().min(2, 'Enter the driver name').max(100),
  driver_mobile: z.string().trim().min(10).max(20),
})), wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE id=?', [req.params.id]);
  if (!b) throw new HttpError(404, 'Booking not found');
  if (b.status !== 'confirmed') throw new HttpError(400, 'Trip details can be sent to the driver only for a confirmed booking.');
  if (!waNumber(req.body.driver_mobile)) throw new HttpError(400, 'Enter a valid WhatsApp number for the driver (10 digits).');
  const stops = await query('SELECT * FROM booking_stops WHERE booking_id=? ORDER BY stop_order', [b.id]);
  const vehicles = await query('SELECT v.name FROM booking_vehicles bv JOIN vehicles v ON v.id=bv.vehicle_id WHERE bv.booking_id=?', [b.id]);
  const text = buildDriverMessage({ booking: b, stops, vehicles, driverName: req.body.driver_name });
  const mobile = waNumber(req.body.driver_mobile);
  await query('UPDATE bookings SET driver_name=?, driver_mobile=?, driver_message_at=NOW() WHERE id=?', [req.body.driver_name, mobile, b.id]);
  await query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, `Trip details prepared for driver ${req.body.driver_name} (${mobile})`, req.admin.id]);
  ok(res, { text, link: waLink(mobile, text) });
}));
// Record that the CUSTOMER approved the extra charges (admin confirmation is a different thing). Never automatic.
adminRouter.post('/:id/extras/customer-approval', requireRole('manager'), validate(z.object({ method: z.enum(['whatsapp', 'phone', 'email', 'in_person']), note: z.string().trim().max(255).optional() })), wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE id=?', [req.params.id]);
  if (!b) throw new HttpError(404, 'Booking not found');
  const inv = await one('SELECT * FROM invoices WHERE booking_id=?', [b.id]);
  if (!inv || inv.extras_status !== 'confirmed') throw new HttpError(400, 'Confirm the extra charges first. Then record when the customer approves them.');
  if (inv.customer_approved_at) throw new HttpError(400, 'The customer approval is already recorded.');
  await query('UPDATE invoices SET customer_approved_at=NOW(), customer_approval_method=?, customer_approval_note=?, customer_approval_recorded_by=? WHERE id=?', [req.body.method, req.body.note ?? null, req.admin.id, inv.id]);
  await query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, `Customer APPROVED the extra charges (via ${req.body.method}), recorded by ${req.admin.name ?? 'admin'}${req.body.note ? `: ${req.body.note}` : ''}`, req.admin.id]);
  ok(res, { approved: true });
}));

// Prepare the invoice message for the customer (a WhatsApp link / email). This does NOT mean it was sent: use "mark as sent" once it really was.
adminRouter.post('/:id/invoice/send', requireRole('manager'), wrap(async (req, res) => {
  const b = await one('SELECT * FROM bookings WHERE id=?', [req.params.id]);
  if (!b) throw new HttpError(404, 'Booking not found');
  const inv = await one('SELECT * FROM invoices WHERE booking_id=?', [b.id]);
  if (!inv) throw new HttpError(400, 'There is no invoice to send yet.');
  const sum = await paymentSummary(inv.id, inv.total);
  await notifyBooking(b, 'invoice_sent', { invoice: inv, paid: sum.paid, balance: sum.balance, final: inv.status === 'final' });
  await query('UPDATE invoices SET message_prepared_at=NOW() WHERE id=?', [inv.id]);
  await query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, `Invoice message for ${inv.status === 'final' ? inv.final_invoice_number : inv.invoice_number} prepared (not yet confirmed as sent)`, req.admin.id]);
  ok(res, { prepared: true });
}));
// Create the invoice for a confirmed booking that has none (normally it is created when the booking is confirmed).
adminRouter.post('/:id/invoice', requireRole('manager'), wrap(async (req, res) => {
  const inv = await tx(async (c) => {
    const [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (!['confirmed', 'completed'].includes(b.status)) throw new HttpError(400, 'An invoice can be created once the booking is confirmed.');
    return createInvoice(c, b, req.admin.id);
  });
  ok(res, { invoice_number: inv.invoice_number }, 201);
}));

// Extra charges after the trip (e.g. the customer extended by 40 km). Adds lines to the invoice; the original lines never change.
adminRouter.put('/:id/invoice-extras', requireRole('manager'), validate(z.object({
  extras: z.array(z.object({ label: z.string().trim().min(2).max(150), amount: z.number().refine((n) => n !== 0, 'Amount cannot be 0') })).max(20),
})), wrap(async (req, res) => {
  const out = await tx(async (c) => {
    const [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.status !== 'confirmed') throw new HttpError(400, 'Extra charges can be added only while the booking is confirmed (before the trip is marked completed).');
    const [[inv]] = await c.query('SELECT * FROM invoices WHERE booking_id=? FOR UPDATE', [b.id]);
    if (!inv) throw new HttpError(400, 'This booking has no invoice yet');
    if (inv.status === 'final') throw new HttpError(400, 'The final invoice is locked. Extra charges can no longer be changed.');
    const extra = +req.body.extras.reduce((t, l) => t + l.amount, 0).toFixed(2);
    const subtotal = +(Number(inv.original_subtotal) + extra).toFixed(2);
    const gst = +(subtotal * Number(inv.gst_percent) / 100).toFixed(2), total = +(subtotal + gst).toFixed(2);
    if (!(total > 0) || total > MAX_PRICE) throw new HttpError(400, 'The invoice total must be more than ₹0 and within the allowed maximum.');
    // Saved as PENDING. The issued invoice (and what the customer was told) stays at the original amount until an admin confirms the extras.
    const paidNow = Number((await c.query("SELECT COALESCE(SUM(IF(kind='refund',-amount,amount)),0) p FROM payments WHERE invoice_id=? AND voided_at IS NULL", [inv.id]))[0][0].p);
    if (paidNow > total + 0.001) throw new HttpError(400, `This would make the bill smaller than what is already paid (${paidNow}).`);
    await c.query("UPDATE invoices SET adjustments=?, extras_status=?, extras_confirmed_by=NULL, extras_confirmed_at=NULL, customer_approved_at=NULL, customer_approval_method=NULL, customer_approval_note=NULL, customer_approval_recorded_by=NULL, subtotal=original_subtotal, gst=original_gst, total=original_total WHERE id=?", [JSON.stringify(req.body.extras), req.body.extras.length ? 'pending' : 'none', inv.id]);
    await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)',
      [b.id, b.status, b.status, req.body.extras.length ? `Extra charges saved as PENDING (not on the invoice yet): ${req.body.extras.map((l) => `${l.label} ${l.amount}`).join(', ')}; the total would become ${total}` : 'Extra charges removed', req.admin.id]);
    return { subtotal, gst, total, status: req.body.extras.length ? 'pending' : 'none', original_total: Number(inv.original_total) };
  });
  ok(res, out);
}));

// An admin confirms the pending extra charges: only now do they count towards the bill, and the customer is asked to approve them.
adminRouter.post('/:id/extras/confirm', requireRole('manager'), wrap(async (req, res) => {
  const out = await tx(async (c) => {
    const [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!b) throw new HttpError(404, 'Booking not found');
    const [[inv]] = await c.query('SELECT * FROM invoices WHERE booking_id=? FOR UPDATE', [b.id]);
    if (!inv) throw new HttpError(400, 'This booking has no invoice yet');
    if (inv.status === 'final') throw new HttpError(400, 'The final invoice is locked.');
    if (inv.extras_status !== 'pending') throw new HttpError(400, inv.extras_status === 'confirmed' ? 'These extra charges are already confirmed.' : 'There are no pending extra charges to confirm.');
    const extras = json(inv.adjustments) ?? [];
    const extra = +extras.reduce((t, l) => t + Number(l.amount), 0).toFixed(2);
    const subtotal = +(Number(inv.original_subtotal) + extra).toFixed(2);
    const gst = +(subtotal * Number(inv.gst_percent) / 100).toFixed(2), total = +(subtotal + gst).toFixed(2);
    if (!(total > 0) || total > MAX_PRICE) throw new HttpError(400, 'The invoice total must be more than ₹0 and within the allowed maximum.');
    await c.query("UPDATE invoices SET subtotal=?, gst=?, total=?, extras_status='confirmed', extras_confirmed_by=?, extras_confirmed_at=NOW() WHERE id=?", [subtotal, gst, total, req.admin.id, inv.id]);
    await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)',
      [b.id, b.status, b.status, `Extra charges CONFIRMED by ${req.admin.name ?? 'admin'}: ${extras.map((l) => `${l.label} ${l.amount}`).join(', ')}. Bill is now ${total} (was ${inv.original_total}). Customer asked to approve.`, req.admin.id]);
    return { b, inv, extras, extra, original: Number(inv.original_total), total };
  });
  await notifyBooking(out.b, 'additional_charges', { invoice: out.inv, extras: out.extras, extraTotal: out.extra, original: out.original, revised: out.total });
  ok(res, { status: 'confirmed', total: out.total, original_total: out.original });
}));

// Re-assign vehicles (only while not confirmed)
adminRouter.put('/:id/vehicles', requireRole('manager'), validate(z.object({ vehicle_ids: z.array(z.number().int()).min(1) })), wrap(async (req, res) => {
  await tx(async (c) => {
    const [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (['confirmed', 'completed'].includes(b.status)) throw new HttpError(400, 'Cancel/reopen before changing vehicles');
    const end = b.return_date || b.start_date;
    const free = await freeVehicleIds(b.start_date, end, { ids: req.body.vehicle_ids, excludeBookingId: b.id, conn: c });
    if (free.length !== req.body.vehicle_ids.length) throw new HttpError(409, 'A selected vehicle is unavailable');
    await c.query('DELETE FROM booking_vehicles WHERE booking_id=?', [b.id]);
    if (b.availability_confirmed_at) {
      await c.query('UPDATE bookings SET availability_confirmed_at=NULL WHERE id=?', [b.id]);
      await c.query('INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?,?,?,?)', [b.id, b.status, b.status, 'Vehicle changed: availability must be confirmed again', req.admin.id]);
    }
    for (const v of req.body.vehicle_ids) await c.query('INSERT INTO booking_vehicles (booking_id,vehicle_id,start_date,end_date) VALUES (?,?,?,?)', [b.id, v, b.start_date, end]);
  });
  ok(res, { updated: true });
}));

// Quotation: admin can adjust lines (tolls/parking/discount…) before sending. Totals recomputed server-side.
adminRouter.post('/:id/quotations', requireRole('manager'), validate(z.object({
  lines: z.array(z.object({ label: z.string().min(2).max(150), amount: z.number() })).min(1).max(40),
  gst_percent: z.number().min(0).max(40).default(0), valid_until: z.string().date().optional(), terms: z.string().max(3000).optional(), send: z.boolean().default(false),
})), wrap(async (req, res) => {
  const q = req.body, subtotal = +q.lines.reduce((s, l) => s + l.amount, 0).toFixed(2);
  if (q.lines.some((l) => Math.abs(l.amount) > MAX_PRICE)) throw new HttpError(400, 'One of the amounts is too large. Please check it.');
  const gstAmt = +(subtotal * q.gst_percent / 100).toFixed(2), total = +(subtotal + gstAmt).toFixed(2);
  if (!(total > 0) || total > MAX_PRICE) throw new HttpError(400, `The total must be more than ₹0 and not more than ₹${MAX_PRICE.toLocaleString('en-IN')}.`);
  const validUntil = q.valid_until ?? new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  if (validUntil < new Date().toISOString().slice(0, 10)) throw new HttpError(400, 'The “valid until” date cannot be in the past.');
  let b;
  const id = await tx(async (c) => {
    [[b]] = await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id]); // lock: stops double-clicks racing each other
    if (!b) throw new HttpError(404, 'Booking not found');
    if (['rejected', 'cancelled', 'completed', 'confirmed'].includes(b.status)) throw new HttpError(400, `This booking is ${b.status}, so a price cannot be sent.`);
    if (q.send) {
      if (b.status === 'new') throw new HttpError(400, 'Check vehicle availability first.');
      if (!b.availability_confirmed_at) throw new HttpError(400, 'Confirm that the vehicle is available before sending a price.');
      const [[dup]] = await c.query("SELECT id FROM quotations WHERE booking_id=? AND status='sent' AND total=? AND created_at > (NOW() - INTERVAL 60 SECOND) LIMIT 1", [b.id, total]);
      if (dup) throw new HttpError(409, 'This price was just sent. Please wait a moment before sending it again.');
    }
    const [x] = await c.query('INSERT INTO quotations (booking_id,quote_number,breakdown,total,valid_until,terms,status,sent_at,created_by) VALUES (?,?,?,?,?,?,?,?,?)',
      [b.id, `Q-${Date.now()}`, JSON.stringify({ lines: q.lines, subtotal, gst_percent: q.gst_percent, gst: gstAmt, total }), total, validUntil, q.terms ?? null,
        q.send ? 'sent' : 'draft', q.send ? new Date() : null, req.admin.id]);
    await c.query('UPDATE quotations SET quote_number=? WHERE id=?', [`Q-${new Date().getFullYear()}-${String(x.insertId).padStart(5, '0')}`, x.insertId]);
    await c.query('UPDATE bookings SET total_amount=?, custom_quote=0, customer_accepted_at=IF(?,NULL,customer_accepted_at) WHERE id=?', [total, q.send ? 1 : 0, b.id]);
    if (q.send) await c.query('UPDATE booking_vehicles SET hold_until=? WHERE booking_id=? AND is_confirmed=0', [`${validUntil} 23:59:59`, b.id]);
    await c.query("INSERT INTO booking_fare_breakdown (booking_id,version,source,breakdown,total) VALUES (?,(SELECT COALESCE(MAX(f.version),0)+1 FROM booking_fare_breakdown f WHERE f.booking_id=?),'quotation',?,?)",
      [b.id, b.id, JSON.stringify({ lines: q.lines, subtotal, gst: gstAmt, total }), total]);
    if (q.send && b.status === 'pending_confirmation') {
      await c.query("UPDATE bookings SET status='quote_sent' WHERE id=?", [b.id]);
      await c.query("INSERT INTO booking_status_history (booking_id,from_status,to_status,note,changed_by) VALUES (?,?, 'quote_sent','Quotation sent',?)", [b.id, b.status, req.admin.id]);
    }
    return x.insertId;
  });
  if (q.send) await notifyBooking({ ...b, status: 'quote_sent' }, 'quotation_shared', { total, valid_until: validUntil });
  ok(res, { id, total }, 201);
}));
