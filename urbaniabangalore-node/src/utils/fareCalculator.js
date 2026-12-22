// Pure fare engine. No I/O: easy to unit test, and only ever runs on the server.
export const AT_ACTUALS = ['Toll charges', 'Parking', 'State entry permits', 'Sightseeing entry tickets'];
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * @param {object} rate    vehicle_pricing row (per_km_rate, min_km_per_day, driver_allowance_per_day,
 *                         night_allowance, extra_km_rate, waiting_charge_per_hour, extra_hour_rate, base_fare)
 * @param {object} trip    { routeKm, days, nights, waitingHours, extraHours, tolls, parking,
 *                           otherCharges: [{label, amount}], vehicles }
 * @param {object} rules   { gstPercent, surcharges: [{label, type:'percent'|'amount', value}] }
 */
export function calculateFare(rate, trip, rules = {}) {
  const calendarDays = Math.max(1, Math.floor(trip.days ?? 1));
  const minDays = Math.max(1, Math.floor(rate.min_billing_days ?? 1));
  const days = Math.max(calendarDays, minDays); // billing policy: calendar days, but never fewer than the vehicle's minimum billing days
  const nights = Math.max(0, Math.floor(trip.nights ?? calendarDays - 1));
  const routeKm = Math.max(0, Number(trip.routeKm) || 0);
  const vehicles = Math.max(1, Math.floor(trip.vehicles ?? 1));

  const includedKm = rate.min_km_per_day * days;
  const billableKm = Math.max(routeKm, includedKm); // Billable KM = max(actual, minDaily × days)
  const extraKm = Math.max(0, routeKm - includedKm);
  const extraKmRate = rate.extra_km_rate > 0 ? rate.extra_km_rate : rate.per_km_rate;

  const lines = [];
  const add = (code, label, amount, meta = {}) => {
    if (amount) lines.push({ code, label, amount: r2(amount), ...meta });
  };

  add('base', 'Base fare', rate.base_fare);
  add('vehicle', `Vehicle fare (${includedKm} km included @ ₹${rate.per_km_rate}/km)`, includedKm * rate.per_km_rate, {
    km: includedKm,
    rate: rate.per_km_rate,
  });
  add('extra_km', `Extra distance (${r2(extraKm)} km @ ₹${extraKmRate}/km)`, extraKm * extraKmRate, {
    km: r2(extraKm),
    rate: extraKmRate,
  });
  add('driver', `Driver allowance (${days} day${days > 1 ? 's' : ''})`, rate.driver_allowance_per_day * days);
  add('night', `Night allowance (${nights} night${nights > 1 ? 's' : ''})`, rate.night_allowance * nights);
  add('waiting', `Waiting charges (${trip.waitingHours || 0} h)`, rate.waiting_charge_per_hour * (trip.waitingHours || 0));
  add('extra_hours', `Extra hours (${trip.extraHours || 0} h)`, rate.extra_hour_rate * (trip.extraHours || 0));

  // Per-vehicle subtotal, then multiply for multi-vehicle bookings
  const perVehicle = lines.reduce((s, l) => s + l.amount, 0);
  let subtotal = perVehicle * vehicles;
  if (vehicles > 1) lines.push({ code: 'vehicles', label: `× ${vehicles} vehicles`, amount: r2(perVehicle * (vehicles - 1)) });

  // Pass-through costs: toll/parking are set by admin or taken at actuals, never by the customer
  const tollsAndParking = [];
  if (trip.tolls) tollsAndParking.push({ code: 'tolls', label: 'Toll charges', amount: r2(trip.tolls) });
  if (trip.parking) tollsAndParking.push({ code: 'parking', label: 'Parking charges', amount: r2(trip.parking) });
  for (const o of trip.otherCharges ?? []) tollsAndParking.push({ code: 'other', label: o.label, amount: r2(o.amount) });
  for (const l of tollsAndParking) {
    lines.push(l);
    subtotal += l.amount;
  }

  for (const s of rules.surcharges ?? []) {
    const amt = s.type === 'percent' ? subtotal * (s.value / 100) : s.value;
    if (amt) lines.push({ code: 'surcharge', label: s.label, amount: r2(amt) });
  }

  const taxable = lines.reduce((s, l) => s + l.amount, 0);
  const gstPercent = rules.gstPercent ?? 0;
  const gst = r2(taxable * (gstPercent / 100));

  return {
    routeKm: r2(routeKm),
    calendarDays,
    billingDays: days,
    minBillingDays: minDays,
    includedKm,
    billableKm: r2(billableKm),
    extraKm: r2(extraKm),
    lines,
    subtotal: r2(taxable),
    gstPercent,
    gst,
    total: r2(taxable + gst),
    // charges that are NOT in the estimate: paid at the real amount, never guessed
    payableAtActuals: AT_ACTUALS,
    // the exact prices used, saved with the quotation so later price changes never alter it
    config: { pricing_category: rate.category ?? null, pricing_category_id: rate.category_id ?? null, per_km_rate: Number(rate.per_km_rate), min_km_per_day: Number(rate.min_km_per_day), extra_km_rate: Number(extraKmRate), driver_allowance_per_day: Number(rate.driver_allowance_per_day),
      night_allowance: Number(rate.night_allowance || 0), min_billing_days: minDays, base_fare: Number(rate.base_fare || 0), gst_percent: gstPercent },
    // when the trip is shorter than the daily minimum, say so: the adjustment is never silent
    minimumKm: routeKm < includedKm && rate.min_km_per_day > 0 ? { actualKm: r2(routeKm), perDay: Number(rate.min_km_per_day), days, chargedKm: includedKm } : null,
    note: `${routeKm < includedKm && rate.min_km_per_day > 0 ? `Minimum distance charge: ${rate.min_km_per_day} km a day × ${days} day${days > 1 ? 's' : ''} = ${includedKm} km. Your trip is about ${r2(routeKm)} km, so ${includedKm} km is charged. ` : ''}Estimate only. Tolls, parking, state permits and entry tickets are paid at actuals unless stated in the package.`,
  };
}


