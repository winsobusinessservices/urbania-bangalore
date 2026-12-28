import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFare, calculateTransferFare, calculateLocalFare, customQuoteFare } from '../src/utils/fareCalculator.js';

// ---- Airport / transfer: fixed fare, NO driver allowance, NO daily minimum km ----
const airportRate = { base_fare: 1500, included_km: 40, per_km_rate: 20, extra_km_rate: 0, waiting_charge_per_hour: 200, driver_allowance_per_day: 700, min_km_per_day: 300, night_allowance: 300 };

test('airport: short run costs only the fixed fare (no 250/300 km minimum, no driver allowance)', () => {
  const f = calculateTransferFare(airportRate, { routeKm: 34 }, {});
  assert.equal(f.subtotal, 1500);
  assert.equal(f.total, 1500);
  assert.ok(!f.lines.some((l) => ['driver', 'night'].includes(l.code)), 'no driver/night allowance on airport');
  assert.equal(f.billingDays, 1);
});
test('airport: distance beyond the included km is charged', () => {
  const f = calculateTransferFare(airportRate, { routeKm: 55 }, {});
  assert.equal(f.extraKm, 15);
  assert.equal(f.subtotal, 1500 + 15 * 20);
});
test('airport: free waiting window is not charged, extra waiting is', () => {
  const free = calculateTransferFare(airportRate, { routeKm: 20, waitingHours: 1 }, { freeWaitingMinutes: 60 });
  assert.equal(free.subtotal, 1500);
  const extra = calculateTransferFare(airportRate, { routeKm: 20, waitingHours: 2.5 }, { freeWaitingMinutes: 60 });
  assert.equal(extra.subtotal, 1500 + 1.5 * 200);
});
test('airport: parking is added when configured, GST only when a rate is given', () => {
  const f = calculateTransferFare(airportRate, { routeKm: 20 }, { fixedExtras: [{ label: 'Airport parking', amount: 150 }], gstPercent: 5 });
  assert.equal(f.subtotal, 1650);
  assert.equal(f.gst, 82.5);
  assert.equal(calculateTransferFare(airportRate, { routeKm: 20 }, {}).gst, 0);
});

// ---- Outstation: exactly the formula in the brief ----
const out = { per_km_rate: 28, min_km_per_day: 300, driver_allowance_per_day: 500, night_allowance: 0, extra_km_rate: 28, waiting_charge_per_hour: 0, extra_hour_rate: 0, base_fare: 0 };
test('outstation: billable km = max(route, min km x days); fare = km x rate + driver x days', () => {
  const short = calculateFare(out, { routeKm: 400, days: 3 }, {});
  assert.equal(short.billableKm, 900);
  assert.equal(short.subtotal, 900 * 28 + 3 * 500);
  const long = calculateFare(out, { routeKm: 1100, days: 3 }, {});
  assert.equal(long.billableKm, 1100);
  assert.equal(long.subtotal, 1100 * 28 + 3 * 500);
});
test('outstation: separate rate per vehicle', () => {
  const big = { ...out, per_km_rate: 42, driver_allowance_per_day: 700 };
  assert.ok(calculateFare(big, { routeKm: 500, days: 2 }, {}).total > calculateFare(out, { routeKm: 500, days: 2 }, {}).total);
});
test('wedding: multi-day with several vehicles multiplies the vehicle charge, decoration is added once per request', () => {
  const f = calculateFare(out, { routeKm: 100, days: 2, vehicles: 2, otherCharges: [{ label: 'Vehicle decoration', amount: 3000 }] }, {});
  assert.equal(f.subtotal, (600 * 28 + 2 * 500) * 2 + 3000);
});

// ---- Local rental ----
const pkg4 = { name: '4 Hours / 40 KM', hours: 4, included_km: 40, extra_km_rate: 18, extra_hour_rate: 150 };
test('local: package price only', () => {
  const f = calculateLocalFare(pkg4, 1800, {}, {});
  assert.equal(f.subtotal, 1800);
  assert.ok(!f.lines.some((l) => l.code === 'driver'));
});
test('local: extra hours and extra km at the package rates, then GST', () => {
  const f = calculateLocalFare(pkg4, 1800, { extraHours: 2, extraKm: 10 }, { gstPercent: 5 });
  assert.equal(f.subtotal, 1800 + 2 * 150 + 10 * 18);
  assert.equal(f.gst, +((1800 + 300 + 180) * 0.05).toFixed(2));
});
test('local 8h and 12h packages price independently', () => {
  assert.equal(calculateLocalFare({ ...pkg4, hours: 8, included_km: 80 }, 3200, {}, {}).subtotal, 3200);
  assert.equal(calculateLocalFare({ ...pkg4, hours: 12, included_km: 120 }, 4500, {}, {}).subtotal, 4500);
});

test('custom quote flags the booking instead of inventing a price', () => {
  const f = customQuoteFare();
  assert.equal(f.customQuote, true);
  assert.equal(f.total, 0);
});
