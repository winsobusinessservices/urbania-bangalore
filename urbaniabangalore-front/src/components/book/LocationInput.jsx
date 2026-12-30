import { useEffect, useRef, useState } from "react";
import { Check, LocateFixed, MapPin } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api } from "../../lib/api";

// A stop is { name, lat, lng, placeId? }. It is only "valid" once it has real coordinates (picked from the suggestions,
// a dropped pin or the current location), so the server never has to guess a place from its name.
export const isStop = (s) => !!(s && s.name && s.lat != null && s.lng != null);

// Free fallback when a place is missing from the search: tap the map to drop a pin.
function PinPicker({ label, onUse, onCancel }) {
  const box = useRef(null);
  const [pin, setPin] = useState(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    const map = L.map(box.current, { scrollWheelZoom: true }).setView([12.9716, 77.5946], 11);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "Â© OpenStreetMap" }).addTo(map);
    let marker;
    map.on("click", (e) => {
      if (marker) marker.setLatLng(e.latlng);
      else marker = L.marker(e.latlng).addTo(map);
      setPin({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) });
    });
    return () => map.remove();
  }, []);
  return (
    <div className="mt-[8px] border border-[#d8d5cc] bg-white p-[10px]" style={{ position: "relative", zIndex: 0 }}>
      <p className="text-[12px] text-[#67716c] m-0 mb-[8px]">Zoom in and tap the exact spot{label ? ` for "${label}"` : ""}.</p>
      <div ref={box} style={{ height: 240 }} className="w-full" />
        {problem && <p className="text-[12px] text-[#b94c45] m-0 mt-[8px]">{problem}</p>}
      <div className="flex gap-[8px] mt-[8px]">
        <button type="button" disabled={!pin || checking} onClick={async () => {
          setChecking(true);
          setProblem("");
          try {
            const d = (await api.post("/api/places/reverse", pin)).data.data;
            if (d.allowed === false) setProblem("That spot is outside South India. We serve Karnataka, Kerala, Tamil Nadu, Andhra Pradesh, Goa, Telangana and Puducherry.");
            else onUse(pin);
          } catch {
            onUse(pin);
          } finally {
            setChecking(false);
          }
        }} className="bg-[#10231e] text-white border-0 px-[14px] py-[9px] text-[12px] cursor-pointer disabled:opacity-40">{checking ? "Checking…" : "Use this spot"}</button>
        <button type="button" onClick={onCancel} className="bg-transparent border border-[#d8d5cc] px-[14px] py-[9px] text-[12px] cursor-pointer">Cancel</button>
      </div>
    </div>
  );
}