/* ------------------------------------------------------------------------------------------------
 * Service-specific engines. Each service has its own rules, so an airport run is never priced like
 * a day rental. All of them end with the same tolls / surcharge / GST step.
 * -----------------------------------------------------------------------------------------------*/
function finish(lines, perVehicleCount, trip, rules, meta = {}) {
  const vehicles = Math.max(1, Math.floor(trip.vehicles ?? 1));
  const perVehicle = lines.reduce((s, l) => s + l.amount, 0);
  let subtotal = perVehicle * vehicles;
  if (vehicles > 1) lines.push({ code: 'vehicles', label: `× ${vehicles} vehicles`, amount: r2(perVehicle * (vehicles - 1)) });
  const extras = [];
  if (trip.tolls) extras.push({ code: 'tolls', label: 'Toll charges', amount: r2(trip.tolls) });
  if (trip.parking) extras.push({ code: 'parking', label: 'Parking charges', amount: r2(trip.parking) });
  for (const o of trip.otherCharges ?? []) extras.push({ code: 'other', label: o.label, amount: r2(o.amount) });
  for (const l of extras) { lines.push(l); subtotal += l.amount; }
  for (const sc of rules.surcharges ?? []) {
    const amt = sc.type === 'percent' ? subtotal * (sc.value / 100) : sc.value;
    if (amt) lines.push({ code: 'surcharge', label: sc.label, amount: r2(amt) });
  }
  const taxable = lines.reduce((s, l) => s + l.amount, 0);
  const gstPercent = rules.gstPercent ?? 0;
  // exclusive (default): GST is added on top. inclusive: the listed prices already contain GST, so it is shown inside the total.
  const inclusive = rules.gstMode === 'inclusive' && gstPercent > 0;
  const gst = r2(inclusive ? taxable - taxable / (1 + gstPercent / 100) : taxable * (gstPercent / 100));
  return { lines, subtotal: r2(inclusive ? taxable - gst : taxable), gstPercent, gst, gstMode: inclusive ? 'inclusive' : 'exclusive', total: r2(inclusive ? taxable : taxable + gst),
    payableAtActuals: AT_ACTUALS,
    note: 'Estimate only. Tolls, parking, state permits and entry tickets are paid at actuals unless stated.', ...meta };
}

/** Airport transfer and single corporate transfer: fixed fare covering `included_km`, extra distance after that.
 *  No daily driver allowance and no minimum-km-per-day (this is NOT a day rental). */
