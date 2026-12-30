// Maps provider, server-side only (keys are never sent to the browser):
//   - GOOGLE_MAPS_SERVER_KEY set  -> Google Places (New) + Routes API (needs a Google billing account)
//   - no key (default, FREE)      -> OpenStreetMap: Photon search + OSRM real road routing, no card needed
// An approximate straight-line x1.3 estimate is used only if the free routing service is down AND
// ALLOW_APPROX_ROUTES=true, and is always flagged approximate:true.
import { env } from './env.js';
import { HttpError } from '../utils/http.js';
import { query } from './db.js';

// Used for location search when no Google key is configured: our own destinations + common Bangalore points.
const BASE_PLACES = [
  ['Bangalore', 12.9716, 77.5946], ['Kempegowda International Airport (KIA), Bangalore', 13.1986, 77.7066],
  ['Bangalore Railway Station (Majestic)', 12.9784, 77.5724], ['Whitefield, Bangalore', 12.9698, 77.7500],
  ['Electronic City, Bangalore', 12.8452, 77.6602], ['Koramangala, Bangalore', 12.9352, 77.6245],
  ['Indiranagar, Bangalore', 12.9784, 77.6408], ['Hebbal, Bangalore', 13.0358, 77.5970],
  ['Jayanagar, Bangalore', 12.9250, 77.5938], ['Yeshwanthpur, Bangalore', 13.0285, 77.5400],
];
async function localSearch(input) {
  const q = input.trim().toLowerCase();
  const dest = await query("SELECT name,latitude,longitude FROM destinations WHERE status='published' AND latitude IS NOT NULL AND name LIKE ? ORDER BY name LIMIT 8", [`%${q}%`]);
  const out = [...BASE_PLACES.filter(([n]) => n.toLowerCase().includes(q)).map(([text, lat, lng]) => ({ text, lat, lng })),
    ...dest.map((d) => ({ text: d.name, lat: Number(d.latitude), lng: Number(d.longitude) }))];
  return out.slice(0, 8);
}

// We only serve South India: Karnataka, Kerala, Tamil Nadu, Andhra Pradesh, Goa, Telangana, Puducherry.
export const SERVICE_AREA_TEXT = 'We serve South India only: Karnataka, Kerala, Tamil Nadu, Andhra Pradesh, Goa, Telangana and Puducherry.';
const SOUTH = ['karnataka', 'kerala', 'tamil nadu', 'andhra pradesh', 'goa', 'telangana', 'puducherry', 'pondicherry'];
const OTHER = ['maharashtra', 'gujarat', 'rajasthan', 'madhya pradesh', 'chhattisgarh', 'odisha', 'orissa', 'jharkhand', 'west bengal', 'bihar', 'uttar pradesh', 'delhi', 'haryana', 'punjab', 'himachal', 'uttarakhand', 'assam', 'sikkim', 'meghalaya', 'manipur', 'mizoram', 'nagaland', 'tripura', 'arunachal', 'jammu', 'ladakh', 'chandigarh', 'andaman', 'lakshadweep', 'daman', 'dadra'];
/** True when a place name/state text is in South India. Unknown (no state in the text) is allowed; the map box below still applies. */
export const textInSouthIndia = (t) => { const s = String(t || '').toLowerCase(); return SOUTH.some((x) => s.includes(x)) || !OTHER.some((x) => s.includes(x)); };
// rough outer box of the six states (final check for coordinates)
export const inSouthIndiaBox = (lat, lng) => lat >= 8.0 && lat <= 19.95 && lng >= 74.0 && lng <= 80.4;

// Every journey starts in the Bangalore area (the airport, Electronic City, Whitefield, Hoskote, Nelamangala... are all inside).
// The drop-off and the stops can be anywhere in South India. Change the radius here if the business area grows.
export const BANGALORE = { lat: 12.9716, lng: 77.5946 };
export const START_RADIUS_KM = 60;
export const START_AREA_TEXT = `Our journeys start in the Bangalore area. Please choose a starting point in or near Bangalore (within ${START_RADIUS_KM} km of the city centre).`;

