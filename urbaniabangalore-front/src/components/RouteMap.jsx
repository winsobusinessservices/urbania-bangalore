import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Decodes the route line (same encoded format for OSRM and Google, precision 5).
function decode(str) {
  const out = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, b;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 31) << shift;
        shift += 5;
      } while (b >= 32);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += d; else lng += d;
    }
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

/**
 * Free map (OpenStreetMap) showing the real driving route.
 *  stops    : [{ name, lat, lng }]   markers A, B, C…
 *  polyline : encoded route line saved with the booking
 */
export function RouteMap({ stops = [], polyline, height = 220, hint = false }) {
  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  const points = stops.filter((s) => s && s.lat != null && s.lng != null);

  useEffect(() => {
    if (!box.current || points.length < 2) return undefined;
    let map;
    try {
      map = L.map(box.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
      const bounds = [];
      points.forEach((p, i) => {
        const pos = [Number(p.lat), Number(p.lng)];
        bounds.push(pos);
        L.marker(pos, {
          title: p.name,
          icon: L.divIcon({
            className: "",
            iconSize: [26, 26],
            iconAnchor: [13, 13],
            html: `<div style="width:26px;height:26px;border-radius:50%;background:#10231e;color:#fff;font:600 12px sans-serif;display:flex;align-items:center;justify-content:center;border:2px solid #c69a59">${String.fromCharCode(65 + (i % 26))}</div>`,
          }),
        }).addTo(map);
      });
      if (polyline) {
        const line = decode(polyline);
        L.polyline(line, { color: "#10231e", weight: 4, opacity: 0.85 }).addTo(map);
        bounds.push(...line);
      }
      map.fitBounds(bounds, { padding: [30, 30] });
    } catch {
      setFailed(true);
    }
    return () => map?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(points.map((p) => [p.lat, p.lng])), polyline]);

  if (points.length < 2) return null;
  if (failed)
    return hint ? (
      <div className="flex gap-[8px] items-start text-[12px] text-[#67716c] bg-[#f4f1ea] p-[12px]">
        <MapPin size={15} className="shrink-0 mt-[1px]" /> The map could not be loaded. The route list below is still correct.
      </div>
    ) : null;
  return <div ref={box} style={{ height, zIndex: 0 }} className="w-full bg-[#e8e6de] relative" aria-label="Route map" />;
}
