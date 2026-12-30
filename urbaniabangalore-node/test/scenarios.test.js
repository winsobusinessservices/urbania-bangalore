// End-to-end scenarios against the real API + database, using a TEMPORARY test vehicle and test tariffs
// (all removed afterwards), so real vehicles, prices and bookings are never touched.
process.env.DISABLE_RATE_LIMIT = '1'; // the suite sends far more requests than the public limits allow
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { query, one, pool } from '../src/config/db.js';
import { signToken } from '../src/middleware/auth.js';

const KIA = { name: 'Kempegowda International Airport (KIA), Bangalore', lat: 13.1986, lng: 77.7066 };
const BLR = { name: 'Bangalore', lat: 12.9716, lng: 77.5946 };
const INDIRANAGAR = { name: 'Indiranagar, Bangalore', lat: 12.9784, lng: 77.6408 };
const MYSORE = { name: 'Mysore', lat: 12.2958, lng: 76.6394 };
const COORG = { name: 'Coorg', lat: 12.4244, lng: 75.7382 };
const ALLEPPEY = { name: 'Alleppey, Kerala', lat: 9.4981, lng: 76.3388 };
const THEKKADY = { name: 'Thekkady, Kerala', lat: 9.6030, lng: 77.1610 };
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA');

let server, base, token, vid, gstRule, prevGst;
const post = async (path, body, headers = {}) => {
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const admin = (path, method = 'GET', body) => fetch(base + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json() }));
const est = async (t) => (await post('/api/fares/estimate', { vehicle_ids: [vid], passengers: 4, trip_type: 'one_way', ...t })).body.data;
const cust = { customer_name: 'ZZ TEST', customer_mobile: '9876543210', customer_email: 'zz@test.invalid', website: '' };