export function calculateTransferFare(rate, trip, rules = {}) {
  const routeKm = Math.max(0, Number(trip.routeKm) || 0);
  const includedKm = Math.max(0, Number(rate.included_km) || 0);
  const extraKm = Math.max(0, routeKm - includedKm);
  const extraRate = rate.extra_km_rate > 0 ? rate.extra_km_rate : rate.per_km_rate;
  const lines = [];
  const add = (code, label, amount, meta = {}) => { if (amount) lines.push({ code, label, amount: r2(amount), ...meta }); };
  const baseName = trip.fareLabel || 'Transfer fare';
  add('base', includedKm ? `${baseName} (up to ${includedKm} km)` : baseName, rate.base_fare);
  add('extra_km', `Extra distance (${r2(extraKm)} km @ ₹${extraRate}/km)`, extraKm * extraRate, { km: r2(extraKm), rate: extraRate });
  // free waiting window is configurable; only the time beyond it is charged
  const freeH = (Number(rules.freeWaitingMinutes) || 0) / 60;
  const chargeableH = Math.max(0, (Number(trip.waitingHours) || 0) - freeH);
  add('waiting', `Extra waiting (${r2(chargeableH)} h @ ₹${rate.waiting_charge_per_hour}/h)`, chargeableH * rate.waiting_charge_per_hour);
  for (const o of rules.fixedExtras ?? []) add(o.code || 'other', o.label, o.amount); // e.g. airport parking, late-night surcharge
  const out = finish(lines, 1, trip, rules, { engine: 'transfer', routeKm: r2(routeKm), billingDays: 1, includedKm, extraKm: r2(extraKm), freeWaitingMinutes: rules.freeWaitingMinutes ?? 0,
    config: { base_fare: Number(rate.base_fare), included_km: includedKm, extra_km_rate: Number(extraRate), waiting_charge_per_hour: Number(rate.waiting_charge_per_hour), gst_percent: rules.gstPercent ?? 0 } });
  return out;
}

/** Local rental package: fixed package price for the vehicle + optional extra hours / km at the package's own rates. */
export function calculateLocalFare(pkg, price, trip, rules = {}) {
  const lines = [];
  const add = (code, label, amount) => { if (amount) lines.push({ code, label, amount: r2(amount) }); };
  add('package', `${pkg.name} (${pkg.hours} hours / ${pkg.included_km} km)`, price);
  const xh = Math.max(0, Number(trip.extraHours) || 0), xk = Math.max(0, Number(trip.extraKm) || 0);
  add('extra_hours', `Extra hours (${xh} h @ ₹${pkg.extra_hour_rate}/h)`, xh * pkg.extra_hour_rate);
  add('extra_km', `Extra distance (${xk} km @ ₹${pkg.extra_km_rate}/km)`, xk * pkg.extra_km_rate);
  return finish(lines, 1, trip, rules, { engine: 'local', routeKm: 0, billingDays: 1, includedKm: pkg.included_km, extraKm: xk,
    config: { package: pkg.name, hours: pkg.hours, included_km: pkg.included_km, package_price: Number(price), extra_hour_rate: Number(pkg.extra_hour_rate), extra_km_rate: Number(pkg.extra_km_rate), gst_percent: rules.gstPercent ?? 0 } });
}

/** Used when no approved tariff exists: the customer still gets to request a quotation, admin sets the price. */
export const customQuoteFare = (reason = 'Price will be confirmed in your quotation') => ({
  engine: 'custom_quote', customQuote: true, routeKm: 0, billingDays: 1, lines: [{ code: 'quote', label: reason, amount: 0 }],
  subtotal: 0, gstPercent: 0, gst: 0, total: 0, note: 'No fixed tariff is set for this vehicle and service yet.',
});

/** Wedding / event transport: a daily fare for each vehicle (NOT per km). The fare covers `included_hours` and `included_trips`
 *  each day; hours and trips beyond that are charged at their own rates. Route distance is shown but never billed. */
