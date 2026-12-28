// The WhatsApp text an admin sends to the driver before a trip: what, when, who, where, and Google Maps links.
// Map links need no API key: they open Google Maps on the driver's phone.
const MAPS = 'https://www.google.com/maps';
const pin = (s) => (s.latitude != null && s.longitude != null ? `${Number(s.latitude)},${Number(s.longitude)}` : encodeURIComponent(s.location_name));
const point = (s) => `${MAPS}/search/?api=1&query=${pin(s)}`;
const dateText = (d) => (d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '');
const timeText = (t) => (t ? String(t).slice(0, 5) : '');

export function routeLink(stops) {
  if (stops.length < 2) return null;
  const mid = stops.slice(1, -1).slice(0, 9); // Google Maps accepts up to 9 stops in between
  return `${MAPS}/dir/?api=1&origin=${pin(stops[0])}&destination=${pin(stops.at(-1))}${mid.length ? `&waypoints=${mid.map(pin).join('%7C')}` : ''}&travelmode=driving`;
}

export function buildDriverMessage({ booking: b, stops, vehicles, driverName }) {
  let d = b.service_details || {};
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = {}; } }
  const L = [];
  L.push(`Hello ${driverName || 'Driver'}, trip details from Urbania Bangalore:`, '');
  L.push(`Booking: ${b.reference}`);
  L.push(`Date & time: ${dateText(b.start_date)}${b.start_time ? `, ${timeText(b.start_time)}` : ''}`);
  if (b.return_date) L.push(`Return: ${dateText(b.return_date)}${b.return_time ? `, ${timeText(b.return_time)}` : ''}`);
  if (vehicles.length) L.push(`Vehicle: ${vehicles.map((v) => v.name).join(', ')}`);
  L.push(`Passengers: ${b.passengers}${b.luggage ? ` · Luggage: ${b.luggage}` : ''}`, '');
  L.push(`Customer: ${b.customer_name}`, `Phone: ${b.customer_mobile}`, '');
  if (d.flight_number) L.push(`Flight: ${d.flight_number}${d.airline ? ` (${d.airline})` : ''}${d.flight_datetime || d.flight_time ? ` · ${d.flight_datetime || d.flight_time}` : ''}`, '');
  stops.forEach((s, i) => {
    const label = i === 0 ? 'Pickup' : i === stops.length - 1 && stops.length > 1 ? 'Drop' : `Stop ${i}`;
    L.push(`${label}: ${s.location_name}`, `Map: ${point(s)}`, '');
  });
  const route = routeLink(stops);
  if (route) L.push(`Full route in Google Maps: ${route}`, '');
  if (b.special_requirements) L.push(`Customer's note: ${b.special_requirements}`, '');
  L.push('Please reach 15 minutes early, call the customer when you arrive, and reply OK to confirm.');
  return L.join('\n');
}