// Every journey starts in the Bangalore area (same rule as the server: 60 km around the city centre).
const BLR_CENTRE = { lat: 12.9716, lng: 77.5946 };
const START_RADIUS_KM = 60;
const START_AREA_TEXT = "Our journeys start in the Bangalore area. Please choose a starting point in or near Bangalore.";
const kmFromBangalore = (lat, lng) => {
  const rad = (x) => (x * Math.PI) / 180;
  const h = Math.sin(rad(lat - BLR_CENTRE.lat) / 2) ** 2 + Math.cos(rad(BLR_CENTRE.lat)) * Math.cos(rad(lat)) * Math.sin(rad(lng - BLR_CENTRE.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

/** startPoint: this box is where the journey STARTS, so only places in the Bangalore area are accepted. */
export function LocationInput({ value, onChange: setValue, placeholder = "Search a city or place in South India", disabled = false, id, startPoint = false }) {
  const [text, setText] = useState(value?.name || "");
  // every chosen place passes through here: a starting point outside the Bangalore area is refused with a clear message
  const onChange = (s) => {
    if (startPoint && s && s.lat != null && s.lng != null && kmFromBangalore(s.lat, s.lng) > START_RADIUS_KM) {
      setText("");
      setOpen(false);
      setGeoErr(START_AREA_TEXT);
      setValue(null);
      return;
    }
    setValue(s);
  };
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const [room, setRoom] = useState({ up: false, max: 260 }); // where the suggestion list fits on this screen
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [pinning, setPinning] = useState(false);
  const session = useRef(Math.random().toString(36).slice(2));
  const timer = useRef(null);
  const seq = useRef(0);

  // keep the box in sync when the parent sets the value (e.g. the airport preset or "reset")
  useEffect(() => {
    setText(value?.name || "");
  }, [value?.name]);

  // Decide, from the space left on the phone screen (keyboard included), whether the list opens below or above the box.
  const measure = () => {
    const el = wrap.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.visualViewport?.height || window.innerHeight;
    const below = vh - r.bottom - 12;
    const above = r.top - 12;
    if (below >= 200 || below >= above) setRoom({ up: false, max: Math.max(120, Math.min(260, below)) });
    else setRoom({ up: true, max: Math.max(120, Math.min(260, above)) });
  };

  const search = (q) => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setItems([]);
      setSearched(false);
      return;
    }
    timer.current = setTimeout(async () => {
      const mine = ++seq.current;
      setBusy(true);
      try {
        const res = await api.post("/api/places/autocomplete", { input: q.trim(), sessionToken: session.current, near_bangalore: startPoint || undefined });
        if (mine !== seq.current) return; // a newer search is in flight
        setItems(res.data.data || []);
      } catch {
        if (mine === seq.current) setItems([]);
      } finally {
        if (mine === seq.current) {
          setBusy(false);
          setSearched(true);
        }
      }
    }, 280);
  };

  const [locating, setLocating] = useState(false);
  const [geoErr, setGeoErr] = useState("");

  const locateMe = () => {
    setGeoErr("");
    if (!navigator.geolocation) return setGeoErr("Your browser cannot share your location. Please search instead.");
    setLocating(true);
    setOpen(false);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          const d = (await api.post("/api/places/reverse", { lat, lng })).data.data;
          if (d.allowed === false) {
            setGeoErr("Your location is outside South India. We serve Karnataka, Kerala, Tamil Nadu, Andhra Pradesh, Goa, Telangana and Puducherry.");
            return;
          }
          setText(d.name);
          onChange({ name: d.name, lat, lng });
        } catch {
          setText("My current location");
          onChange({ name: "My current location", lat, lng });
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setGeoErr("We could not get your location. Allow location access in the browser, or search instead.");
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const pick = async (it) => {
    setGeoErr(""); // a new choice starts clean: an old “could not read that place” must not stay on screen
    setPinning(false);
    setText(it.text);
    setOpen(false);
    // Google suggestions only carry a place id: fetch the coordinates too so we can save and map them
    if (it.placeId && it.lat == null) {
      setBusy(true);
      try {
        const d = (await api.post("/api/places/details", { placeId: it.placeId })).data.data;
        onChange({ name: d.name || it.text, lat: d.lat, lng: d.lng, placeId: d.placeId || it.placeId });
        return;
      } catch {
        setGeoErr("We could not read that place. Please choose another suggestion, or drop a pin on the map.");
        return;
      } finally {
        setBusy(false);
      }
    }
    onChange({ name: it.text, lat: it.lat, lng: it.lng, placeId: it.placeId });
  };

  return (
    <div className="relative" ref={wrap}>
      <div className="relative">
        <MapPin size={15} className="absolute left-0 top-1/2 -translate-y-1/2 text-[#b48648]" />
        <input
          id={id}
          disabled={disabled}
          value={text}
          autoComplete="off"
          placeholder={placeholder}
          className="w-full py-[11px] pl-[24px] pr-[26px] border-0 border-b border-[#d8d5cc] bg-transparent outline-none text-[13px] text-[#10231e] placeholder:text-[#9aa39e] focus:border-[#c9a469] disabled:opacity-60"
          onChange={(e) => {
            setText(e.target.value);
            setGeoErr("");
            measure();
            setOpen(true);
            if (value) onChange(null); // typing again invalidates the earlier pick
            search(e.target.value);
          }}
          onFocus={() => { measure(); setOpen(true); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter" && open && items[0]) {
              e.preventDefault();
              pick(items[0]);
            }
          }}
        />
        {isStop(value) && <Check size={15} className="absolute right-0 top-1/2 -translate-y-1/2 text-[#2e7d57]" />}
      </div>
      {open && !isStop(value) && (text.trim().length < 2 || items.length > 0 || searched) && (
        <ul style={{ maxHeight: room.max }} className={`absolute z-30 left-0 right-0 ${room.up ? "bottom-full mb-[2px]" : "top-full mt-[2px]"} bg-white text-[#10231e] border border-[#d8d5cc] shadow-lg m-0 p-0 list-none overflow-y-auto overflow-x-hidden break-words`}>
          <li>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); locateMe(); }} className="w-full text-left bg-transparent border-0 px-[12px] py-[10px] text-[12px] font-semibold text-[#10231e] cursor-pointer hover:bg-[#f4f1ea] flex items-center gap-[8px] border-b border-[#eee]">
              <LocateFixed size={13} className="text-[#b48648] shrink-0" /> Use my current location
            </button>
          </li>
          {items.map((it, i) => (
            <li key={`${it.placeId || it.text}-${i}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(it);
                }}
                className="w-full text-left bg-transparent border-0 px-[12px] py-[10px] text-[12px] text-[#10231e] cursor-pointer hover:bg-[#f4f1ea] flex items-center gap-[8px]"
              >
                <MapPin size={13} className="text-[#b48648] shrink-0" />
                {it.text}
              </button>
            </li>
          ))}
          {text.trim().length >= 2 && !items.length && !busy && (
            <li className="px-[12px] py-[10px] text-[12px] text-[#67716c] bg-white">No matches in South India. Try the area name, or drop a pin below.</li>
          )}
          {text.trim().length >= 2 && (
          <li>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); setOpen(false); setGeoErr(""); setPinning(true); }} className="w-full text-left bg-[#f4f1ea] border-0 px-[12px] py-[10px] text-[12px] font-semibold text-[#10231e] cursor-pointer flex items-center gap-[8px]">
              <MapPin size={13} className="text-[#b48648] shrink-0" /> Can't find it? Drop a pin on the map
            </button>
          </li>
          )}
        </ul>
      )}
      {locating && <p className="text-[12px] text-[#67716c] mt-[6px] mb-0">Finding your location…</p>}
      {geoErr && <p className="text-[12px] text-[#b94c45] mt-[6px] mb-0">{geoErr}</p>}
      {pinning && (
        <PinPicker
          label={text.trim()}
          onCancel={() => setPinning(false)}
          onUse={(p) => {
            setPinning(false);
            const name = text.trim() || "Pinned location";
            setText(name);
            onChange({ name, lat: p.lat, lng: p.lng });
          }}
        />
      )}
    </div>
  );
}