const hav = (a, b) => {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export const inBangaloreArea = (lat, lng) => hav({ lat, lng }, BANGALORE) <= START_RADIUS_KM;

const UA = { 'User-Agent': 'UrbaniaBangaloreBooking/1.0' };
const timed = (url, opt = {}) => fetch(url, { ...opt, headers: { ...UA, ...(opt.headers || {}) }, signal: AbortSignal.timeout(9000) });

async function osmSearch(input, limit = 6) {
  const r = await timed(`https://photon.komoot.io/api/?q=${encodeURIComponent(input)}&limit=${limit + 4}&lang=en&lat=12.9716&lon=77.5946`);
  if (!r.ok) throw new Error('photon');
  const j = await r.json();
  return (j.features ?? []).filter((f) => f.properties?.countrycode === 'IN' && textInSouthIndia(f.properties.state) && inSouthIndiaBox(f.geometry.coordinates[1], f.geometry.coordinates[0])).slice(0, limit).map((f) => {
    const p = f.properties;
    const text = [...new Set([p.name, p.street, p.district || p.locality, p.city, p.state].filter(Boolean))].join(', ');
    return { text, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
  });
}

const shortName = (s) => String(s?.name ?? 'location').split(',')[0].split('|')[0].trim();
const reselect = (s) => new HttpError(422, `We could not find "${shortName(s)}" on the map. Please select it again from the suggestions (or drop a pin).`);

/** Every stop must end up with real coordinates. A name is NEVER looked up again here: a second lookup can pick a different place. */
async function withCoordinates(stops) {
  const out = [];
  for (const s of stops) {
    let { lat, lng } = s;
    if ((lat == null || lng == null) && s.placeId && env.googleKey) {
      try { const d = await placeDetails(s.placeId); lat = d.lat; lng = d.lng; } catch { throw reselect(s); }
    }
    if (lat == null || lng == null) throw reselect(s);
    lat = Number(lat); lng = Number(lng);
    if (!inSouthIndiaBox(lat, lng)) throw new HttpError(422, SERVICE_AREA_TEXT);
    out.push({ ...s, lat, lng });
  }
  return out;
}

/** A road distance can never be shorter than the straight line, and is very rarely more than ~3x longer. Anything else means a wrong place was picked. */
function checkLegs(stops, legs) {
  legs.forEach((l, i) => {
    const straight = hav(stops[i], stops[i + 1]);
    if (straight < 2) return; // same place or next door
    if (l.km < straight * 0.9 || l.km > straight * 3 + 25) {
      console.error('route sanity failed', { from: shortName(stops[i]), to: shortName(stops[i + 1]), road_km: l.km, straight_km: +straight.toFixed(1) });
      throw new HttpError(422, `The road distance from "${shortName(stops[i])}" to "${shortName(stops[i + 1])}" looks wrong. Please check both locations and select them again.`);
    }
  });
}

// Free road-routing servers (same OpenStreetMap data and the same answers). The first that works is used, so one busy
// server no longer stops a customer from getting a price.
const OSRM_SERVERS = ['https://router.project-osrm.org/route/v1/driving', 'https://routing.openstreetmap.de/routed-car/route/v1/driving'];

async function osrmOnce(path) {
  let lastError;
  for (const base of OSRM_SERVERS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await timed(`${base}/${path}?overview=full&geometries=polyline&steps=false`);
        const j = await r.json().catch(() => ({}));
        if (j.code === 'NoRoute') return { r, j }; // a real answer: no road between the points
        if (r.ok && j.code === 'Ok' && j.routes?.[0]) return { r, j };
        lastError = new Error(`osrm ${r.status} ${j.code}`);
      } catch (e) { lastError = e; }
      await new Promise((ok) => setTimeout(ok, 400)); // short pause, then try again / next server
    }
  }
  throw lastError ?? new Error('osrm unavailable');
}

