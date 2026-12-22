# Maps setup (Urbania Bangalore)

## Default: FREE (no Google account, no card)
With no keys set, the site uses OpenStreetMap:
- Address search: Photon (plus our own destinations and common Bangalore places)
- Road distance and time: OSRM (real driving routes)
- Map: Leaflet + OpenStreetMap tiles

Nothing to configure. Distances are real driving distances for every leg of the trip. If the route
service is unavailable, or a location cannot be found on the map, the customer sees a clear message and
no estimate is shown. A straight-line distance is never used.

## Optional: Google Maps (more accurate address search, needs a Google billing account)
Put the key in `urbaniabangalore-node/.env` as `GOOGLE_MAPS_SERVER_KEY=...` and restart. Enable
"Places API (New)" and "Routes API" for that key, restricted to your server IP. The server then uses
Google automatically. The browser map stays on OpenStreetMap, so no browser key is needed.
The key is never sent to the browser.