export function calculateWeddingFare(rate, trip, rules = {}) {
  const days = Math.max(1, Math.floor(trip.days ?? 1));
  const lines = [];
  const add = (code, label, amount, meta = {}) => { if (amount) lines.push({ code, label, amount: r2(amount), ...meta }); };
  const daily = Number(rate.base_fare);
  add('daily', `Daily rental (${days} day${days > 1 ? 's' : ''} × ₹${daily})`, daily * days, { days, rate: daily });
  const hrsCovered = rate.included_hours != null ? Number(rate.included_hours) : null;
  const hrs = Number(trip.hours) || 0;
  const extraHoursPerDay = hrsCovered != null && hrs > hrsCovered ? r2(hrs - hrsCovered) : 0;
  const nights = days - 1, nightRate = Number(rate.night_allowance) || 0;
  add('overnight', `Overnight and driver stay (${nights} night${nights > 1 ? 's' : ''} × ₹${nightRate})`, nights > 0 ? nights * nightRate : 0, { nights, rate: nightRate });
  add('extra_hours', `Extra hours (${extraHoursPerDay} h a day × ${days} day${days > 1 ? 's' : ''} @ ₹${rate.extra_hour_rate}/h)`, extraHoursPerDay * days * Number(rate.extra_hour_rate), { hours: r2(extraHoursPerDay * days) });
  const tripsCovered = rate.included_trips != null ? Number(rate.included_trips) : null;
  const trips = Number(trip.trips) || 0;
  const extraTrips = tripsCovered != null && trips > tripsCovered * days ? trips - tripsCovered * days : 0;
  add('extra_trips', `Additional trips (${extraTrips} @ ₹${rate.extra_trip_charge})`, extraTrips * Number(rate.extra_trip_charge), { trips: extraTrips });
  add('waiting', `Additional waiting (${trip.waitingHours || 0} h @ ₹${rate.waiting_charge_per_hour}/h)`, (Number(trip.waitingHours) || 0) * Number(rate.waiting_charge_per_hour));
  return finish(lines, days, trip, rules, { engine: 'wedding_event', routeKm: r2(Number(trip.routeKm) || 0), billingDays: days, includedKm: 0, extraKm: 0, eventHoursCovered: hrsCovered, eventTripsCovered: tripsCovered,
    config: { daily_fare: daily, included_hours: hrsCovered, included_trips: tripsCovered, extra_hour_rate: Number(rate.extra_hour_rate), extra_trip_charge: Number(rate.extra_trip_charge), waiting_charge_per_hour: Number(rate.waiting_charge_per_hour), gst_percent: rules.gstPercent ?? 0 },
    note: 'Event pricing: a daily fare for each vehicle. Route distance is not charged. Tolls, parking and permits are paid at actuals unless stated.' });
}

/** Corporate monthly contract (admin tool; the customer always gets a custom quotation).
 *  Each vehicle each month: km cost (daily km × working days × cost per km) + driver + other costs, plus the configured margin,
 *  plus overtime hours and extra km. Then × number of vehicles × months. */
export function calculateCorporateContract(cfg, input, rules = {}) {
  const count = Math.max(1, Math.floor(input.vehicles ?? 1)), months = Math.max(1, Math.floor(input.months ?? 1));
  const monthlyKm = r2((Number(input.dailyKm) || 0) * (Number(input.workingDays) || 0));
  const kmCost = r2(monthlyKm * Number(cfg.per_km_cost)), driver = r2(cfg.driver_monthly), other = r2(cfg.other_monthly);
  const cost = r2(kmCost + driver + other);
  const margin = r2(cost * (Number(cfg.margin_percent) / 100));
  const overtime = r2((Number(input.overtimeHours) || 0) * Number(cfg.overtime_per_hour));
  const extraKm = r2((Number(input.extraKm) || 0) * Number(cfg.extra_km_rate));
  const monthlyPerVehicle = r2(cost + margin + overtime + extraKm);
  const monthly = r2(monthlyPerVehicle * count), subtotal = r2(monthly * months);
  const gstPercent = rules.gstPercent ?? 0, gst = r2(subtotal * (gstPercent / 100));
  return { vehicles: count, months, workingDays: Number(input.workingDays) || 0, dailyKm: Number(input.dailyKm) || 0, monthlyKm,
    perVehicleMonthly: { kmCost, driver, other, margin, overtime, extraKm, total: monthlyPerVehicle },
    monthly, subtotal, gstPercent, gst, total: r2(subtotal + gst),
    lines: [{ label: `Monthly contract: ${count} vehicle${count > 1 ? 's' : ''} × ${months} month${months > 1 ? 's' : ''} (₹${monthlyPerVehicle} per vehicle per month; ${Number(input.workingDays) || 0} working days, ${monthlyKm} km a month)`, amount: subtotal }] };
}