async function osmRoute(stops) {
  const path = stops.map((p) => `${p.lng},${p.lat}`).join(';');
  const { r, j } = await osrmOnce(path);
  if (j.code === 'NoRoute') throw new HttpError(422, 'There is no driving route between the selected locations. Please check them.');
  if (!r.ok || j.code !== 'Ok' || !j.routes?.[0]) throw new Error(`osrm ${r.status} ${j.code}`);
  // a point that is far from every road was probably picked wrongly
  (j.waypoints ?? []).forEach((w, i) => {
    if (w.distance > 5000) throw new HttpError(422, `"${shortName(stops[i])}" is far from any road. Please select a nearby town or road.`);
  });
  const rt = j.routes[0];
  const legs = rt.legs.map((l) => ({ km: +(l.distance / 1000).toFixed(1), minutes: Math.round(l.duration / 60) }));
  return { ...summarize(legs, false), polyline: rt.geometry, provider: 'osm' };
}

async function googleRoute(stops) {
  const res = await timed('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.googleKey, 'X-Goog-FieldMask': 'routes.legs.distanceMeters,routes.legs.duration,routes.polyline.encodedPolyline' },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: stops[0].lat, longitude: stops[0].lng } } },
      destination: { location: { latLng: { latitude: stops.at(-1).lat, longitude: stops.at(-1).lng } } },
      intermediates: stops.slice(1, -1).map((s) => ({ location: { latLng: { latitude: s.lat, longitude: s.lng } } })),
      travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE', units: 'METRIC',
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.routes?.[0]?.legs?.length) throw new Error(`google routes ${res.status} ${j.error?.status ?? ''}`);
  const legs = j.routes[0].legs.map((l) => ({ km: +((l.distanceMeters ?? 0) / 1000).toFixed(1), minutes: Math.round(parseInt(l.duration, 10) / 60) }));
  return { ...summarize(legs, false), polyline: j.routes[0].polyline?.encodedPolyline, provider: 'google' };
}

/**
 * stops: [{name, lat, lng, placeId?}] in visit order. Every leg is a separate real driving distance.
 * Returns {legs:[{from,to,km,minutes}], totalKm, totalMinutes, polyline, provider}.
 * Fails with a clear message instead of ever returning a guessed or straight-line distance.
 */
// A road distance does not change from one request to the next, so a worked-out route is remembered for a day.
// That keeps the free routing servers from being asked the same question again and again.
const routeCache = new Map();
const ROUTE_TTL = 24 * 3600 * 1000;
const routeKey = (stops) => stops.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|');

export async function computeRoute(rawStops) {
  if (rawStops.length < 2) throw new HttpError(400, 'At least two stops are required');
  const stops = await withCoordinates(rawStops);
  if (!inBangaloreArea(stops[0].lat, stops[0].lng)) throw new HttpError(422, START_AREA_TEXT); // the first stop is where the journey starts
  const key = routeKey(stops);
  const hit = routeCache.get(key);
  if (hit && hit.at > Date.now() - ROUTE_TTL) {
    return { ...hit.route, legs: hit.route.legs.map((l, i) => ({ ...l, from: shortName(stops[i]), to: shortName(stops[i + 1]) })) };
  }
  const route = await computeRouteUncached(stops);
  if (routeCache.size > 500) routeCache.delete(routeCache.keys().next().value);
  routeCache.set(key, { at: Date.now(), route });
  return route;
}

async function computeRouteUncached(stops) {
  let route, googleError;
  if (env.googleKey) {
    try { route = await googleRoute(stops); } catch (e) { googleError = e.message; }
  }
  if (!route) {
    try { route = await osmRoute(stops); }
    catch (e) {
      if (e instanceof HttpError) throw e;
      console.error('route calculation failed', { google: googleError, osm: e.message });
      throw new HttpError(503, 'We could not calculate the road distance right now. Please try again in a minute.');
    }
  }
  if (route.legs.length !== stops.length - 1) throw new HttpError(502, 'The route service returned an incomplete route. Please try again.');
  checkLegs(stops, route.legs);
  route.legs = route.legs.map((l, i) => ({ from: shortName(stops[i]), to: shortName(stops[i + 1]), ...l }));
  return route;
}

