import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFare } from '../src/utils/fareCalculator.js';

const rate = { per_km_rate: 18, min_km_per_day: 250, driver_allowance_per_day: 500, night_allowance: 300,
  extra_km_rate: 18, waiting_charge_per_hour: 0, extra_hour_rate: 0, base_fare: 0 };

test('uses minimum daily km when route is shorter', () => {
  const f = calculateFare(rate, { routeKm: 300, days: 2 }, { gstPercent: 5 });
  assert.equal(f.billableKm, 500);
  assert.equal(f.extraKm, 0);
  // 500*18 + 2*500 + 1*300 = 10300 ; gst 515
  assert.equal(f.subtotal, 10300);
  assert.equal(f.total, 10815);
});

test('charges extra km when route exceeds minimum', () => {
  const f = calculateFare(rate, { routeKm: 700, days: 2 }, {});
  assert.equal(f.billableKm, 700);
  assert.equal(f.extraKm, 200);
  assert.equal(f.subtotal, 700 * 18 + 1000 + 300);
});

test('multiple vehicles and surcharge', () => {
  const f = calculateFare(rate, { routeKm: 100, days: 1, vehicles: 2 }, { surcharges: [{ label: 'Peak', type: 'percent', value: 10 }] });
  const one = 250 * 18 + 500;
  assert.equal(f.subtotal, one * 2 * 1.1);
});

test('worked example: 3 days, 1,022 km, 300 km/day, Rs42/km, Rs700/day driver = Rs45,024', () => {
  const f = calculateFare({ per_km_rate: 42, min_km_per_day: 300, driver_allowance_per_day: 700, extra_km_rate: 0, night_allowance: 0 }, { routeKm: 1022, days: 3 }, {});
  assert.equal(f.includedKm, 900);
  assert.equal(f.extraKm, 122);
  const by = Object.fromEntries(f.lines.map((l) => [l.code, l.amount]));
  assert.equal(by.vehicle, 37800); assert.equal(by.extra_km, 5124); assert.equal(by.driver, 2100);
  assert.equal(f.total, 45024);
  assert.deepEqual(f.payableAtActuals, ['Toll charges', 'Parking', 'State entry permits', 'Sightseeing entry tickets']);
  assert.equal(f.config.per_km_rate, 42); // the prices used are saved with the quotation
});
test('fewer km than included: charged for the included km only, no extra km', () => {
  const f = calculateFare({ per_km_rate: 25, min_km_per_day: 300, driver_allowance_per_day: 600 }, { routeKm: 150, days: 2 }, {});
  assert.equal(f.extraKm, 0); assert.equal(f.total, 600 * 25 + 1200);
});
test('a separate extra-km price is used when set', () => {
  const f = calculateFare({ per_km_rate: 40, min_km_per_day: 300, extra_km_rate: 50, driver_allowance_per_day: 0 }, { routeKm: 400, days: 1 }, {});
  assert.equal(f.total, 300 * 40 + 100 * 50);
});
test('minimum billing days: a 1-day trip on a 2-day-minimum vehicle is billed for 2 days', () => {
  const f = calculateFare({ per_km_rate: 30, min_km_per_day: 300, min_billing_days: 2, driver_allowance_per_day: 500 }, { routeKm: 100, days: 1 }, {});
  assert.equal(f.calendarDays, 1); assert.equal(f.billingDays, 2); assert.equal(f.includedKm, 600);
  assert.equal(f.total, 600 * 30 + 1000);
});