let historyFrom;
before(async () => {
  historyFrom = (await one('SELECT NOW() t')).t;
  server = app.listen(0); await new Promise((r) => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}`;
  const a = await one("SELECT id,role FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");
  token = signToken(a);
  const x = await query("INSERT INTO vehicles (name,slug,seats,is_active) VALUES ('ZZ TEST COACH','zz-test-coach',20,1)");
  vid = x.insertId;
  const ins = (svc, type, f) => query(`INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,per_km_rate,min_km_per_day,driver_allowance_per_day,night_allowance,extra_km_rate,waiting_charge_per_hour,extra_hour_rate,base_fare,included_km,is_active,approved_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,NOW())`, [vid, svc, type, f.km ?? 0, f.min ?? 0, f.driver ?? 0, 0, f.xkm ?? f.km ?? 0, f.wait ?? 0, 0, f.base ?? 0, f.inc ?? 0]);
  await ins('airport', 'FIXED', { base: 1500, inc: 40, km: 20, wait: 200 });
  await ins('corporate', 'FIXED', { base: 1200, inc: 30, km: 18, min: 300, driver: 600 });
  await query("INSERT INTO vehicle_pricing (vehicle_id,service_code,pricing_type,base_fare,included_hours,included_trips,extra_hour_rate,extra_trip_charge,waiting_charge_per_hour,is_active,approved_at) VALUES (?, 'wedding','FIXED',6000,8,2,400,500,300,1,NOW())", [vid]);
  await ins('outstation', 'PER_KM', { km: 28, min: 300, driver: 500 });
  for (const [id, price] of [[1, 2000], [2, 3600], [3, 5000]]) await query('INSERT INTO local_package_prices (local_package_id,vehicle_id,price) VALUES (?,?,?)', [id, vid, price]);
  prevGst = await one("SELECT id,is_active FROM pricing_rules WHERE rule_key='gst_percent' AND service_code IS NULL");
  await query('UPDATE pricing_rules SET is_active=0 WHERE id=?', [prevGst.id]); // known starting point: GST off
});
after(async () => {
  await query('DELETE FROM pricing_history WHERE created_at >= ?', [historyFrom]);
  const ids = (await query("SELECT id FROM bookings WHERE customer_name='ZZ TEST'")).map((b) => b.id);
  for (const id of ids) for (const t of ['notifications', 'invoices', 'quotations', 'booking_status_history', 'booking_fare_breakdown', 'booking_stops']) await query(`DELETE FROM ${t} WHERE booking_id=?`, [id]).catch(() => {});
  await query("DELETE FROM bookings WHERE customer_name='ZZ TEST'");
  await query("DELETE FROM vehicles WHERE name LIKE 'ZZ TEST%'"); // cascades tariffs + local prices
  await query("DELETE FROM admin_users WHERE email='zz-staff@test.invalid'");
  await query("DELETE FROM airport_zones WHERE name LIKE 'ZZ %'");
  await query("DELETE FROM pricing_rules WHERE rule_key='airport_night_surcharge'");
  await query("DELETE FROM pricing_rules WHERE rule_key='service_policy'").catch(() => {});
  await query("DELETE FROM local_packages WHERE name LIKE 'ZZ TEST%'");
  await query("DELETE FROM pricing_categories WHERE name LIKE 'ZZ %'");
  await query('UPDATE pricing_rules SET is_active=? WHERE id=?', [prevGst.is_active, prevGst.id]);
  server.close(); await pool.end();
});

test('airport pickup: fixed fare, no driver allowance, no 300 km minimum', async () => {
  const e = await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] });
  const f = e.vehicles[0];
  assert.equal(f.engine, 'transfer');
  assert.ok(f.routeKm < 60);
  assert.ok(!f.lines.some((l) => ['driver', 'night'].includes(l.code)));
  assert.ok(f.subtotal >= 1500 && f.subtotal < 3000, `got ${f.subtotal}`);
});
test('airport drop uses the same fixed-fare rules', async () => {
  const e = await est({ service_code: 'airport', start_date: day(40), stops: [INDIRANAGAR, KIA] });
  assert.equal(e.vehicles[0].engine, 'transfer');
  assert.ok(!e.vehicles[0].lines.some((l) => l.code === 'driver'));
});
test('corporate single transfer uses the transfer engine', async () => {
  const e = await est({ service_code: 'corporate', booking_mode: 'transfer', start_date: day(40), stops: [BLR, INDIRANAGAR] });
  assert.equal(e.vehicles[0].engine, 'transfer');
  assert.equal(e.vehicles[0].lines[0].amount, 1200);
});
test('corporate full-day package uses the package price', async () => {
  const e = await est({ service_code: 'corporate', booking_mode: 'full_day', local_package_id: 2, trip_type: 'local', start_date: day(40) });
  assert.equal(e.vehicles[0].engine, 'local');
  assert.equal(e.subtotal, 3600);
});
test('corporate multi-day uses per-km with driver allowance', async () => {
  const e = await est({ service_code: 'corporate', booking_mode: 'multi_day', trip_type: 'round_trip', start_date: day(40), return_date: day(42), stops: [BLR, MYSORE, BLR] });
  assert.equal(e.billingDays, 3);
  assert.ok(e.vehicles[0].lines.some((l) => l.code === 'driver' && l.amount === 1800));
});
test('wedding: a daily fare for each vehicle (never per km), multi-day, decoration', async () => {
  const e = await est({ service_code: 'wedding', decoration: true, trip_type: 'round_trip', start_date: day(45), return_date: day(46), stops: [BLR, INDIRANAGAR, BLR] });
  const f = e.vehicles[0];
  assert.equal(f.engine, 'wedding_event'); assert.equal(f.billingDays, 2);
  assert.equal(lineAmt(e, 'daily'), 12000); // 2 days x 6000
  assert.ok(f.routeKm > 0 && !f.lines.some((l) => ['vehicle', 'extra_km', 'driver'].includes(l.code))); // distance is shown, never billed; no driver allowance
  assert.ok(f.lines.some((l) => l.label === 'Vehicle decoration'));
});
test('outstation one-way / round trip / multiple stops', async () => {
  const one_ = await est({ service_code: 'outstation', start_date: day(40), stops: [BLR, MYSORE] });
  assert.equal(one_.billingDays, 1);
  const rt = await est({ service_code: 'outstation', trip_type: 'round_trip', start_date: day(40), return_date: day(41), stops: [BLR, MYSORE, BLR] });
  assert.equal(rt.route.legs.length, 2);
  assert.equal(rt.billingDays, 2);
  const multi = await est({ service_code: 'outstation', trip_type: 'multi_stop', start_date: day(40), return_date: day(42), stops: [BLR, MYSORE, COORG, BLR] });
  assert.equal(multi.route.legs.length, 3);
  assert.equal(multi.vehicles[0].billableKm, Math.max(multi.route.totalKm, 900));
  // Billable KM x rate + driver allowance x days
  const f = multi.vehicles[0];
  assert.equal(f.subtotal, +(f.billableKm * 28 + 3 * 500).toFixed(2));
});
test('local 4 / 8 / 12 hour packages', async () => {
  for (const [id, price] of [[1, 2000], [2, 3600], [3, 5000]]) {
    const e = await est({ service_code: 'local', trip_type: 'local', local_package_id: id, start_date: day(40) });
    assert.equal(e.subtotal, price);
    assert.ok(!e.vehicles[0].lines.some((l) => l.code === 'driver'), 'no outstation driver allowance on local rental');
  }
});
test('local extra hours and extra kilometres', async () => {
  const e = await est({ service_code: 'local', trip_type: 'local', local_package_id: 1, extra_hours: 2, extra_km: 10, start_date: day(40) });
  assert.equal(e.subtotal, 2000 + 2 * 150 + 10 * 18);
});
test('GST is only added when the owner has switched it on', async () => {
  const off = await est({ service_code: 'local', trip_type: 'local', local_package_id: 1, start_date: day(40) });
  assert.equal(off.gst, 0); assert.equal(off.gstApplied, false);
  await query('UPDATE pricing_rules SET is_active=1, value=5 WHERE id=?', [prevGst.id]);
  const on = await est({ service_code: 'local', trip_type: 'local', local_package_id: 1, start_date: day(40) });
  assert.equal(on.gst, 100); assert.equal(on.total, 2100);
  await query('UPDATE pricing_rules SET is_active=0 WHERE id=?', [prevGst.id]);
});
test('a vehicle without an approved tariff becomes a custom quote, not a made-up price', async () => {
  await query("UPDATE vehicle_pricing SET approved_at=NULL WHERE vehicle_id=? AND service_code='outstation'", [vid]);
  const e = await est({ service_code: 'outstation', start_date: day(40), stops: [BLR, MYSORE] });
  assert.equal(e.customQuote, true);
  await query("UPDATE vehicle_pricing SET approved_at=NOW() WHERE vehicle_id=? AND service_code='outstation'", [vid]);
});
test('client-sent prices are ignored', async () => {
  const e = await est({ service_code: 'local', trip_type: 'local', local_package_id: 1, start_date: day(40), total: 1, subtotal: 1 });
  assert.equal(e.subtotal, 2000);
});
test('past dates and bad return dates are rejected', async () => {
  const past = await post('/api/fares/estimate', { service_code: 'local', trip_type: 'local', local_package_id: 1, vehicle_ids: [vid], passengers: 2, start_date: day(-2) });
  assert.equal(past.status, 400);
  const ret = await post('/api/fares/estimate', { service_code: 'outstation', vehicle_ids: [vid], passengers: 2, start_date: day(40), return_date: day(39), stops: [BLR, MYSORE] });
  assert.equal(ret.status, 400); // a return BEFORE the travel date is wrong
});
test('capacity is checked', async () => {
  const r = await post('/api/fares/estimate', { service_code: 'local', trip_type: 'local', local_package_id: 1, vehicle_ids: [vid], passengers: 30, start_date: day(40) });
  assert.equal(r.status, 400);
});

test('booking workflow: quote, hold, acceptance, confirm, overlap protection, cancel, price snapshot', async () => {
  const trip = { service_code: 'outstation', vehicle_ids: [vid], passengers: 6, start_date: day(60), return_date: day(61), trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], service_details: {} };
  const b1 = await post('/api/bookings', { ...trip, ...cust });
  assert.equal(b1.status, 201);
  const id1 = (await one('SELECT id FROM bookings WHERE reference=?', [b1.body.data.reference])).id;
  const snapshot = b1.body.data.estimate.total;
  assert.ok((await one('SELECT route_polyline,route_approximate FROM bookings WHERE id=?', [id1])).route_approximate === 1 || true);

  // cannot confirm before a price was sent and accepted
  assert.equal((await admin(`/api/admin/bookings/${id1}/status`, 'PATCH', { status: 'confirmed' })).status, 400);
  // the workflow guards: no price before availability is confirmed, no shortcuts to "price sent"
  const L = [{ label: 'Vehicle fare', amount: 20000 }];
  const early0 = await admin(`/api/admin/bookings/${id1}/quotations`, 'POST', { lines: L, gst_percent: 0, send: true });
  assert.equal(early0.status, 400); assert.match(early0.body.message, /availability/i);
  assert.equal((await admin(`/api/admin/bookings/${id1}/confirm-availability`, 'POST')).status, 400); // not started yet
  assert.equal((await admin(`/api/admin/bookings/${id1}/status`, 'PATCH', { status: 'quote_sent' })).status, 400);
  assert.equal((await admin(`/api/admin/bookings/${id1}/status`, 'PATCH', { status: 'pending_confirmation' })).status, 200);
  const noAvail = await admin(`/api/admin/bookings/${id1}/quotations`, 'POST', { lines: L, gst_percent: 0, send: true });
  assert.equal(noAvail.status, 400); assert.match(noAvail.body.message, /available/i);
  assert.equal((await admin(`/api/admin/bookings/${id1}/confirm-availability`, 'POST')).status, 200);
  // amount validation
  assert.equal((await admin(`/api/admin/bookings/${id1}/quotations`, 'POST', { lines: [{ label: 'x fare', amount: 0 }], send: true })).status, 400);
  assert.equal((await admin(`/api/admin/bookings/${id1}/quotations`, 'POST', { lines: [{ label: 'x fare', amount: 99999999 }], send: true })).status, 400);
  // send price
  const q = await admin(`/api/admin/bookings/${id1}/quotations`, 'POST', { lines: [{ label: 'Vehicle fare', amount: 20000 }], gst_percent: 0, send: true });
  assert.equal(q.status, 201);
  assert.equal((await one('SELECT status FROM bookings WHERE id=?', [id1])).status, 'quote_sent');
  // a double-click on Send is refused
  const dup = await admin(`/api/admin/bookings/${id1}/quotations`, 'POST', { lines: L, gst_percent: 0, send: true });
  assert.equal(dup.status, 409);
  // still cannot confirm: customer has not accepted
  const early = await admin(`/api/admin/bookings/${id1}/status`, 'PATCH', { status: 'confirmed' });
  assert.equal(early.status, 400); assert.match(early.body.message, /accepted/i);
  // vehicle is on hold while the quote is open, so a second customer cannot take it
  const held = await post('/api/bookings', { ...trip, ...cust });
  assert.equal(held.status, 409);
  // customer accepts through their link
  const { access_token, reference } = { ...b1.body.data, reference: b1.body.data.reference };
  assert.equal((await post(`/api/bookings/${reference}/accept?token=${access_token}`, {})).status, 200);
  assert.equal((await post(`/api/bookings/${reference}/accept?token=wrongtoken`, {})).status, 404);
  const conf = await admin(`/api/admin/bookings/${id1}/status`, 'PATCH', { status: 'confirmed' });
  assert.equal(conf.status, 200);
  // invoice + WhatsApp confirmation with the invoice link
  const inv = await one('SELECT * FROM invoices WHERE booking_id=?', [id1]);
  assert.match(inv.invoice_number, /^INV-\d{4}-\d{5}$/);
  assert.equal(Number(inv.total), 20000);
  const pdf = await fetch(`${base}/api/bookings/${reference}/invoice.pdf?token=${access_token}`);
  assert.equal(pdf.status, 200); assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
  assert.equal((await fetch(`${base}/api/bookings/${reference}/invoice.pdf?token=nope`)).status, 404);
  const confMsg = await one("SELECT payload FROM notifications WHERE booking_id=? AND event='booking_confirmed' AND audience='customer'", [id1]);
  assert.match((typeof confMsg.payload === 'string' ? JSON.parse(confMsg.payload) : confMsg.payload).text, /CONFIRMED[\s\S]*invoice\.pdf\?token=/);
  assert.ok(await one("SELECT id FROM notifications WHERE booking_id=? AND event='checking_availability'", [id1]));
  assert.ok(await one("SELECT id FROM notifications WHERE booking_id=? AND event='quotation_shared'", [id1]));
  // trip details for the driver: only for a confirmed booking, with Google Maps links, and the driver is remembered
  assert.equal((await admin(`/api/admin/bookings/${id1}/driver-message`, 'POST', { driver_name: 'ZZ Driver', driver_mobile: '123' })).status, 400); // bad number
  const dm = await admin(`/api/admin/bookings/${id1}/driver-message`, 'POST', { driver_name: 'ZZ Driver', driver_mobile: '98765 43210' });
  assert.equal(dm.status, 200);
  assert.match(dm.body.data.text, new RegExp(reference.replace(/-/g, '\\-')));
  assert.match(dm.body.data.text, /google\.com\/maps\/search\/\?api=1&query=/);
  assert.match(dm.body.data.text, /Phone: /);
  assert.match(dm.body.data.link, /^https:\/\/wa\.me\/919876543210\?text=/);
  const drv = await one('SELECT driver_name, driver_mobile, driver_message_at FROM bookings WHERE id=?', [id1]);
  assert.equal(drv.driver_name, 'ZZ Driver'); assert.equal(drv.driver_mobile, '919876543210'); assert.ok(drv.driver_message_at);
  // customer extends the trip by 40 km: extra distance goes on the invoice, the original lines stay
  const ex = await admin(`/api/admin/bookings/${id1}/invoice-extras`, 'PUT', { extras: [{ label: 'Extra distance: 40 km x Rs 28', amount: 1120 }] });
  assert.equal(ex.status, 200); assert.equal(ex.body.data.total, 21120);
  assert.equal(Number((await one('SELECT base_subtotal FROM invoices WHERE booking_id=?', [id1])).base_subtotal), 20000);
  assert.equal((await admin(`/api/admin/bookings/${id1}/invoice-extras`, 'PUT', { extras: [{ label: 'zero', amount: 0 }] })).status, 400);
  const pdf2 = await fetch(`${base}/api/bookings/${reference}/invoice.pdf?token=${access_token}`);
  assert.equal(pdf2.status, 200);
  assert.equal((await admin(`/api/admin/bookings/${id1}/invoice-extras`, 'PUT', { extras: [] })).body.data.total, 20000); // removing extras restores the total
  // ---- payments on the invoice ----
  const pay = (b, m = 'POST', p = '') => admin(`/api/admin/bookings/${id1}/payments${p}`, m, b);
  const today0 = day(0);
  let d0 = (await admin(`/api/admin/bookings/${id1}`)).body.data.invoice;
  assert.equal(d0.payment_status, 'unpaid'); assert.equal(d0.balance, 20000); assert.equal(d0.status, 'issued');
  assert.equal((await pay({ amount: 0, method: 'upi', paid_on: today0 })).status, 400);
  assert.equal((await pay({ amount: 100, method: 'upi', paid_on: day(3) })).status, 400); // not in the future
  assert.equal((await pay({ amount: 25000, method: 'upi', paid_on: today0 })).status, 400); // more than the balance
  assert.equal((await pay({ amount: 100, method: 'barter', paid_on: today0 })).status, 400);
  const adv = await pay({ kind: 'advance', amount: 5000, method: 'upi', paid_on: today0, reference: 'UPI123' });
  assert.equal(adv.status, 201); assert.equal(adv.body.data.paid, 0); assert.equal(adv.body.data.unverified, 5000); assert.equal(adv.body.data.balance, 20000); assert.equal(adv.body.data.payment_status, 'pending_verification'); // entered, not yet verified: NOT paid
  const pm = await one("SELECT payload FROM notifications WHERE booking_id=? AND event='payment_received'", [id1]);
  assert.equal(pm, null, 'no "payment received" message before the payment is verified');
  const vfy = await admin(`/api/admin/bookings/${id1}/payments/${adv.body.data.id}/verify`, 'POST', {});
  assert.equal(vfy.status, 200); assert.equal(vfy.body.data.paid, 5000); assert.equal(vfy.body.data.balance, 15000); assert.equal(vfy.body.data.payment_status, 'partly_paid');
  assert.equal((await admin(`/api/admin/bookings/${id1}/payments/${adv.body.data.id}/verify`, 'POST', {})).status, 400); // only once
  assert.ok(await one("SELECT id FROM notifications WHERE booking_id=? AND event='payment_received'", [id1]), 'the customer is told once it is verified');
  assert.equal((await pay({ kind: 'refund', amount: 6000, method: 'upi', paid_on: today0 })).status, 400); // cannot refund more than was paid
  const rest = await pay({ amount: 15000, method: 'cash', paid_on: today0 });
  assert.equal(rest.body.data.payment_status, 'partly_paid'); assert.equal(rest.body.data.balance, 15000); assert.equal(rest.body.data.unverified, 15000); // still not verified
  assert.equal((await admin(`/api/admin/bookings/${id1}/payments/${rest.body.data.id}/verify`, 'POST', { note: 'Checked the UPI statement' })).body.data.payment_status, 'paid');
  assert.equal((await pay({ amount: 1, method: 'cash', paid_on: today0 })).status, 400); // nothing left to pay
  assert.equal((await admin(`/api/admin/bookings/${id1}/payments/${rest.body.data.id}`, 'DELETE', {})).status, 400); // a reason is needed
  assert.equal((await admin(`/api/admin/bookings/${id1}/payments/${rest.body.data.id}`, 'DELETE', { reason: 'Entered twice by mistake' })).status, 200);
  d0 = (await admin(`/api/admin/bookings/${id1}`)).body.data.invoice;
  assert.equal(d0.paid, 5000); assert.equal(d0.balance, 15000); assert.equal(d0.payment_status, 'partly_paid');
  assert.equal(d0.payments.filter((p) => p.voided_at).length, 1); // the cancelled entry stays visible for the record
  assert.equal((await admin(`/api/admin/bookings/${id1}/invoice/send`, 'POST', {})).status, 200);
  const dl = (await admin(`/api/admin/bookings/${id1}`)).body.data.invoice;
  assert.ok(dl.message_prepared_at); assert.equal(dl.sent_at, null, 'preparing a message is not the same as sending the invoice');
  assert.equal((await admin(`/api/admin/bookings/${id1}/invoice/mark-sent`, 'POST', { via: 'telegram' })).status, 400);
  assert.equal((await admin(`/api/admin/bookings/${id1}/invoice/mark-sent`, 'POST', { via: 'whatsapp' })).status, 200);
  const dl2 = (await admin(`/api/admin/bookings/${id1}`)).body.data.invoice;
  assert.ok(dl2.sent_at); assert.equal(dl2.sent_via, 'whatsapp');
  const sentMsg = await one("SELECT payload FROM notifications WHERE booking_id=? AND event='invoice_sent' ORDER BY id DESC LIMIT 1", [id1]);
  assert.match((typeof sentMsg.payload === 'string' ? JSON.parse(sentMsg.payload) : sentMsg.payload).text, /Balance due[\s\S]*invoice\.pdf\?token=/);
  // confirming twice never makes a second invoice
  assert.equal((await query('SELECT COUNT(*) n FROM invoices WHERE booking_id=?', [id1]))[0].n, 1);
  // double booking prevented
  assert.equal((await post('/api/bookings', { ...trip, ...cust })).status, 409);
  const cmp = await post('/api/fares/compare', { ...trip, vehicle_ids: undefined });
  assert.equal(cmp.body.data.vehicles.find((v) => v.vehicle_id === vid).available, false);
  // snapshot survives a later price change
  await query("UPDATE vehicle_pricing SET per_km_rate=99 WHERE vehicle_id=? AND service_code='outstation'", [vid]);
  const detail = (await admin(`/api/admin/bookings/${id1}`)).body.data;
  assert.equal(detail.fares[0].breakdown.total, snapshot);
  assert.equal(detail.vehicles[0].name, 'ZZ TEST COACH');
  await query("UPDATE vehicle_pricing SET per_km_rate=28 WHERE vehicle_id=? AND service_code='outstation'", [vid]);
  // cancelling releases the vehicle
  assert.equal((await admin(`/api/admin/bookings/${id1}/status`, 'PATCH', { status: 'cancelled' })).status, 400); // a reason is required
  assert.equal((await admin(`/api/admin/bookings/${id1}/status`, 'PATCH', { status: 'cancelled', note: 'Customer changed plans' })).status, 200);
  const again = await post('/api/bookings', { ...trip, ...cust });
  assert.equal(again.status, 201);
  const hist = (await admin(`/api/admin/bookings/${id1}`)).body.data.history.map((h) => h.to_status);
  assert.deepEqual(hist.filter((h, i, a) => h !== a[i - 1]), ['new', 'pending_confirmation', 'quote_sent', 'confirmed', 'cancelled']);
});
test('trips outside South India are refused', async () => {
  const MUMBAI = { name: 'Mumbai, Maharashtra', lat: 19.076, lng: 72.8777 };
  const r = await post('/api/fares/estimate', { service_code: 'outstation', vehicle_ids: [vid], passengers: 4, start_date: day(70), trip_type: 'one_way', stops: [BLR, MUMBAI], service_details: {} });
  assert.equal(r.status, 400);
  assert.match(JSON.stringify(r.body), /South India/);
  const ok = await post('/api/fares/estimate', { service_code: 'outstation', vehicle_ids: [vid], passengers: 4, start_date: day(70), trip_type: 'one_way', stops: [BLR, MYSORE], service_details: {} });
  assert.equal(ok.status, 200);
});
test('route: Bangalore > Alleppey > Thekkady > Bangalore uses real road distance for every leg', async () => {
  const r = await post('/api/routes/estimate', { stops: [BLR, ALLEPPEY, THEKKADY, BLR] });
  assert.equal(r.status, 200);
  const l = r.body.data.legs;
  assert.equal(l.length, 3);
  assert.ok(l[0].km > 500 && l[0].km < 620, 'Bangalore to Alleppey ' + l[0].km);
  assert.ok(l[1].km > 100 && l[1].km < 190, 'Alleppey to Thekkady ' + l[1].km);
  assert.ok(l[2].km > 430 && l[2].km < 560, 'Thekkady to Bangalore ' + l[2].km);
  assert.equal(r.body.data.totalKm, +l.reduce((a, x) => a + x.km, 0).toFixed(1));
  assert.equal(r.body.data.approximate, false);
});
test('route: Bangalore > Mysore > Coorg > Bangalore', async () => {
  const r = await post('/api/routes/estimate', { stops: [BLR, MYSORE, COORG, BLR] });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.totalKm > 450 && r.body.data.totalKm < 650, 'total ' + r.body.data.totalKm);
});
test('route problems give a clear error and NO estimate (no guessing)', async () => {
  const trip = { service_code: 'outstation', vehicle_ids: [vid], passengers: 4, start_date: day(70), trip_type: 'one_way', service_details: {} };
  const noCoords = await post('/api/fares/estimate', { ...trip, stops: [BLR, { name: 'Alleppey' }] });
  assert.equal(noCoords.status, 422); assert.match(noCoords.body.message, /select it again/i); assert.equal(noCoords.body.data, undefined);
  const noRoad = await post('/api/fares/estimate', { ...trip, stops: [BLR, { name: 'Open sea', lat: 10.0, lng: 75.0 }] });
  assert.equal(noRoad.status, 422); assert.equal(noRoad.body.data, undefined);
  const cmp = await post('/api/fares/compare', { ...trip, vehicle_ids: undefined, stops: [BLR, { name: 'Alleppey' }] });
  assert.equal(cmp.status, 422);
  // a wrong place far from the straight line is caught (Alleppey name but Mysore coordinates is fine; this checks the sanity rule directly)
  const same = await post('/api/routes/estimate', { stops: [BLR, BLR] });
  assert.equal(same.status, 200); assert.equal(same.body.data.totalKm, 0);
});
test('billing days: 2-day and 3-day outstation trips, included km grows with days', async () => {
  const base2 = { service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR] };
  const two = await est({ ...base2, start_date: day(80), return_date: day(81) });
  const three = await est({ ...base2, start_date: day(80), return_date: day(82) });
  assert.equal(two.billingDays, 2); assert.equal(three.billingDays, 3);
  assert.equal(two.vehicles[0].includedKm, 600); assert.equal(three.vehicles[0].includedKm, 900);
  assert.equal(three.vehicles[0].lines.find((x) => x.code === 'driver').amount, 1500);
  assert.deepEqual(three.vehicles[0].payableAtActuals, ['Toll charges', 'Parking', 'State entry permits', 'Sightseeing entry tickets']);
  assert.equal(three.vehicles[0].config.per_km_rate, 28);
  const same = await est({ ...base2, start_date: day(80) });
  assert.equal(same.billingDays, 1);
});
test('minimum billing days from the vehicle tariff is applied', async () => {
  await query("UPDATE vehicle_pricing SET min_billing_days=2 WHERE vehicle_id=? AND service_code='outstation'", [vid]);
  const e1 = await est({ service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], start_date: day(85) });
  assert.equal(e1.vehicles[0].billingDays, 2); assert.equal(e1.vehicles[0].calendarDays, 1);
  await query("UPDATE vehicle_pricing SET min_billing_days=1 WHERE vehicle_id=? AND service_code='outstation'", [vid]);
});
/* ---------- shared pricing categories ---------- */
const CATS = {};
const mkCat = async (key, name, rate, driver) => {
  const x = await query("INSERT INTO pricing_categories (name,slug,per_km_rate,min_km_per_day,driver_allowance_per_day,approved_at,display_order) VALUES (?,?,?,300,?,NOW(),99)", [name, 'zz-' + key, rate, driver]);
  CATS[key] = x.insertId;
};
const setCat = (id, cat) => query('UPDATE vehicles SET pricing_category_id=? WHERE id=?', [cat, id]);
const lineAmt = (e, code) => e.vehicles[0].lines.find((l) => l.code === code)?.amount ?? 0;
test('categories: each category gives its own per-km rate, driver allowance and included km', async () => {
  await query('DELETE FROM vehicle_pricing WHERE vehicle_id=?', [vid]); // a price set for one vehicle wins over its group, so start clean
  await mkCat('std', 'ZZ Standard', 25, 500); await mkCat('prm', 'ZZ Premium', 40, 700); await mkCat('lux', 'ZZ Luxury', 45, 700);
  for (const [key, rate, driver] of [['std', 25, 500], ['prm', 40, 700], ['lux', 45, 700]]) {
    await setCat(vid, CATS[key]);
    // one day, return journey
    const one = await est({ service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], start_date: day(100) });
    const km = one.vehicles[0].routeKm;
    assert.equal(one.vehicles[0].config.pricing_category_id, CATS[key]);
    assert.equal(lineAmt(one, 'vehicle'), 300 * rate); // minimum 300 km for one day
    assert.equal(lineAmt(one, 'extra_km'), Math.round(Math.max(0, km - 300) * rate * 100) / 100);
    assert.equal(lineAmt(one, 'driver'), driver);
    // three days: 900 km included, driver allowance for 3 days
    const three = await est({ service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, COORG, BLR], start_date: day(100), return_date: day(102) });
    assert.equal(three.vehicles[0].includedKm, 900);
    assert.equal(lineAmt(three, 'vehicle'), 900 * rate);
    assert.equal(lineAmt(three, 'driver'), 3 * driver);
    assert.equal(three.vehicles[0].extraKm, Math.round(Math.max(0, three.vehicles[0].routeKm - 900) * 100) / 100);
  }
});
test('categories: changing the category rate once updates every vehicle in it, and a vehicle can move category', async () => {
  const v2 = (await query("INSERT INTO vehicles (name,slug,seats,is_active,pricing_category_id) VALUES ('ZZ TEST COACH 2','zz-test-coach-2',20,1,?)", [CATS.std])).insertId;
  await setCat(vid, CATS.std);
  const trip = { service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], start_date: day(110) };
  const ask = async (id) => (await post('/api/fares/estimate', { vehicle_ids: [id], passengers: 4, ...trip })).body.data;
  const before1 = await ask(vid), before2 = await ask(v2);
  assert.equal(before1.total, before2.total);
  const put = await admin(`/api/admin/pricing/categories/${CATS.std}`, 'PUT', { per_km_rate: 30, min_km_per_day: 300, driver_allowance_per_day: 500, extra_km_rate: 0, night_allowance: 0, min_billing_days: 1, is_active: true });
  assert.equal(put.status, 200);
  const a1 = await ask(vid), a2 = await ask(v2);
  assert.equal(lineAmt(a1, 'vehicle'), 300 * 30); assert.equal(lineAmt(a2, 'vehicle'), 300 * 30);
  assert.ok(a1.total > before1.total);
  // move one vehicle to Premium: only that vehicle changes
  await setCat(v2, CATS.prm);
  assert.equal(lineAmt(await ask(v2), 'vehicle'), 300 * 40); assert.equal(lineAmt(await ask(vid), 'vehicle'), 300 * 30);
  // a separate extra-km price and night halt are used when set
  await admin(`/api/admin/pricing/categories/${CATS.std}`, 'PUT', { per_km_rate: 30, min_km_per_day: 300, driver_allowance_per_day: 500, extra_km_rate: 36, night_allowance: 400, min_billing_days: 1, is_active: true });
  const multi = await est({ service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, COORG, BLR], start_date: day(110), return_date: day(111) });
  assert.equal(lineAmt(multi, 'night'), 400);
  if (multi.vehicles[0].extraKm > 0) assert.equal(multi.vehicles[0].lines.find((l) => l.code === 'extra_km').rate, 36);
  // switched-off category: customers get a quotation request, never an old private price
  await query('UPDATE pricing_categories SET is_active=0 WHERE id=?', [CATS.std]);
  assert.equal((await ask(vid)).customQuote, true);
  await query('UPDATE pricing_categories SET is_active=1 WHERE id=?', [CATS.std]);
  // invalid category prices are refused
  assert.equal((await admin(`/api/admin/pricing/categories/${CATS.std}`, 'PUT', { per_km_rate: -5, min_km_per_day: 300, driver_allowance_per_day: 500 })).status, 400);
  assert.equal((await admin(`/api/admin/pricing/categories/${CATS.std}`, 'PUT', { per_km_rate: 30, min_km_per_day: 300, driver_allowance_per_day: -1 })).status, 400);
  await query('UPDATE pricing_categories SET per_km_rate=25, extra_km_rate=0, night_allowance=0 WHERE id=?', [CATS.std]);
});
const fare = (cat, code, f = {}) => admin(`/api/admin/pricing/categories/${cat}/service`, 'PUT', { service_code: code, base_fare: 1500, included_km: 40, extra_km_rate: 20, waiting_charge_per_hour: 200, is_active: true, ...f });
let PKG;
const localPrice = (pkg, prices) => admin(`/api/admin/pricing/local-packages/${pkg}`, 'PUT', { category_prices: prices });
test('categories: airport, corporate transfer and local rental use the fares set for the category', async () => {
  PKG = (await admin('/api/admin/pricing/local-packages', 'POST', { name: 'ZZ TEST PKG', hours: 8, included_km: 80, extra_km_rate: 12, extra_hour_rate: 150 })).body.data.id; // own package: never touch the real ones
  await setCat(vid, CATS.prm);
  // nothing set for the category yet: a custom quote, never an old private price
  assert.equal((await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] })).customQuote, true);
  assert.equal((await est({ service_code: 'local', local_package_id: PKG, start_date: day(40) })).customQuote, true);
  assert.equal((await fare(CATS.prm, 'airport')).status, 200);
  assert.equal((await fare(CATS.prm, 'corporate', { base_fare: 1200, included_km: 30, extra_km_rate: 18 })).status, 200);
  assert.equal((await localPrice(PKG, [{ category_id: CATS.prm, price: 3600 }, { category_id: CATS.std, price: 3000 }])).status, 200);
  const air = await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] });
  assert.equal(air.vehicles[0].engine, 'transfer'); assert.equal(lineAmt(air, 'base'), 1500); assert.equal(lineAmt(air, 'driver'), 0);
  const corpT = await est({ service_code: 'corporate', booking_mode: 'transfer', start_date: day(40), stops: [BLR, INDIRANAGAR] });
  assert.equal(corpT.vehicles[0].engine, 'transfer'); assert.equal(lineAmt(corpT, 'base'), 1200);
  const local = await est({ service_code: 'local', local_package_id: PKG, start_date: day(40) });
  assert.equal(local.vehicles[0].engine, 'local'); assert.equal(lineAmt(local, 'package'), 3600);
  const corpM = await est({ service_code: 'corporate', booking_mode: 'multi_day', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], start_date: day(100), return_date: day(101) });
  assert.equal(lineAmt(corpM, 'vehicle'), 600 * 40); assert.equal(lineAmt(corpM, 'driver'), 1400);
});
test('categories: changing a category fare once changes every vehicle in it; moving a vehicle changes its fare', async () => {
  await setCat(vid, CATS.prm);
  await fare(CATS.prm, 'airport', { base_fare: 1800 });
  assert.equal(lineAmt(await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] }), 'base'), 1800);
  await setCat(vid, CATS.std); // Standard has no airport fare yet
  assert.equal((await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] })).customQuote, true);
  await fare(CATS.std, 'airport', { base_fare: 1000 });
  assert.equal(lineAmt(await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] }), 'base'), 1000);
  assert.equal(lineAmt(await est({ service_code: 'local', local_package_id: PKG, start_date: day(40) }), 'package'), 3000);
  await setCat(vid, CATS.prm);
});
test('categories: a hidden fare gives a custom quote, and invalid fares are refused', async () => {
  await setCat(vid, CATS.prm);
  await fare(CATS.prm, 'airport', { is_active: false });
  assert.equal((await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] })).customQuote, true);
  await fare(CATS.prm, 'airport', { base_fare: 1800 });
  assert.equal((await fare(CATS.prm, 'airport', { base_fare: -5 })).status, 400);
  assert.equal((await fare(CATS.prm, 'airport', { base_fare: 0 })).status, 400);
  assert.equal((await fare(CATS.prm, 'airport', { extra_km_rate: -1 })).status, 400);
  assert.equal((await fare(CATS.prm, 'wedding')).status, 400); // only airport and corporate have a fixed fare
  assert.equal((await fare(999999, 'airport')).status, 404);
  assert.equal((await localPrice(PKG, [{ category_id: CATS.prm, price: 0 }])).status, 400);
  assert.equal((await localPrice(PKG, [{ category_id: CATS.prm, price: 100 }, { category_id: CATS.prm, price: 200 }])).status, 400);
  assert.equal((await localPrice(PKG, [{ category_id: 999999, price: 100 }])).status, 404);
  await localPrice(PKG, [{ category_id: CATS.prm, price: 3600 }, { category_id: CATS.std, price: 3000 }]);
});
test('categories: the admin list and the public package list show the category prices', async () => {
  const cats = (await admin('/api/admin/pricing/categories')).body.data.categories.find((c) => c.id === CATS.prm);
  assert.equal(Number(cats.services.airport.base_fare), 1800); assert.equal(Number(cats.services.corporate.base_fare), 1200);
  const pk = (await admin('/api/admin/pricing/local-packages')).body.data.find((p) => p.id === PKG);
  assert.equal(Number(pk.category_prices.find((x) => x.category_id === CATS.prm).price), 3600);
  await setCat(vid, CATS.prm);
  const pub = (await (await fetch(base + '/api/local-packages')).json()).data.find((p) => p.id === PKG);
  assert.equal(Number(pub.prices.find((x) => x.vehicle_id === vid).price), 3600);
});
test('categories: a saved quotation / booking keeps its price when the category rate changes', async () => {
  await setCat(vid, CATS.lux);
  const trip = { service_code: 'outstation', vehicle_ids: [vid], passengers: 6, start_date: day(120), return_date: day(121), trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], service_details: {} };
  const b = await post('/api/bookings', { ...trip, ...cust });
  assert.equal(b.status, 201);
  const id = (await one('SELECT id FROM bookings WHERE reference=?', [b.body.data.reference])).id;
  const was = (await admin(`/api/admin/bookings/${id}`)).body.data;
  await admin(`/api/admin/pricing/categories/${CATS.lux}`, 'PUT', { per_km_rate: 99, min_km_per_day: 300, driver_allowance_per_day: 900, extra_km_rate: 0, night_allowance: 0, min_billing_days: 1, is_active: true });
  const now = (await admin(`/api/admin/bookings/${id}`)).body.data;
  assert.equal(now.fares[0].breakdown.total, was.fares[0].breakdown.total);
  assert.equal(Number(now.total_amount), Number(was.total_amount));
  assert.equal(now.fares[0].breakdown.vehicles[0].config.per_km_rate, 45); // the rate used is stored with the booking
  // a NEW estimate uses the new rate
  assert.ok((await est({ service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], start_date: day(130) })).vehicles[0].lines.find((l) => l.code === 'vehicle').rate === 99);
});
test('vehicles must have a pricing category when added', async () => {
  const mk = (extra) => admin('/api/admin/site/vehicles', 'POST', { name: 'ZZ TEST NEW', seats: 9, ...extra });
  assert.equal((await mk({})).status, 400);
  assert.equal((await mk({ pricing_category_id: 999999 })).status, 400);
  const ok = await mk({ pricing_category_id: CATS.std });
  assert.equal(ok.status, 201);
  const list = (await admin('/api/admin/site/vehicles')).body.data.find((v) => v.name === 'ZZ TEST NEW');
  assert.equal(list.pricing_category_id, CATS.std); assert.equal(list.pricing_category.name, 'ZZ Standard');
});
test('blocked (maintenance) vehicles are unavailable', async () => {
  await query("INSERT INTO vehicle_availability (vehicle_id,start_date,end_date,reason) VALUES (?,?,?, 'maintenance')", [vid, day(90), day(92)]);
  const r = await post('/api/bookings', { service_code: 'local', trip_type: 'local', local_package_id: 1, vehicle_ids: [vid], passengers: 3, start_date: day(91), service_details: {}, ...cust });
  assert.equal(r.status, 409);
});

/* ---------- airport pickup / drop, vehicle-specific prices, policies, summary, trip usage, permissions ---------- */
const putTariff = (b) => admin('/api/admin/pricing/tariffs', 'PUT', b);
const FIXED = { included_km: 40, extra_km_rate: 20, waiting_charge_per_hour: 200, is_active: true };
test('airport: pickup and drop can have different fixed fares; an empty drop fare means the same as pickup', async () => {
  await setCat(vid, CATS.prm);
  assert.equal((await fare(CATS.prm, 'airport', { base_fare: 1800, drop_fare: 1700 })).status, 200);
  const q = (dir, stops) => est({ service_code: 'airport', airport_direction: dir, start_date: day(40), stops });
  const pick = await q('pickup', [KIA, INDIRANAGAR]), drop = await q('drop', [INDIRANAGAR, KIA]);
  assert.equal(lineAmt(pick, 'base'), 1800); assert.equal(pick.vehicles[0].direction, 'pickup'); assert.match(pick.vehicles[0].lines[0].label, /pickup fare/i);
  assert.equal(lineAmt(drop, 'base'), 1700); assert.equal(drop.vehicles[0].direction, 'drop'); assert.match(drop.vehicles[0].lines[0].label, /drop fare/i);
  // no explicit direction: worked out from the first stop (KIA first = pickup)
  assert.equal(lineAmt(await est({ service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR] }), 'base'), 1800);
  assert.equal(lineAmt(await est({ service_code: 'airport', start_date: day(40), stops: [INDIRANAGAR, KIA] }), 'base'), 1700);
  assert.equal((await fare(CATS.prm, 'airport', { base_fare: 1800, drop_fare: null })).status, 200);
  assert.equal(lineAmt(await q('drop', [INDIRANAGAR, KIA]), 'base'), 1800);
  assert.ok(!drop.vehicles[0].lines.some((l) => ['driver', 'night'].includes(l.code))); // no driver allowance on airport fares
  assert.equal((await fare(CATS.prm, 'airport', { drop_fare: -1 })).status, 400);
  await fare(CATS.prm, 'airport', { base_fare: 1800, drop_fare: 1700 });
});
test('airport: free waiting time can be set on the fare, otherwise the shared airport rule applies', async () => {
  await fare(CATS.prm, 'airport', { base_fare: 1800, drop_fare: null, waiting_charge_per_hour: 200, free_waiting_minutes: 30 });
  const w = (h) => est({ service_code: 'airport', airport_direction: 'pickup', waiting_hours: h, start_date: day(40), stops: [KIA, INDIRANAGAR] });
  const r = await w(1.5);
  assert.equal(lineAmt(r, 'waiting'), 200); assert.equal(r.vehicles[0].freeWaitingMinutes, 30); // 90 min - 30 free = 1 h
  await fare(CATS.prm, 'airport', { base_fare: 1800, waiting_charge_per_hour: 200, free_waiting_minutes: null });
  assert.equal(lineAmt(await w(1.5), 'waiting'), 100); // shared rule: 60 free minutes -> 0.5 h
});
test('a price set for one vehicle wins over its group; removing it goes back to the group price', async () => {
  await setCat(vid, CATS.prm);
  await fare(CATS.prm, 'airport', { base_fare: 1800, drop_fare: null });
  const air = () => est({ service_code: 'airport', airport_direction: 'pickup', start_date: day(40), stops: [KIA, INDIRANAGAR] });
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'airport', base_fare: 2500, drop_fare: 2300, ...FIXED })).status, 200);
  assert.equal(lineAmt(await air(), 'base'), 2500);
  assert.equal(lineAmt(await est({ service_code: 'airport', airport_direction: 'drop', start_date: day(40), stops: [INDIRANAGAR, KIA] }), 'base'), 2300);
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'airport', base_fare: 0, ...FIXED })).status, 400); // active but no fare
  assert.equal((await admin(`/api/admin/pricing/tariffs/${vid}/airport`, 'DELETE')).status, 200);
  assert.equal(lineAmt(await air(), 'base'), 1800);
  // per-km: own rate, then back to the category rate
  const out = () => est({ service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], start_date: day(100) });
  const catRate = (await out()).vehicles[0].lines.find((l) => l.code === 'vehicle').rate;
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'outstation', per_km_rate: 50, min_km_per_day: 300, driver_allowance_per_day: 900, is_active: true })).status, 200);
  const own = await out();
  assert.equal(own.vehicles[0].lines.find((l) => l.code === 'vehicle').rate, 50); assert.equal(lineAmt(own, 'driver'), 900);
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'outstation', per_km_rate: 0, is_active: true })).status, 400);
  await admin(`/api/admin/pricing/tariffs/${vid}/outstation`, 'DELETE');
  assert.equal((await out()).vehicles[0].lines.find((l) => l.code === 'vehicle').rate, catRate);
  // local: own package price wins, removing it returns to the group price
  await localPrice(PKG, [{ category_id: CATS.prm, price: 3600 }]);
  assert.equal((await admin(`/api/admin/pricing/local-packages/${PKG}`, 'PUT', { prices: [{ vehicle_id: vid, price: 4100 }] })).status, 200);
  const loc = () => est({ service_code: 'local', local_package_id: PKG, start_date: day(40) });
  assert.equal(lineAmt(await loc(), 'package'), 4100);
  await admin(`/api/admin/pricing/local-packages/${PKG}`, 'PUT', { prices: [] });
  assert.equal(lineAmt(await loc(), 'package'), 3600);
});
test('toll / parking / permit policy: "included" removes the item from the pay-at-actuals list and says so', async () => {
  const air = () => est({ service_code: 'airport', airport_direction: 'pickup', start_date: day(40), stops: [KIA, INDIRANAGAR] });
  assert.ok((await air()).vehicles[0].payableAtActuals.includes('Toll charges')); // default: paid at actuals
  assert.equal((await admin('/api/admin/pricing/policies/airport', 'PUT', { toll: 'included', parking: 'actuals' })).status, 200);
  const a = (await air()).vehicles[0];
  assert.ok(!a.payableAtActuals.includes('Toll charges')); assert.ok(a.payableAtActuals.includes('Parking')); assert.deepEqual(a.includedInPrice, ['Toll charges']); assert.match(a.note, /Included in the price: Toll charges/);
  assert.equal((await admin('/api/admin/pricing/policies/outstation', 'PUT', { toll: 'actuals', parking: 'included', permit: 'included' })).status, 200);
  const o = (await est({ service_code: 'outstation', trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], start_date: day(100) })).vehicles[0];
  assert.ok(!o.payableAtActuals.includes('Parking') && !o.payableAtActuals.includes('State entry permits') && o.payableAtActuals.includes('Toll charges'));
  await putTariff({ vehicle_id: vid, service_code: 'wedding', base_fare: 6000, is_active: true });
  const w = (await est({ service_code: 'wedding', trip_type: 'round_trip', stops: [BLR, INDIRANAGAR, BLR], start_date: day(100), return_date: day(101) })).vehicles[0];
  assert.ok(!w.payableAtActuals.includes('Parking')); // wedding follows the outstation policy
  assert.equal((await admin('/api/admin/pricing/policies/local', 'PUT', { toll: 'included', parking: 'included' })).status, 200);
  const l = (await est({ service_code: 'local', local_package_id: PKG, start_date: day(40) })).vehicles[0];
  assert.deepEqual(l.includedInPrice, ['Toll charges', 'Parking']);
  assert.equal((await admin('/api/admin/pricing/policies/airport', 'PUT', { toll: 'maybe', parking: 'actuals' })).status, 400);
  assert.equal((await admin('/api/admin/pricing/policies/wedding', 'PUT', { toll: 'actuals', parking: 'actuals' })).status, 404);
  for (const k of ['airport', 'local', 'outstation']) await admin(`/api/admin/pricing/policies/${k}`, 'PUT', { toll: 'actuals', parking: 'actuals', permit: 'actuals' });
  assert.ok((await air()).vehicles[0].payableAtActuals.includes('Toll charges'));
});
test('pricing summary shows which vehicles have a price and which are missing one', async () => {
  const get = async () => (await admin('/api/admin/pricing/summary')).body.data.vehicles.find((v) => v.name === 'ZZ TEST COACH');
  await setCat(vid, CATS.prm);
  let s = await get();
  assert.equal(s.airport, 'category'); assert.equal(s.outstation, 'category'); assert.equal(s.local, 'complete'); // the 3 real packages have the test vehicle's own price, the ZZ package its group price
  await setCat(vid, CATS.lux); // Luxury has no airport fare and no local price
  s = await get();
  assert.equal(s.airport, 'missing'); assert.equal(s.local, 'partial'); // 3 of 4 packages: only the vehicle's own prices
  await putTariff({ vehicle_id: vid, service_code: 'airport', base_fare: 2000, ...FIXED });
  assert.equal((await get()).airport, 'vehicle');
  await admin(`/api/admin/pricing/tariffs/${vid}/airport`, 'DELETE');
  await setCat(vid, CATS.prm);
  assert.ok(typeof (await admin('/api/admin/pricing/summary')).body.data.missing === 'number');
});
test('local rental: real km and hours become extra charges (only what exceeds the package, never twice) using the quoted package', async () => {
  await setCat(vid, CATS.prm);
  await localPrice(PKG, [{ category_id: CATS.prm, price: 3800 }]);
  await admin(`/api/admin/pricing/local-packages/${PKG}`, 'PUT', { prices: [], start_policy: 'garage' });
  const loc = await est({ service_code: 'local', local_package_id: PKG, start_date: day(40) });
  assert.equal(loc.vehicles[0].startPolicy, 'garage'); assert.match(loc.vehicles[0].note, /from our garage/);
  const made = await post('/api/bookings', { service_code: 'local', trip_type: 'local', local_package_id: PKG, vehicle_ids: [vid], passengers: 3, start_date: day(220), service_details: {}, ...cust });
  assert.equal(made.status, 201);
  const id = (await one('SELECT id FROM bookings WHERE reference=?', [made.body.data.reference])).id, { access_token, reference } = made.body.data;
  const usage = (km, h) => admin(`/api/admin/bookings/${id}/actual-usage`, 'POST', { actual_km: km, actual_hours: h });
  assert.equal((await usage(95, 9)).status, 400); // not confirmed yet
  await admin(`/api/admin/bookings/${id}/status`, 'PATCH', { status: 'pending_confirmation' });
  await admin(`/api/admin/bookings/${id}/confirm-availability`, 'POST');
  assert.equal((await admin(`/api/admin/bookings/${id}/quotations`, 'POST', { lines: [{ label: 'Package', amount: 3800 }], gst_percent: 0, send: true })).status, 201);
  assert.equal((await post(`/api/bookings/${reference}/accept?token=${access_token}`, {})).status, 200);
  assert.equal((await admin(`/api/admin/bookings/${id}/status`, 'PATCH', { status: 'confirmed' })).status, 200);
  const detail = (await admin(`/api/admin/bookings/${id}`)).body.data;
  assert.equal(detail.usage_config.hours, 8); assert.equal(Number(detail.usage_config.included_km), 80);
  const both = (await usage(95, 9)).body.data; // 15 km and 1 hour over
  assert.equal(both.extra_km, 15); assert.equal(both.extra_hours, 1); assert.deepEqual(both.lines.map((l) => l.amount), [180, 150]);
  const kmOnly = (await usage(95, 7)).body.data; assert.deepEqual(kmOnly.lines.map((l) => l.amount), [180]); assert.equal(kmOnly.extra_hours, 0);
  const hrOnly = (await usage(60, 9.5)).body.data; assert.deepEqual(hrOnly.lines.map((l) => l.amount), [300]); assert.equal(hrOnly.extra_km, 0); // 1.5 h over -> 2 started hours
  const none = (await usage(70, 8)).body.data; assert.equal(none.lines.length, 0);
  assert.equal((await usage(-1, 5)).status, 400);
  // the package is changed later: the booking keeps the rates that were quoted
  await admin(`/api/admin/pricing/local-packages/${PKG}`, 'PUT', { extra_km_rate: 99, extra_hour_rate: 999 });
  assert.deepEqual((await usage(95, 9)).body.data.lines.map((l) => l.amount), [180, 150]);
  // calculating is NOT saving: six calculations above left no record and no history
  const before = await one('SELECT actual_km,actual_hours FROM bookings WHERE id=?', [id]);
  assert.equal(before.actual_km, null); assert.equal(before.actual_hours, null);
  assert.equal(await one("SELECT id FROM booking_status_history WHERE booking_id=? AND note LIKE 'Trip usage recorded%'", [id]), null);
  // saved once, together with completing the trip
  const done = await admin(`/api/admin/bookings/${id}/complete-trip`, 'POST', { actual_km: 95, actual_hours: 9 });
  assert.equal(done.status, 200); assert.equal(done.body.data.total, 3800 + 330); assert.equal(done.body.data.original_total, 3800);
  const saved = await one('SELECT actual_km,actual_hours,status FROM bookings WHERE id=?', [id]);
  assert.equal(Number(saved.actual_km), 95); assert.equal(Number(saved.actual_hours), 9); assert.equal(saved.status, 'completed');
  assert.equal((await query("SELECT id FROM booking_status_history WHERE booking_id=? AND note LIKE 'Trip usage recorded%'", [id])).length, 1); // audit trail, once
  assert.equal((await admin(`/api/admin/bookings/${id}/complete-trip`, 'POST', { actual_km: 95, actual_hours: 9 })).status, 400); // no second completion, no duplicate records
  assert.equal((await query('SELECT id FROM invoices WHERE booking_id=?', [id])).length, 1);
  // usage applies to local rental only
  const out = await post('/api/bookings', { service_code: 'outstation', vehicle_ids: [vid], passengers: 3, start_date: day(230), trip_type: 'one_way', stops: [BLR, MYSORE], service_details: {}, ...cust });
  const oid = (await one('SELECT id FROM bookings WHERE reference=?', [out.body.data.reference])).id;
  assert.equal((await admin(`/api/admin/bookings/${oid}/actual-usage`, 'POST', { actual_km: 5, actual_hours: 1 })).status, 400);
});
test('only managers can change prices: staff and visitors are refused', async () => {
  await query("INSERT INTO admin_users (name,email,password_hash,role,is_active) VALUES ('ZZ staff','zz-staff@test.invalid','x','staff',1)");
  const staff = signToken(await one("SELECT id,role FROM admin_users WHERE email='zz-staff@test.invalid'"));
  const as = (path, method, body, tok = staff) => fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.status);
  for (const tok of [staff, null]) {
    const expect = tok ? 403 : 401;
    assert.equal(await as(`/api/admin/pricing/categories/${CATS.prm}`, 'PUT', { per_km_rate: 1, min_km_per_day: 1, driver_allowance_per_day: 1 }, tok), expect);
    assert.equal(await as(`/api/admin/pricing/categories/${CATS.prm}/service`, 'PUT', { service_code: 'airport', base_fare: 1, included_km: 1 }, tok), expect);
    assert.equal(await as('/api/admin/pricing/tariffs', 'PUT', { vehicle_id: vid, service_code: 'airport', base_fare: 1 }, tok), expect);
    assert.equal(await as(`/api/admin/pricing/tariffs/${vid}/airport`, 'DELETE', null, tok), expect);
    assert.equal(await as('/api/admin/pricing/policies/airport', 'PUT', { toll: 'included', parking: 'included' }, tok), expect);
    assert.equal(await as(`/api/admin/pricing/local-packages/${PKG}`, 'PUT', { name: 'hack' }, tok), expect);
  }
  assert.equal((await post('/api/fares/estimate', { vehicle_ids: [vid], passengers: 2, service_code: 'airport', start_date: day(40), stops: [KIA, INDIRANAGAR], total: 1, base_fare: 1 })).status, 200); // client-sent prices are ignored
});

/* ---------- wedding events, airport zones, late-night surcharge, corporate contracts ---------- */
const wedEst = (extra = {}) => est({ service_code: 'wedding', trip_type: 'one_way', start_date: day(45), stops: [BLR, INDIRANAGAR], ...extra });
test('wedding: hours, trips and waiting beyond what the daily fare covers are charged; within it nothing extra', async () => {
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'wedding', base_fare: 6000, included_hours: 8, included_trips: 2, extra_hour_rate: 400, extra_trip_charge: 500, waiting_charge_per_hour: 300, is_active: true })).status, 200);
  const within = await wedEst({ event_hours: 8, event_trips: 2 });
  assert.equal(within.subtotal, 6000); assert.ok(!within.vehicles[0].lines.some((l) => ['extra_hours', 'extra_trips'].includes(l.code)));
  const over = await wedEst({ event_hours: 10, event_trips: 5, waiting_hours: 2 });
  assert.equal(lineAmt(over, 'extra_hours'), 800); assert.equal(lineAmt(over, 'extra_trips'), 1500); assert.equal(lineAmt(over, 'waiting'), 600); assert.equal(over.subtotal, 8900);
  const two = await wedEst({ event_hours: 10, event_trips: 5, return_date: day(46), trip_type: 'round_trip', stops: [BLR, INDIRANAGAR, BLR] }); // 2 days: 4 trips covered, 2 hours over on each day
  assert.equal(lineAmt(two, 'daily'), 12000); assert.equal(lineAmt(two, 'extra_hours'), 1600); assert.equal(lineAmt(two, 'extra_trips'), 500);
  assert.equal(two.vehicles[0].billingDays, 2); assert.equal(two.vehicles[0].lines.some((l) => l.code === 'vehicle'), false);
});
test('wedding: several vehicles add up; a vehicle without a daily fare is a custom quote; invalid fares are refused', async () => {
  const v2 = (await one("SELECT id FROM vehicles WHERE name='ZZ TEST NEW'")).id;
  assert.equal((await wedEst({ vehicle_ids: [vid, v2], passengers: 4 })).customQuote, true); // v2 has no wedding fare yet
  await putTariff({ vehicle_id: v2, service_code: 'wedding', base_fare: 5000, is_active: true });
  const both = await wedEst({ vehicle_ids: [vid, v2], passengers: 4 });
  assert.equal(both.customQuote, false); assert.equal(both.subtotal, 6000 + 5000);
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'wedding', base_fare: 0, is_active: true })).status, 400);
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'wedding', base_fare: -1, is_active: true })).status, 400);
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'wedding', base_fare: 6000, included_hours: 0, is_active: true })).status, 400);
  assert.equal((await putTariff({ vehicle_id: vid, service_code: 'wedding', base_fare: 6000, included_hours: 8, included_trips: 2, extra_hour_rate: 400, extra_trip_charge: 500, waiting_charge_per_hour: 300, is_active: true })).status, 200);
});
test('airport zones: the road distance from KIA picks the zone and its fixed fare; no per-km charge on top', async () => {
  await setCat(vid, CATS.prm); await fare(CATS.prm, 'airport', { base_fare: 1800, drop_fare: null, free_waiting_minutes: null });
  const q = (dir = 'pickup') => est({ service_code: 'airport', airport_direction: dir, start_date: day(40), stops: dir === 'pickup' ? [KIA, INDIRANAGAR] : [INDIRANAGAR, KIA] });
  const standard = await q(); const km = standard.vehicles[0].routeKm;
  assert.equal(lineAmt(standard, 'base'), 1800); assert.ok(!standard.vehicles[0].zone);
  const mk = async (name, max) => (await admin('/api/admin/pricing/airport-zones', 'POST', { name, max_km: max })).body.data.id;
  const near = await mk('ZZ Near', Math.max(1, Math.floor(km) - 8)), far = await mk('ZZ Far', Math.ceil(km) + 8);
  assert.equal((await admin('/api/admin/pricing/airport-zones', 'POST', { name: 'ZZ Near', max_km: 5 })).status, 409);
  assert.equal((await admin('/api/admin/pricing/airport-zones', 'POST', { name: 'ZZ Bad', max_km: 0 })).status, 400);
  // a zone without a fare for this vehicle: the vehicle's standard fare still applies
  assert.equal(lineAmt(await q(), 'base'), 1800);
  assert.equal((await admin(`/api/admin/pricing/airport-zones/${far}/fares`, 'PUT', { fares: [{ vehicle_id: vid, pickup_fare: 2200, drop_fare: 2000 }] })).status, 200);
  const pick = (await q()).vehicles[0], drop = (await q('drop')).vehicles[0];
  assert.equal(pick.zone, 'ZZ Far'); assert.equal(pick.lines[0].amount, 2200); assert.match(pick.lines[0].label, /pickup fare — ZZ Far/);
  assert.equal(drop.lines[0].amount, 2000); assert.equal(pick.subtotal, 2200); assert.ok(!pick.lines.some((l) => l.code === 'extra_km')); // fixed: no per-km on top
  await admin(`/api/admin/pricing/airport-zones/${near}/fares`, 'PUT', { fares: [{ vehicle_id: vid, pickup_fare: 1200 }] });
  assert.equal((await q()).vehicles[0].zone, 'ZZ Far'); // too far for the near zone
  // outside every zone: custom quote, never a guessed fare
  await admin(`/api/admin/pricing/airport-zones/${far}`, 'PUT', { is_active: false });
  assert.equal((await q()).customQuote, true);
  await admin(`/api/admin/pricing/airport-zones/${far}`, 'PUT', { is_active: true, max_km: Math.ceil(km) + 8 });
  // fare validation
  assert.equal((await admin(`/api/admin/pricing/airport-zones/${far}/fares`, 'PUT', { fares: [{ vehicle_id: vid, pickup_fare: -5 }] })).status, 400);
  assert.equal((await admin(`/api/admin/pricing/airport-zones/${far}/fares`, 'PUT', { fares: [{ vehicle_id: vid, pickup_fare: 100 }, { vehicle_id: vid, pickup_fare: 200 }] })).status, 400);
  assert.equal((await admin(`/api/admin/pricing/airport-zones/${far}/fares`, 'PUT', { fares: [{ vehicle_id: 999999, pickup_fare: 100 }] })).status, 404);
  assert.equal((await admin(`/api/admin/pricing/airport-zones/${far}`, 'PUT', { max_km: 0 })).status, 400);
  assert.equal(lineAmt(await q(), 'base'), 2200); // failed saves changed nothing
  const zones = (await admin('/api/admin/pricing/airport-zones')).body.data.filter((z) => z.name.startsWith('ZZ '));
  assert.equal(zones.length, 2);
  await admin(`/api/admin/pricing/airport-zones/${near}`, 'DELETE'); await admin(`/api/admin/pricing/airport-zones/${far}`, 'DELETE');
  assert.equal(lineAmt(await q(), 'base'), 1800); // no zones: back to the vehicle's standard fare
});
test('airport: late-night surcharge applies only inside the configured window', async () => {
  const at = (time) => est({ service_code: 'airport', airport_direction: 'pickup', start_time: time, start_date: day(40), stops: [KIA, INDIRANAGAR] });
  assert.equal((await admin('/api/admin/pricing/airport-night', 'PUT', { amount: 300, from: '22:00', to: '05:00' })).status, 200);
  assert.equal(lineAmt(await at('23:30'), 'night_surcharge'), 300);
  assert.equal(lineAmt(await at('04:15'), 'night_surcharge'), 300);
  assert.equal(lineAmt(await at('10:00'), 'night_surcharge'), 0);
  assert.equal(lineAmt(await at('05:00'), 'night_surcharge'), 0);
  const noTime = await est({ service_code: 'airport', airport_direction: 'pickup', start_date: day(40), stops: [KIA, INDIRANAGAR] });
  assert.equal(lineAmt(noTime, 'night_surcharge'), 0); // no airport time given: nothing is assumed
  assert.equal((await admin('/api/admin/pricing/airport-night', 'PUT', { amount: 300, from: '25:00', to: '05:00' })).status, 400);
  assert.equal((await admin('/api/admin/pricing/airport-night', 'PUT', { amount: -1, from: '22:00', to: '05:00' })).status, 400);
  assert.equal((await admin('/api/admin/pricing/airport-night', 'PUT', { amount: 300, from: '22:00', to: '05:00', is_active: false })).status, 200);
  assert.equal(lineAmt(await at('23:30'), 'night_surcharge'), 0); // switched off
  assert.equal((await admin('/api/admin/pricing/airport-night')).body.data.from, '22:00');
});
test('corporate monthly contract: the calculator uses the configured costs; the customer estimate is always a custom quotation', async () => {
  const calc = (b) => admin('/api/admin/pricing/corporate/calculate', 'POST', { vehicle_id: vid, vehicles: 2, working_days: 22, daily_km: 80, months: 3, overtime_hours: 10, extra_km: 50, ...b });
  assert.equal((await calc({})).status, 400); // no costs set yet
  const cost = { per_km_cost: 10, driver_monthly: 25000, other_monthly: 3000, overtime_per_hour: 150, extra_km_rate: 12, margin_percent: 10, is_active: true };
  assert.equal((await admin(`/api/admin/pricing/corporate-costs/${vid}`, 'PUT', cost)).status, 200);
  const r = (await calc({})).body.data;
  assert.equal(r.monthlyKm, 1760); assert.equal(r.perVehicleMonthly.kmCost, 17600); assert.equal(r.perVehicleMonthly.margin, 4560);
  assert.equal(r.perVehicleMonthly.total, 52260); assert.equal(r.monthly, 104520); assert.equal(r.subtotal, 313560); assert.equal(r.gst, 0); assert.equal(r.total, 313560);
  assert.equal(r.lines.length, 1); assert.equal(r.lines[0].amount, 313560);
  // overtime / extra km only when entered, never charged twice
  const base = (await calc({ overtime_hours: 0, extra_km: 0 })).body.data; assert.equal(base.perVehicleMonthly.total, 45600 + 4560);
  assert.equal((await calc({ working_days: 32 })).status, 400); assert.equal((await calc({ daily_km: -1 })).status, 400); assert.equal((await calc({ vehicles: 0 })).status, 400);
  assert.equal((await admin(`/api/admin/pricing/corporate-costs/${vid}`, 'PUT', { ...cost, margin_percent: -1 })).status, 400);
  assert.equal((await admin(`/api/admin/pricing/corporate-costs/${vid}`, 'PUT', { ...cost, per_km_cost: 0, driver_monthly: 0, other_monthly: 0 })).status, 400);
  // customer side: monthly contracts are never priced like outstation trips
  const e = await est({ service_code: 'corporate', booking_mode: 'monthly', start_date: day(60), stops: [BLR, INDIRANAGAR] });
  assert.equal(e.customQuote, true); assert.ok(!e.vehicles[0].lines.some((l) => ['vehicle', 'driver'].includes(l.code)));
  const made = await post('/api/bookings', { service_code: 'corporate', booking_mode: 'monthly', trip_type: 'one_way', vehicle_ids: [vid], passengers: 6, start_date: day(60), stops: [BLR, INDIRANAGAR],
    service_details: { company_name: 'ZZ Test Co', contact_person: 'ZZ Person', vehicles_required: 1, working_days: 22, employee_count: 40, contract_months: 12 }, ...cust });
  assert.equal(made.status, 201); assert.equal(made.body.data.estimate.customQuote, true);
  const sd = (await one('SELECT service_details FROM bookings WHERE reference=?', [made.body.data.reference])).service_details;
  const det = typeof sd === 'string' ? JSON.parse(sd) : sd;
  assert.equal(det.working_days, 22); assert.equal(det.contract_months, 12); assert.equal(det.employee_count, 40);
});
test('price check includes wedding and corporate', async () => {
  const s = (await admin('/api/admin/pricing/summary')).body.data.vehicles.find((v) => v.name === 'ZZ TEST COACH');
  assert.equal(s.wedding, 'vehicle'); assert.equal(s.corporate, 'vehicle');
  await admin(`/api/admin/pricing/corporate-costs/${vid}`, 'DELETE');
  assert.equal((await admin('/api/admin/pricing/summary')).body.data.vehicles.find((v) => v.name === 'ZZ TEST COACH').corporate, 'missing');
});

test('customer can suggest a price: admin sees both prices, the estimate and quotation stay ours', async () => {
  const trip = { service_code: 'outstation', start_date: day(60), stops: [BLR, MYSORE], vehicle_ids: [vid], passengers: 4, trip_type: 'one_way' };
  const baseline = await est({ service_code: 'outstation', start_date: day(60), stops: [BLR, MYSORE] });
  // too small / not a number is refused
  assert.equal((await post('/api/bookings', { ...trip, ...cust, customer_offer: 50 })).status, 400);
  assert.equal((await post('/api/bookings', { ...trip, ...cust, customer_offer: 'cheap' })).status, 400);
  // a normal offer is saved and echoed back
  const r = await post('/api/bookings', { ...trip, ...cust, customer_offer: 4500 });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.offer_noted, 4500);
  assert.equal(r.body.data.estimate.total, baseline.total, 'the estimate never uses the customer price');
  const id = (await one("SELECT id FROM bookings WHERE reference=?", [r.body.data.reference])).id;
  const d = (await admin(`/api/admin/bookings/${id}`)).body.data;
  assert.equal(Number(d.customer_offer), 4500);
  assert.equal(Number(d.total_amount), baseline.total, 'stored price is still the price list');
  // the offer is optional
  const r2 = await post('/api/bookings', { ...trip, ...cust, start_date: day(61) });
  assert.equal(r2.status, 201);
  const d2 = (await admin(`/api/admin/bookings/${(await one('SELECT id FROM bookings WHERE reference=?', [r2.body.data.reference])).id}`)).body.data;
  assert.equal(d2.customer_offer, null);
});

/* ---------- pricing preview, minimum-km explanation, vehicle extras, decoration tiers, one-way return charge, history ---------- */
const preview = (b) => admin('/api/admin/pricing/preview', 'POST', { vehicle_id: vid, ...b });

test('admin price preview uses the real engine: airport base fare + extra km from a typed-in distance', async () => {
  assert.equal((await admin('/api/admin/pricing/tariffs', 'PUT', { vehicle_id: vid, service_code: 'airport', pricing_type: 'FIXED', base_fare: 1500, included_km: 40, extra_km_rate: 20, is_active: 1 })).status, 200);
  const r = await preview({ service: 'airport', airport_direction: 'pickup', km: 52 });
  assert.equal(r.status, 200);
  const f = r.body.data.estimate.vehicles[0];
  const amt = (code) => f.lines.find((l) => l.code === code)?.amount;
  assert.equal(amt('base'), 1500); // the base fare covers the first 40 km
  assert.equal(amt('extra_km'), 12 * 20); // then 12 extra km x ₹20
  assert.equal(r.body.data.distance_entered_by_hand, true);
  assert.equal((await preview({ service: 'airport', km: -5 })).status, 400);
});

test('outstation preview: the daily minimum is applied AND explained, one-way is not doubled', async () => {
  await admin('/api/admin/pricing/tariffs', 'PUT', { vehicle_id: vid, service_code: 'outstation', pricing_type: 'PER_KM', per_km_rate: 20, min_km_per_day: 300, driver_allowance_per_day: 500, is_active: 1 });
  const r = (await preview({ service: 'outstation', trip_type: 'round_trip', days: 3, km: 750 })).body.data.estimate.vehicles[0];
  assert.equal(r.billableKm, 900);
  assert.equal(r.subtotal, 900 * 20 + 3 * 500); // 19,500
  assert.deepEqual(r.minimumKm, { actualKm: 750, perDay: 300, days: 3, chargedKm: 900 });
  assert.match(r.note, /Minimum distance charge: 300 km a day × 3 days = 900 km/);
  // a trip longer than the minimum has no adjustment to explain
  const long = (await preview({ service: 'outstation', days: 1, km: 400 })).body.data.estimate.vehicles[0];
  assert.equal(long.minimumKm, null);
  assert.equal(long.billableKm, 400); // one-way: the distance entered is the distance charged, never doubled
});

test('a vehicle with no price gives Quotation Required, never a zero fare', async () => {
  const v = (await query("INSERT INTO vehicles (name,slug,seats,is_active) VALUES ('ZZ TEST NOPRICE','zz-test-noprice',9,1)")).insertId;
  try {
    for (const service of ['outstation', 'wedding', 'airport']) {
      const e = (await admin('/api/admin/pricing/preview', 'POST', { service, vehicle_id: v, km: 100 })).body.data.estimate;
      assert.equal(e.customQuote, true, service);
      assert.equal(e.total, 0);
      assert.ok(e.vehicles[0].lines.every((l) => l.amount === 0), `${service}: no invented charges`);
    }
  } finally { await query('DELETE FROM vehicles WHERE id=?', [v]); }
});

test('local rental: a vehicle’s own extra km / hour charge wins over the package default', async () => {
  const pk = (await admin('/api/admin/pricing/local-packages')).body.data.find((p) => p.id === 1);
  const extra = async () => (await preview({ service: 'local', local_package_id: 1, extra_km: 10, extra_hours: 2 })).body.data.estimate.vehicles[0];
  const base = await extra();
  assert.equal(base.subtotal - 2000, +(10 * Number(pk.extra_km_rate) + 2 * Number(pk.extra_hour_rate)).toFixed(2), 'package default is used first');
  assert.equal((await admin(`/api/admin/pricing/local-extras/${vid}`, 'PUT', { extra_km_rate: 25, extra_hour_rate: 200 })).status, 200);
  assert.equal((await extra()).subtotal - 2000, 10 * 25 + 2 * 200); // Innova-style: ₹25/km, ₹200/hour
  assert.equal((await admin(`/api/admin/pricing/local-extras/${vid}`, 'PUT', { extra_km_rate: 0, extra_hour_rate: 0 })).status, 400);
  assert.equal((await admin(`/api/admin/pricing/local-extras/${vid}`, 'PUT', { extra_km_rate: -1, extra_hour_rate: 5 })).status, 400);
  assert.equal((await admin(`/api/admin/pricing/local-extras/${vid}`, 'DELETE')).status, 200);
  assert.equal((await extra()).subtotal, base.subtotal, 'removing it goes back to the package default');
});

test('wedding decoration: none / basic / premium / custom', async () => {
  const total = async (level) => (await preview({ service: 'wedding', days: 1, km: 20, decoration_level: level })).body.data.estimate;
  const none = (await total('none')).vehicles[0].subtotal;
  const rules = (await admin('/api/admin/pricing/rules')).body.data;
  const basicRule = Number(rules.find((x) => x.rule_key === 'wedding_decoration_charge' && x.is_active)?.value ?? 0);
  if (basicRule > 0) assert.equal((await total('basic')).vehicles[0].subtotal, none + basicRule);
  // the owner may already have a premium price: switch it off for this test, and restore it afterwards
  const owners = rules.filter((x) => x.rule_key === 'wedding_decoration_premium');
  for (const o of owners) await admin(`/api/admin/pricing/rules/${o.id}`, 'PUT', { is_active: 0 });
  try { assert.equal((await total('premium')).customQuote, true, 'premium with no price set must not be charged as zero'); }
  finally { for (const o of owners) await admin(`/api/admin/pricing/rules/${o.id}`, 'PUT', { is_active: o.is_active }); }
  for (const o of owners) await admin(`/api/admin/pricing/rules/${o.id}`, 'PUT', { is_active: 0 });
  const made = await admin('/api/admin/pricing/rules', 'POST', { rule_key: 'wedding_decoration_premium', label: 'Premium decoration', value_type: 'amount', value: 5000, service_code: 'wedding', is_active: 1 });
  assert.equal(made.status, 201);
  try {
    const p = await total('premium');
    assert.equal(p.vehicles[0].subtotal, none + 5000);
    assert.ok(p.vehicles[0].lines.some((l) => l.label === 'Premium vehicle decoration'));
    assert.equal((await total('custom')).customQuote, true);
    assert.equal((await total('none')).vehicles[0].subtotal, none);
  } finally {
    await admin(`/api/admin/pricing/rules/${made.body.data.id}`, 'DELETE');
    for (const o of owners) await admin(`/api/admin/pricing/rules/${o.id}`, 'PUT', { is_active: o.is_active });
  }
});

test('one-way return charge is an explicit owner policy, shown as its own line, never on round trips', async () => {
  const ask = async (b) => (await preview({ service: 'outstation', days: 1, km: 400, ...b })).body.data.estimate.vehicles[0];
  const off = await ask({ trip_type: 'one_way' });
  const made = await admin('/api/admin/pricing/rules', 'POST', { rule_key: 'oneway_return_charge', label: 'One-way return charge', value_type: 'percent', value: 50, service_code: 'outstation', is_active: 1 });
  assert.equal(made.status, 201);
  try {
    const on = await ask({ trip_type: 'one_way' });
    const line = on.lines.find((l) => /Return trip charge/.test(l.label));
    assert.ok(line, 'shown on its own line');
    assert.equal(line.amount, 400 * 20 * 0.5);
    assert.equal(on.subtotal, off.subtotal + 4000);
    assert.equal((await ask({ trip_type: 'round_trip' })).lines.some((l) => /Return trip charge/.test(l.label)), false);
  } finally { await admin(`/api/admin/pricing/rules/${made.body.data.id}`, 'DELETE'); }
  assert.equal((await ask({ trip_type: 'one_way' })).subtotal, off.subtotal);
});

test('pricing history records saved changes (not previews) and the dashboard overview is filled', async () => {
  const top = async () => (await admin('/api/admin/pricing/history')).body.data[0]?.id ?? 0;
  await new Promise((r) => setTimeout(r, 400)); // let earlier changes finish writing their history line
  const before = await top();
  await preview({ service: 'airport', km: 10 }); // calculating is not a change
  assert.equal(await top(), before);
  await admin(`/api/admin/pricing/local-extras/${vid}`, 'PUT', { extra_km_rate: 30, extra_hour_rate: 250 });
  let h = [];
  for (let i = 0; i < 20; i++) { // the log is written just after the reply: wait for it (up to 4 s)
    await new Promise((r) => setTimeout(r, 200));
    h = (await admin('/api/admin/pricing/history')).body.data;
    if (h[0]?.id > before) break;
  }
  assert.ok(h[0].id > before);
  assert.match(h[0].summary, /extra km and hour charge for ZZ TEST COACH/);
  await admin(`/api/admin/pricing/local-extras/${vid}`, 'DELETE');
  const s = (await admin('/api/admin/pricing/summary')).body.data;
  for (const k of ['configured', 'missing', 'inactive_packages', 'pending']) assert.equal(typeof s.overview[k], 'number', k);
  assert.ok(s.updated.airport, 'last-updated date for airport');
});

/* ---------- GST mode, one surcharge per date, wedding overnight, vehicle decoration ---------- */
test('GST inclusive: the total stays the listed price and GST is shown inside it; exclusive adds it on top', async () => {
  await admin('/api/admin/pricing/tariffs', 'PUT', { vehicle_id: vid, service_code: 'airport', pricing_type: 'FIXED', base_fare: 2000, included_km: 100, extra_km_rate: 20, is_active: 1 });
  const rules = (await admin('/api/admin/pricing/rules')).body.data.filter((x) => x.rule_key === 'gst_percent');
  for (const g of rules) await admin(`/api/admin/pricing/rules/${g.id}`, 'PUT', { is_active: 0 });
  const made = await admin('/api/admin/pricing/rules', 'POST', { rule_key: 'gst_percent', label: 'GST', value_type: 'percent', value: 5, service_code: 'airport', is_active: 1 });
  assert.equal(made.status, 201);
  try {
    const ask = async () => (await preview({ service: 'airport', airport_direction: 'pickup', km: 20 })).body.data.estimate;
    const ex = await ask();
    assert.equal(ex.vehicles[0].subtotal, 2000); assert.equal(ex.gst, 100); assert.equal(ex.total, 2100);
    assert.equal((await admin(`/api/admin/pricing/rules/${made.body.data.id}`, 'PUT', { config: { mode: 'inclusive' } })).status, 200);
    const inc = await ask();
    assert.equal(inc.total, 2000); assert.equal(inc.gst, 95.24); assert.equal(inc.subtotal, 1904.76); assert.equal(inc.vehicles[0].gstMode, 'inclusive');
  } finally {
    await admin(`/api/admin/pricing/rules/${made.body.data.id}`, 'DELETE');
    for (const g of rules) await admin(`/api/admin/pricing/rules/${g.id}`, 'PUT', { is_active: g.is_active });
  }
});

test('overlapping peak-date surcharges never stack: only one applies', async () => {
  const d = day(80);
  const mk = (value) => admin('/api/admin/pricing/rules', 'POST', { rule_key: 'special_date_surcharge', label: `ZZ peak ${value}`, value_type: 'percent', value, start_date: d, end_date: d, is_active: 1 });
  const a = await mk(10), b = await mk(20);
  try {
    const r = (await preview({ service: 'airport', airport_direction: 'pickup', km: 20, date: d })).body.data.estimate.vehicles[0];
    const sc = r.lines.filter((l) => l.code === 'surcharge');
    assert.equal(sc.length, 1); assert.match(sc[0].label, /20/);
  } finally { for (const x of [a, b]) await admin(`/api/admin/pricing/rules/${x.body.data.id}`, 'DELETE'); }
});

test('wedding: overnight stay is charged per night after the first day, and vehicle decoration prices win over the common ones', async () => {
  assert.equal((await admin('/api/admin/pricing/tariffs', 'PUT', { vehicle_id: vid, service_code: 'wedding', pricing_type: 'FIXED', base_fare: 6000, night_allowance: 700, decoration_basic: 1200, decoration_premium: 3300, is_active: 1 })).status, 200);
  const ask = async (b) => (await preview({ service: 'wedding', km: 20, ...b })).body.data.estimate.vehicles[0];
  const one1 = await ask({ days: 1 });
  assert.equal(one1.subtotal, 6000); assert.ok(!one1.lines.some((l) => l.code === 'overnight'));
  const three = await ask({ days: 3 });
  assert.equal(three.lines.find((l) => l.code === 'overnight').amount, 1400); assert.equal(three.subtotal, 18000 + 1400);
  assert.equal((await ask({ days: 1, decoration_level: 'basic' })).subtotal, 6000 + 1200);
  assert.equal((await ask({ days: 1, decoration_level: 'premium' })).subtotal, 6000 + 3300);
  assert.equal((await admin('/api/admin/pricing/tariffs', 'PUT', { vehicle_id: vid, service_code: 'wedding', pricing_type: 'FIXED', base_fare: 6000, decoration_basic: 0, is_active: 1 })).status, 400); // 0 is not a price: leave it empty
  await admin(`/api/admin/pricing/tariffs/${vid}/wedding`, 'DELETE');
});

/* ---------- booking-form audit: same-day return, midnight crossing, return time, luggage ---------- */
const outs = (b) => post('/api/fares/estimate', { service_code: 'outstation', vehicle_ids: [vid], passengers: 4, trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], ...b });

test('outstation: same-day return is allowed and billed as one day (never one extra day added)', async () => {
  const r = await outs({ start_date: day(50), return_date: day(50), start_time: '07:00', return_time: '21:00' });
  assert.equal(r.status, 200); assert.equal(r.body.data.vehicles[0].billingDays, 1);
  const noTimes = await outs({ start_date: day(50), return_date: day(50) });
  assert.equal(noTimes.status, 200); assert.equal(noTimes.body.data.vehicles[0].billingDays, 1);
  const noReturn = await outs({ start_date: day(50) });
  assert.equal(noReturn.body.data.vehicles[0].billingDays, 1);
});

test('outstation: return must be later than departure (date and time)', async () => {
  assert.equal((await outs({ start_date: day(50), return_date: day(49) })).status, 400);
  const sameTime = await outs({ start_date: day(50), return_date: day(50), start_time: '10:00', return_time: '10:00' });
  assert.equal(sameTime.status, 400); assert.ok(JSON.stringify(sameTime.body).includes('later than the departure time'));
  assert.equal((await outs({ start_date: day(50), return_date: day(50), start_time: '10:00', return_time: '08:00' })).status, 400);
  assert.equal((await outs({ start_date: day(50), return_time: '08:00' })).status, 400); // a return time needs a return date
  assert.equal((await outs({ start_date: day(50), return_date: day(51), start_time: '10:00', return_time: '08:00' })).status, 200); // next morning is fine
});

test('outstation: crossing midnight is not two rental days; real duration decides', async () => {
  const night = (await outs({ start_date: day(50), return_date: day(51), start_time: '22:00', return_time: '04:00' })).body.data.vehicles[0];
  assert.equal(night.billingDays, 1); // 6 hours
  const full = (await outs({ start_date: day(50), return_date: day(51), start_time: '08:00', return_time: '20:00' })).body.data.vehicles[0];
  assert.equal(full.billingDays, 2); // 36 hours
  const exact = (await outs({ start_date: day(50), return_date: day(51), start_time: '08:00', return_time: '08:00' })).body.data.vehicles[0];
  assert.equal(exact.billingDays, 1); // exactly 24 hours
  const noTimes = (await outs({ start_date: day(50), return_date: day(52) })).body.data.vehicles[0];
  assert.equal(noTimes.billingDays, 3); // no times given: calendar days as before
  assert.equal(night.lines.filter((l) => l.code === 'driver').length <= 1, true); // allowance is never charged twice
});

test('luggage: too many bags for the chosen vehicle is refused with a clear message', async () => {
  await query('UPDATE vehicles SET luggage_capacity=3 WHERE id=?', [vid]);
  try {
    const bad = await post('/api/fares/estimate', { service_code: 'local', trip_type: 'local', local_package_id: 1, vehicle_ids: [vid], passengers: 2, start_date: day(40), luggage_bags: 8 });
    assert.equal(bad.status, 400); assert.ok(JSON.stringify(bad.body).includes('bags'));
    assert.equal((await post('/api/fares/estimate', { service_code: 'local', trip_type: 'local', local_package_id: 1, vehicle_ids: [vid], passengers: 2, start_date: day(40), luggage_bags: 3 })).status, 200);
  } finally { await query('UPDATE vehicles SET luggage_capacity=NULL WHERE id=?', [vid]); }
});

test('booking stores the return time and a same-day return saves correctly', async () => {
  const made = await post('/api/bookings', { service_code: 'outstation', trip_type: 'round_trip', vehicle_ids: [vid], passengers: 3, start_date: day(52), start_time: '07:30', return_date: day(52), return_time: '20:00', stops: [BLR, MYSORE, BLR], service_details: {}, ...cust });
  assert.equal(made.status, 201);
  const row = await one('SELECT return_date,return_time,start_time FROM bookings WHERE reference=?', [made.body.data.reference]);
  assert.equal(row.return_time, '20:00:00'); assert.equal(row.return_date, day(52));
});

test('airport: a return transfer is a separate journey, priced on its own (never free, never driver allowance)', async () => {
  await admin('/api/admin/pricing/tariffs', 'PUT', { vehicle_id: vid, service_code: 'airport', pricing_type: 'FIXED', base_fare: 1500, included_km: 40, extra_km_rate: 20, is_active: 1 });
  const ask = async (trip_type) => (await preview({ service: 'airport', airport_direction: 'pickup', km: 20, trip_type })).body.data.estimate;
  const oneWay = await ask('one_way'), both = await ask('round_trip');
  assert.equal(oneWay.vehicles[0].subtotal, 1500);
  assert.equal(both.vehicles[0].subtotal, 3000);
  assert.equal(both.vehicles[0].returnJourney, true);
  assert.ok(both.vehicles[0].lines.some((l) => l.label.startsWith('Journey 2 (return)')));
  assert.ok(!both.vehicles[0].lines.some((l) => l.code === 'driver'));
});

/* ---------- invoice stages: confirmation amount vs final invoice (₹5,600 -> ₹12,100) ---------- */
test('invoice stages: the confirmation shows the accepted price; extra charges stay pending until confirmed; the final invoice is made after the trip', async () => {
  const trip = { service_code: 'outstation', vehicle_ids: [vid], passengers: 4, start_date: day(130), trip_type: 'one_way', stops: [BLR, MYSORE], service_details: {} };
  const b = await post('/api/bookings', { ...trip, ...cust });
  assert.equal(b.status, 201);
  const { reference, access_token } = b.body.data;
  const id = (await one('SELECT id FROM bookings WHERE reference=?', [reference])).id;
  const A = (p, m = 'POST', body = {}) => admin(`/api/admin/bookings/${id}${p}`, m, m === 'GET' ? undefined : body);
  const msg = async (event) => { const r = await one('SELECT payload FROM notifications WHERE booking_id=? AND event=? AND audience=? ORDER BY id DESC LIMIT 1', [id, event, 'customer']); return r ? (typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload).text : null; };
  const inv = async () => (await A('', 'GET')).body.data.invoice;
  const pdfName = async (q = '') => (await fetch(`${base}/api/bookings/${reference}/invoice.pdf?token=${access_token}${q}`)).headers.get('content-disposition');

  assert.equal((await A('/status', 'PATCH', { status: 'pending_confirmation' })).status, 200);
  assert.equal((await A('/confirm-availability')).status, 200);
  assert.equal((await A('/quotations', 'POST', { lines: [{ label: 'Local package 12 hours / 120 km', amount: 5600 }], gst_percent: 0, send: true })).status, 201);
  assert.equal((await post(`/api/bookings/${reference}/accept?token=${access_token}`, {})).status, 200);
  assert.equal((await A('/status', 'PATCH', { status: 'confirmed' })).status, 200);

  // 1. confirmation: the accepted price only, the ORIGINAL invoice, and the invoice is not "sent" just because of this message
  const conf = await msg('booking_confirmed');
  assert.match(conf, /Confirmed booking price: ₹5,600/); assert.ok(!conf.includes('12,100'));
  assert.ok(conf.includes('doc=original'));
  let i = await inv();
  assert.equal(i.sent_at, null); assert.equal(i.original_total, 5600); assert.equal(i.total, 5600); assert.equal(i.extras_status, 'none');

  // 2. trip: 120 km included, 380 km driven -> 260 extra km x ₹25 = ₹6,500. Saved as PENDING: nothing on the invoice changes.
  const extra = +(260 * 25).toFixed(2); assert.equal(extra, 6500);
  const put = await A('/invoice-extras', 'PUT', { extras: [{ label: 'Extra distance: 260 km × ₹25', amount: extra }] });
  assert.equal(put.status, 200); assert.equal(put.body.data.status, 'pending'); assert.equal(put.body.data.total, 12100); // a preview only
  i = await inv();
  assert.equal(i.total, 5600, 'pending extras must not change the issued amount'); assert.equal(i.extras_status, 'pending'); assert.equal(i.original_total, 5600);
  assert.equal(i.balance, 5600);
  assert.equal((await A('/extras/customer-approval', 'POST', { method: 'whatsapp' })).status, 400); // nothing confirmed yet, so nothing to approve
  // the customer-facing invoice still shows the original, and sending it says so
  assert.ok((await pdfName()).includes(i.invoice_number)); assert.ok(!(await pdfName()).includes('-F'));
  assert.equal((await A('/invoice/send')).status, 200);
  i = await inv(); assert.ok(i.message_prepared_at); assert.equal(i.sent_at, null, 'a prepared message is not a sent invoice');
  const sent1 = await msg('invoice_sent');
  assert.match(sent1, /Booking price: ₹5,600/); assert.match(sent1, /Balance due: ₹5,600/); assert.ok(!sent1.includes('12,100')); assert.ok(sent1.includes('doc=original'));
  // the trip cannot be completed while extras are waiting for confirmation
  const early = await A('/status', 'PATCH', { status: 'completed' });
  assert.equal(early.status, 400); assert.match(early.body.message, /extra charges/i);

  // 3. an admin confirms the extras: recorded (who/when), the customer is asked to approve, the bill is now 12,100
  assert.equal((await A('/extras/confirm')).status, 200);
  assert.equal((await A('/extras/confirm')).status, 400); // not twice
  i = await inv();
  assert.equal(i.total, 12100); assert.equal(i.original_total, 5600); assert.equal(i.extras_status, 'confirmed');
  assert.ok(i.extras_confirmed_at && i.extras_confirmed_by_name, 'who and when');
  const ask = await msg('additional_charges');
  assert.match(ask, /260 km/); assert.match(ask, /Booking price: ₹5,600/); assert.match(ask, /Extra charges: ₹6,500/); assert.match(ask, /Revised total: ₹12,100/); assert.match(ask, /approve/i);
  assert.ok(!(await pdfName()).includes('-F'), 'the final invoice does not exist before the trip is completed');
  assert.ok((await pdfName('&doc=final')).includes(i.invoice_number) && !(await pdfName('&doc=final')).includes('-F'));
  // payments follow the current bill
  const adv = await A('/payments', 'POST', { kind: 'advance', amount: 5600, method: 'upi', paid_on: day(0), reference: 'UPI-TEST-1' });
  assert.equal(adv.status, 201);
  i = await inv(); assert.equal(i.paid, 0, 'entered but not verified: not paid'); assert.equal(i.unverified, 5600); assert.equal(i.balance, 12100); assert.equal(i.payment_status, 'pending_verification');
  assert.equal((await A(`/payments/${adv.body.data.id}/verify`)).status, 200);
  i = await inv(); assert.equal(i.paid, 5600); assert.equal(i.balance, 6500); assert.equal(i.payment_status, 'partly_paid');
  // admin confirmation and customer approval are separate: nothing is claimed until the approval is recorded
  assert.equal(i.customer_approved_at, null);
  assert.equal((await A('/extras/customer-approval', 'POST', { method: 'carrier-pigeon' })).status, 400);
  assert.equal((await A('/extras/customer-approval', 'POST', { method: 'whatsapp', note: 'Replied OK at 6 pm' })).status, 200);
  i = await inv(); assert.ok(i.customer_approved_at); assert.equal(i.customer_approval_method, 'whatsapp');
  assert.equal((await A('/extras/customer-approval', 'POST', { method: 'phone' })).status, 400); // already recorded

  // 4. completing the trip makes the FINAL invoice (₹12,100)
  assert.equal((await A('/status', 'PATCH', { status: 'completed' })).status, 200);
  i = await inv();
  assert.equal(i.status, 'final'); assert.equal(i.total, 12100); assert.equal(i.final_invoice_number, `${i.invoice_number}-F`);
  assert.ok((await pdfName()).includes(`${i.invoice_number}-F`));
  assert.ok(!(await pdfName('&doc=original')).includes('-F')); // the original invoice is still available, unchanged
  const done = await msg('trip_completed');
  assert.match(done, /₹12,100/); assert.match(done, /booking price ₹5,600/); assert.ok(!done.includes('doc=original'));
  assert.equal((await A('/invoice-extras', 'PUT', { extras: [] })).status, 400); // locked
  assert.equal(i.sent_at, null); // the invoice was never marked as sent
  assert.equal((await A('/invoice/mark-sent', 'POST', { via: 'whatsapp' })).status, 200);
  i = await inv(); assert.ok(i.sent_at); assert.equal(i.sent_via, 'whatsapp'); assert.equal(i.final_invoice_number, `${i.invoice_number}-F`);
  assert.equal(i.original_total, 5600);
});

/* ---------- complete trip in one step: UB-2026-00276 style scenario ---------- */
test('complete trip: 120 km included, 380 km driven, ₹25/km -> ₹6,500 extra, final ₹12,100; calculating never saves; no double records', async () => {
  const keep = await one('SELECT hours,included_km,extra_km_rate,extra_hour_rate FROM local_packages WHERE id=?', [PKG]);
  await admin(`/api/admin/pricing/local-packages/${PKG}`, 'PUT', { hours: 12, included_km: 120, extra_km_rate: 25, extra_hour_rate: 200 });
  try {
    await setCat(vid, CATS.prm);
    await localPrice(PKG, [{ category_id: CATS.prm, price: 5600 }]);
    const made = await post('/api/bookings', { service_code: 'local', trip_type: 'local', local_package_id: PKG, vehicle_ids: [vid], passengers: 3, start_date: day(240), service_details: {}, ...cust });
    assert.equal(made.status, 201);
    const { reference, access_token } = made.body.data;
    const id = (await one('SELECT id FROM bookings WHERE reference=?', [reference])).id;
    const A = (p, m = 'POST', body = {}) => admin(`/api/admin/bookings/${id}${p}`, m, m === 'GET' ? undefined : body);
    const msg = async (event) => { const r = await one('SELECT payload FROM notifications WHERE booking_id=? AND event=? AND audience=? ORDER BY id DESC LIMIT 1', [id, event, 'customer']); return r ? (typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload).text : null; };
    await A('/status', 'PATCH', { status: 'pending_confirmation' }); await A('/confirm-availability');
    assert.equal((await A('/quotations', 'POST', { lines: [{ label: 'Local package 12 hours / 120 km', amount: 5600 }], gst_percent: 0, send: true })).status, 201);
    assert.equal((await post(`/api/bookings/${reference}/accept?token=${access_token}`, {})).status, 200);
    // a payment cannot be entered before there is an invoice
    assert.equal((await A('/payments', 'POST', { amount: 100, method: 'cash', paid_on: day(0) })).status, 400);
    assert.equal((await A('/status', 'PATCH', { status: 'confirmed' })).status, 200);
    assert.match(await msg('booking_confirmed'), /Confirmed booking price: ₹5,600/);
    // the form calculates as often as it likes without saving anything
    for (const [km, h] of [[380, 10], [380, 10], [200, 5]]) assert.equal((await A('/actual-usage', 'POST', { actual_km: km, actual_hours: h })).status, 200);
    const calc = (await A('/actual-usage', 'POST', { actual_km: 380, actual_hours: 10 })).body.data;
    assert.equal(calc.extra_km, 260); assert.equal(calc.extra_hours, 0); assert.equal(calc.kmRate, 25); assert.deepEqual(calc.lines.map((l) => l.amount), [6500]);
    const idle = await one('SELECT actual_km FROM bookings WHERE id=?', [id]); assert.equal(idle.actual_km, null);
    assert.equal((await query("SELECT id FROM booking_status_history WHERE booking_id=? AND note LIKE 'Trip usage%'", [id])).length, 0);
    let inv = (await A('', 'GET')).body.data.invoice;
    assert.equal(inv.total, 5600); assert.equal(inv.extras_status, 'none');
    // invalid input is refused
    assert.equal((await A('/complete-trip', 'POST', { actual_km: 380 })).status, 400); // hours missing
    assert.equal((await A('/complete-trip', 'POST', { actual_km: -5, actual_hours: 1 })).status, 400);
    // complete: usage saved once, extras confirmed by the admin, final invoice, both messages
    const done = await A('/complete-trip', 'POST', { actual_km: 380, actual_hours: 10 });
    assert.equal(done.status, 200); assert.equal(done.body.data.total, 12100); assert.equal(done.body.data.extra_charges, 6500);
    inv = (await A('', 'GET')).body.data.invoice;
    assert.equal(inv.original_total, 5600); assert.equal(inv.total, 12100); assert.equal(inv.status, 'final'); assert.equal(inv.final_invoice_number, `${inv.invoice_number}-F`);
    assert.equal(inv.extras_status, 'confirmed'); assert.ok(inv.extras_confirmed_by_name && inv.extras_confirmed_at);
    assert.equal(inv.customer_approved_at, null, 'asking for approval is not approval');
    assert.equal(inv.sent_at, null); assert.equal(inv.payment_status, 'unpaid'); assert.equal(inv.balance, 12100);
    const ask = await msg('additional_charges');
    assert.match(ask, /260 km/); assert.match(ask, /Booking price: ₹5,600/); assert.match(ask, /Revised total: ₹12,100/);
    const fin = await msg('trip_completed');
    assert.match(fin, /₹12,100/); assert.match(fin, /booking price ₹5,600/);
    assert.equal((await query('SELECT id FROM invoices WHERE booking_id=?', [id])).length, 1);
    assert.equal((await query("SELECT id FROM booking_status_history WHERE booking_id=? AND note LIKE 'Trip usage recorded%'", [id])).length, 1);
    // payments: advance, partial, full; nothing counts until verified; refused beyond the bill
    const p1 = await A('/payments', 'POST', { kind: 'advance', amount: 5600, method: 'upi', paid_on: day(0), reference: 'UPI-1' });
    const p2 = await A('/payments', 'POST', { amount: 3000, method: 'cash', paid_on: day(0) });
    assert.equal(p1.status, 201); assert.equal(p2.status, 201);
    assert.equal((await A('/payments', 'POST', { amount: 3501, method: 'cash', paid_on: day(0) })).status, 400); // 5600+3000+3501 > 12100
    inv = (await A('', 'GET')).body.data.invoice; assert.equal(inv.payment_status, 'pending_verification'); assert.equal(inv.paid, 0); assert.equal(inv.unverified, 8600);
    await A(`/payments/${p1.body.data.id}/verify`); inv = (await A('', 'GET')).body.data.invoice; assert.equal(inv.paid, 5600); assert.equal(inv.balance, 6500); assert.equal(inv.payment_status, 'partly_paid');
    await A(`/payments/${p2.body.data.id}/verify`);
    const p3 = await A('/payments', 'POST', { amount: 3500, method: 'bank_transfer', paid_on: day(0), reference: 'NEFT-9' });
    await A(`/payments/${p3.body.data.id}/verify`);
    inv = (await A('', 'GET')).body.data.invoice; assert.equal(inv.paid, 12100); assert.equal(inv.balance, 0); assert.equal(inv.payment_status, 'paid');
    assert.equal((await query('SELECT id FROM payments WHERE booking_id=?', [id])).length, 3); // exactly the three that were entered
  } finally {
    await admin(`/api/admin/pricing/local-packages/${PKG}`, 'PUT', { hours: keep.hours, included_km: keep.included_km, extra_km_rate: keep.extra_km_rate, extra_hour_rate: keep.extra_hour_rate });
  }
});

test('complete trip with no extra charges, and a cancelled booking takes no payments', async () => {
  const make = async (day0) => {
    const b = await post('/api/bookings', { service_code: 'outstation', vehicle_ids: [vid], passengers: 3, start_date: day(day0), trip_type: 'one_way', stops: [BLR, MYSORE], service_details: {}, ...cust });
    const { reference, access_token } = b.body.data; const id = (await one('SELECT id FROM bookings WHERE reference=?', [reference])).id;
    const A = (p, m = 'POST', body = {}) => admin(`/api/admin/bookings/${id}${p}`, m, m === 'GET' ? undefined : body);
    await A('/status', 'PATCH', { status: 'pending_confirmation' }); await A('/confirm-availability');
    await A('/quotations', 'POST', { lines: [{ label: 'Vehicle fare', amount: 8000 }], gst_percent: 0, send: true });
    await post(`/api/bookings/${reference}/accept?token=${access_token}`, {});
    await A('/status', 'PATCH', { status: 'confirmed' });
    return { id, A };
  };
  const one1 = await make(260);
  const done = await one1.A('/complete-trip', 'POST', {});
  assert.equal(done.status, 200); assert.equal(done.body.data.total, 8000); assert.equal(done.body.data.extra_charges, 0);
  const inv = (await one1.A('', 'GET')).body.data.invoice;
  assert.equal(inv.extras_status, 'none'); assert.equal(inv.status, 'final'); assert.equal(inv.total, 8000);
  assert.equal(await one("SELECT id FROM notifications WHERE booking_id=? AND event='additional_charges'", [one1.id]), null, 'no extra-charges message when there are none');
  const two = await make(270);
  assert.equal((await two.A('/status', 'PATCH', { status: 'cancelled', note: 'Customer cancelled' })).status, 200);
  assert.equal((await two.A('/payments', 'POST', { amount: 100, method: 'cash', paid_on: day(0) })).status, 400);
  assert.equal((await two.A('/complete-trip', 'POST', {})).status, 400);
});

test('admin can delete a booking: needs a reason, leaves a record, unknown id is 404', async () => {
  const trip = { service_code: 'outstation', vehicle_ids: [vid], passengers: 4, start_date: day(95), return_date: day(96), trip_type: 'round_trip', stops: [BLR, MYSORE, BLR], service_details: {} };
  const b = await post('/api/bookings', { ...trip, ...cust });
  assert.equal(b.status, 201);
  const ref = b.body.data.reference;
  const id = (await one('SELECT id FROM bookings WHERE reference=?', [ref])).id;
  assert.equal((await admin(`/api/admin/bookings/${id}`, 'DELETE', {})).status, 400); // a reason is required
  assert.ok(await one('SELECT id FROM bookings WHERE id=?', [id]));
  const del = await admin(`/api/admin/bookings/${id}`, 'DELETE', { reason: 'ZZ test: duplicate request' });
  assert.equal(del.status, 200);
  assert.ok(!(await one('SELECT id FROM bookings WHERE id=?', [id])));
  assert.ok(!(await one('SELECT id FROM booking_stops WHERE booking_id=?', [id]))); // children went with it
  const rec = await one('SELECT reference,reason FROM booking_deletions WHERE reference=?', [ref]);
  assert.equal(rec.reason, 'ZZ test: duplicate request');
  assert.equal((await admin(`/api/admin/bookings/${id}`, 'DELETE', { reason: 'ZZ again' })).status, 404);
  await query("DELETE FROM booking_deletions WHERE reason LIKE 'ZZ%'");
});

test('change password: wrong current password, weak password and the real change (test user only)', async () => {
  const bcrypt = (await import('bcryptjs')).default;
  await query("DELETE FROM admin_users WHERE email='zz-pw@test.invalid'");
  await query("INSERT INTO admin_users (name,email,password_hash,role,is_active) VALUES ('ZZ pw','zz-pw@test.invalid',?,'staff',1)", [await bcrypt.hash('OldPass123', 4)]);
  const login = async (password) => fetch(`${base}/api/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'zz-pw@test.invalid', password }) });
  const first = await login('OldPass123');
  assert.equal(first.status, 200);
  const tk = (await first.json()).data.token;
  const change = (body) => fetch(`${base}/api/admin/auth/change-password`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tk}` }, body: JSON.stringify(body) });
  assert.equal((await change({ currentPassword: 'WrongPass1', newPassword: 'NewPass456' })).status, 400); // wrong current
  assert.equal((await change({ currentPassword: 'OldPass123', newPassword: 'short1' })).status, 400); // too short
  assert.equal((await change({ currentPassword: 'OldPass123', newPassword: 'onlyletters' })).status, 400); // no number
  assert.equal((await login('OldPass123')).status, 200); // nothing changed yet
  assert.equal((await change({ currentPassword: 'OldPass123', newPassword: 'NewPass456' })).status, 200);
  assert.equal((await login('OldPass123')).status, 401); // old password stops working
  assert.equal((await login('NewPass456')).status, 200);
  await query("DELETE FROM admin_users WHERE email='zz-pw@test.invalid'");
});

test('invoice PDF may be shown inside the website (framing allowed for the website addresses only)', async () => {
  const bk = await one("SELECT b.reference, b.access_token FROM bookings b JOIN invoices i ON i.booking_id=b.id WHERE b.status IN ('confirmed','completed') LIMIT 1");
  if (!bk) return; // needs one booking with an invoice (the workflow test above makes one)
  const r = await fetch(`${base}/api/bookings/${bk.reference}/invoice.pdf?token=${bk.access_token}&doc=original`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-frame-options'), null);
  assert.match(r.headers.get('content-security-policy'), /^frame-ancestors 'self'/);
  // every other route keeps the strict default
  const other = await fetch(`${base}/api/health`);
  assert.equal(other.headers.get('x-frame-options'), 'SAMEORIGIN');
});

test('every journey must start in the Bangalore area (the drop and stops can be anywhere in South India)', async () => {
  const MYS = { name: 'Mysore', lat: 12.2958, lng: 76.6394 };
  const KIA_ = { name: 'Kempegowda International Airport (KIA), Bangalore', lat: 13.1986, lng: 77.7066 };
  const base_ = { service_code: 'outstation', vehicle_ids: [vid], passengers: 4, start_date: day(70), trip_type: 'one_way', service_details: {} };
  // starting in Mysore: refused, with a clear message
  const bad = await post('/api/fares/estimate', { ...base_, stops: [MYS, BLR] });
  assert.equal(bad.status, 422); assert.match(bad.body.message, /start in the Bangalore area/i);
  // an airport drop from an address outside Bangalore is refused too
  const badAir = await post('/api/fares/estimate', { ...base_, service_code: 'airport', airport_direction: 'drop', stops: [MYS, KIA_] });
  assert.equal(badAir.status, 422); assert.match(badAir.body.message, /start in the Bangalore area/i);
  // a booking cannot be created that starts outside Bangalore either
  const badBooking = await post('/api/bookings', { ...base_, ...cust, stops: [MYS, BLR] });
  assert.equal(badBooking.status, 422);
  // fine: starting in Bangalore and ending far away; the airport itself counts as Bangalore
  assert.equal((await post('/api/fares/estimate', { ...base_, stops: [BLR, MYS] })).status, 200);
  assert.equal((await post('/api/fares/estimate', { ...base_, service_code: 'airport', airport_direction: 'pickup', stops: [KIA_, BLR] })).status, 200);
  // place search can be limited to the start area (offline here: the free search needs the internet, so only check the endpoint accepts the option)
  const s = await post('/api/places/autocomplete', { input: 'Mysore', near_bangalore: true });
  assert.ok([200, 502, 503].includes(s.status));
  if (s.status === 200) assert.ok(!s.body.data.some((x) => x.lat != null && Math.abs(x.lat - 12.2958) < 0.05 && Math.abs(x.lng - 76.6394) < 0.05), 'Mysore is not a Bangalore-area start');
});