const summarize = (legs, approximate) => ({
  legs, approximate,
  totalKm: +legs.reduce((s, l) => s + l.km, 0).toFixed(1),
  totalMinutes: legs.reduce((s, l) => s + l.minutes, 0),
});

// a square that just contains the Bangalore start area (Google autocomplete can only restrict to a rectangle)
const bangaloreBox = () => {
  const dLat = START_RADIUS_KM / 111, dLng = START_RADIUS_KM / (111 * Math.cos((BANGALORE.lat * Math.PI) / 180));
  return { low: { latitude: BANGALORE.lat - dLat, longitude: BANGALORE.lng - dLng }, high: { latitude: BANGALORE.lat + dLat, longitude: BANGALORE.lng + dLng } };
};

export async function autocomplete(input, sessionToken, { nearBangalore = false } = {}) {
  if (!env.googleKey) {
    const local = (await localSearch(input)).filter((x) => !nearBangalore || inBangaloreArea(x.lat, x.lng));
    let osm = [];
    const [a, b] = await Promise.allSettled([osmSearch(input), /bangal|bengal/i.test(input) ? [] : osmSearch(`${input} Bangalore`)]);
    // places near Bangalore first, then the rest of India
    osm = [...(a.value ?? []), ...(b.value ?? [])].sort((x, y) => hav(x, { lat: 12.9716, lng: 77.5946 }) - hav(y, { lat: 12.9716, lng: 77.5946 }));
    const seen = new Set(local.map((x) => x.text.toLowerCase()));
    return [...local, ...osm.filter((x) => !seen.has(x.text.toLowerCase()) && (!nearBangalore || inBangaloreArea(x.lat, x.lng)))].slice(0, 8);
  }
  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.googleKey },
    body: JSON.stringify({ input, sessionToken, includedRegionCodes: ['in'], locationRestriction: { rectangle: nearBangalore ? bangaloreBox() : { low: { latitude: 8.0, longitude: 74.0 }, high: { latitude: 19.95, longitude: 80.4 } } } }),
  });
  const j = await res.json();
  if (!res.ok) throw new HttpError(502, 'Place search failed');
  return (j.suggestions ?? []).filter((s) => s.placePrediction && textInSouthIndia(s.placePrediction.text.text)).map((s) => ({
    placeId: s.placePrediction.placeId, text: s.placePrediction.text.text,
  }));
}

/** Coordinates + address for a Google place id (so we can save lat/lng with the booking). */
export async function placeDetails(placeId) {
  if (!env.googleKey) throw new HttpError(503, 'Place service is not configured');
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: { 'X-Goog-Api-Key': env.googleKey, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,location' },
  });
  const j = await res.json();
  if (!res.ok || !j.location) throw new HttpError(422, 'Could not read that place');
  if (!inSouthIndiaBox(j.location.latitude, j.location.longitude) || !textInSouthIndia(j.formattedAddress)) throw new HttpError(422, SERVICE_AREA_TEXT);
  return { placeId: j.id ?? placeId, name: j.formattedAddress || j.displayName?.text, lat: j.location.latitude, lng: j.location.longitude };
}

export const mapsStatus = () => ({ provider: env.googleKey ? 'google' : 'osm', googleConfigured: !!env.googleKey, approximateAllowed: false });

/** Address for GPS coordinates ("use my current location"), free OpenStreetMap data. */
export async function reverseGeocode(lat, lng) {
  const label = (p) => [...new Set([p.name, p.street, p.district || p.locality, p.city, p.state].filter(Boolean))].join(', ');
  try {
    const r = await timed(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=en`);
    const f = (await r.json()).features?.[0];
    if (f) return { name: label(f.properties), lat, lng, allowed: inSouthIndiaBox(lat, lng) && textInSouthIndia(f.properties.state) };
  } catch { /* fall through: still usable with just coordinates */ }
  return { name: 'My current location', lat, lng, allowed: inSouthIndiaBox(lat, lng) };
}
