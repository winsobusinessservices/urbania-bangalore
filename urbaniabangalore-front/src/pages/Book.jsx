import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Armchair,
  BatteryCharging,
  Building2,
  Check,
  ChevronDown,
  CircleCheck,
  Heart,
  Info,
  Loader2,
  Phone,
  MessageCircle,
  Moon,
  Plane,
  Plus,
  Route as RouteIcon,
  Snowflake,
  Trash2,
  Users,
} from "lucide-react";
import { Title } from "../components/ui/Title";
import { Wrap } from "../components/ui/Wrap";
import { LocationInput, isStop } from "../components/book/LocationInput";
import { RouteMap } from "../components/RouteMap";
import { useSiteData } from "../context/SiteDataContext";
import { phoneNumber } from "../data";
import { api, apiError } from "../lib/api";

/* ------------------------------------------------------------------ helpers */
const todayStr = () => new Date().toLocaleDateString("en-CA");
const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00`);
  x.setDate(x.getDate() + n);
  return x.toLocaleDateString("en-CA");
};
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const duration = (m) => (m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);
const prettyDate = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
const OTHER = "__other";
const uid = () => Math.random().toString(36).slice(2, 9);

const KIA = { name: "Kempegowda International Airport (KIA), Bangalore", lat: 13.1986, lng: 77.7066 };

const SERVICE_DEFS = [
  ["airport", Plane, "Airport Transfers", "Seamless KIA pickups & drops."],
  ["corporate", Building2, "Corporate Travel", "GST invoicing and verified drivers."],
  ["wedding", Heart, "Wedding Transport", "Elegant, decorated transport."],
  ["outstation", RouteIcon, "Outstation Tours", "Coorg, Ooty, Mysore & beyond."],
];

const input =
  "w-full py-[11px] border-0 border-b border-[#d8d5cc] bg-transparent outline-none text-[13px] text-[#10231e] placeholder:text-[#9aa39e] focus:border-[#c9a469]";
const label = "block text-[11px] text-[#67716c]";

function Card({ n, title, children }) {
  const [open, setOpen] = useState(true);
  // the step stays on the page (hidden, not removed), so nothing the traveller typed is lost when it is closed
  return (
    <section className="bg-white p-[28px] mb-[18px] max-sm:p-[18px]">
      <h2 className="m-0 !text-[22px] !tracking-normal !leading-[1.2]">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="w-full flex items-center gap-[12px] bg-transparent border-0 p-0 cursor-pointer text-left text-inherit font-[inherit] !text-[22px] !leading-[1.2]"
        >
          <span className="w-[28px] h-[28px] rounded-full bg-[#10231e] text-white text-[12px] grid place-items-center font-['DM_Sans',sans-serif] shrink-0">
            {n}
          </span>
          <span className="flex-1">{title}</span>
          <ChevronDown size={20} className={"shrink-0 text-[#67716c] transition-transform " + (open ? "rotate-180" : "")} />
        </button>
      </h2>
      <div hidden={!open} className="mt-[20px]">{children}</div>
    </section>
  );
}

function Field({ text, children, className = "" }) {
  return (
    <label className={`${label} ${className}`}>
      {text}
      {children}
    </label>
  );
}

function Toggle({ checked, onChange, children }) {
  return (
    <label className="flex items-center gap-[8px] text-[12px] text-[#10231e] cursor-pointer select-none">
      <input type="checkbox" className="accent-[#10231e] w-[15px] h-[15px]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

/* ------------------------------------------------------------------- page */
const fmtDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

const BLR = { name: "Bangalore", lat: 12.9716, lng: 77.5946 };

// A trip started on the Home page fare calculator arrives in the address, so it does not have to be typed again.
function readPrefill(p) {
  const lat = Number(p.get("tlat")), lng = Number(p.get("tlng"));
  const to = p.get("to") && p.get("tlat") && Number.isFinite(lat) && Number.isFinite(lng) ? { name: p.get("to"), lat, lng, ...(p.get("tpid") ? { placeId: p.get("tpid") } : {}) } : null;
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "");
  return {
    to, place: p.get("place") || "", back: p.get("back") !== "0", dir: p.get("dir") === "drop" ? "drop" : "pickup",
    start: day(p.get("start")), ret: day(p.get("ret")), time: /^\d{2}:\d{2}$/.test(p.get("time") || "") ? p.get("time") : "",
    pax: Math.min(Math.max(parseInt(p.get("pax"), 10) || 0, 0), 60),
    mobile: /^(\+91[\s-]?)?[6-9]\d{9}$/.test((p.get("mobile") || "").trim()) ? p.get("mobile").trim() : "",
  };
}

export function Book() {
  const { vehicles, services, places } = useSiteData();
  const [params] = useSearchParams();
  const [pre] = useState(() => readPrefill(params));
  // offer only what is listed on the Services page (Admin → Services). If that list has not loaded yet, offer all four.
  const offered = SERVICE_DEFS.filter((d) => !services?.length || services.some((x) => x.code === d[0]));
  const prePlace = useRef(readPrefill(params).to ? null : params.get("place")); // from "Book This Route" on a destination card
  const preVehicle = useRef(Number(params.get("vehicle")) || null); // from "Calculate Fare" on a vehicle page

  const [service, setService] = useState(() => {
    const s = params.get("service");
    return offered.some((d) => d[0] === s) ? s : null;
  });

  // journey
  const [airportDir, setAirportDir] = useState(() => (params.get("service") === "airport" ? pre.dir : "pickup"));
  const [pickup, setPickup] = useState(() => {
    if (params.get("service") === "airport") return pre.dir === "drop" && pre.to ? pre.to : KIA;
    return params.get("service") === "outstation" && pre.to ? BLR : null;
  });
  const [drop, setDrop] = useState(() => {
    const sv = params.get("service");
    if (sv === "airport" && pre.to) return pre.dir === "drop" ? KIA : pre.to;
    return sv === "outstation" && pre.to && !pre.back ? pre.to : null; // one way: the trip ends at the destination
  });
  const [via, setVia] = useState(() => (params.get("service") === "outstation" && pre.to && pre.back ? [{ id: uid(), stop: pre.to, overnight: false, time: "", pick: pre.place || OTHER }] : [])); // [{id, stop, overnight, time}]
  const [sameAsPickup, setSameAsPickup] = useState(() => (params.get("service") === "outstation" && pre.to ? pre.back : true)); // outstation: final drop = start
  const [roundTrip, setRoundTrip] = useState(false);
  const [startDate, setStartDate] = useState(pre.start);
  const [startTime, setStartTime] = useState(pre.time);
  const [returnDate, setReturnDate] = useState(pre.ret);
  const [returnTime, setReturnTime] = useState("");
  const [passengers, setPassengers] = useState(pre.pax || 2);
  const [luggage, setLuggage] = useState("");

  // service specific
  const [flight, setFlight] = useState({ number: "", airline: "", at: "" });
  const [corp, setCorp] = useState({ company: "", contact: "", gst: "", recurring: false, recurNote: "", workingDays: "22", employees: "", months: "12" });
  const [vehiclesNeeded, setVehiclesNeeded] = useState(1);
  const [corpMode, setCorpMode] = useState("transfer"); // transfer | half_day | full_day | multi_day
  const [weddingDays, setWeddingDays] = useState(1);
  const [extraHours, setExtraHours] = useState("");
  const [extraKm, setExtraKm] = useState("");
  const [wedding, setWedding] = useState({ decoration: "none", instructions: "", trips: "", hours: "" });
  const [sights, setSights] = useState([]);
  const [sightInput, setSightInput] = useState("");
  const [localPkgs, setLocalPkgs] = useState(null);
  const [localId, setLocalId] = useState(null);
  const localPickup = "";

  // vehicles + results
  const [selected, setSelected] = useState([]);
  const [compare, setCompare] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState("");
  const [estimate, setEstimate] = useState(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState("");

  // customer + submit
  const [cust, setCust] = useState({ name: "", mobile: pre.mobile, email: "", notes: "", website: "", offer: "" });
  const offerNum = cust.offer.trim() === "" ? null : Number(cust.offer);
  const offerBad = offerNum !== null && !(offerNum >= 1000 && offerNum <= 2000000);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [done, setDone] = useState(null);

  const isLocal = service === "local";
  const corpPackage = service === "corporate" && ["half_day", "full_day"].includes(corpMode); // priced from the local packages
  const pkgMode = isLocal || corpPackage;
  const isRouteService = !!service && !pkgMode;
  const serviceCode = service;
  const minStart = todayStr();

  const svcInfo = (key, defTitle, defDesc) => {
    const api_ = services.find((s) => s.code === key);
    return { title: api_?.title || defTitle, desc: api_?.description || defDesc };
  };

  /* ---------- reset journey when switching service ---------- */
  const chooseService = (key) => {
    if (key === service) return;
    setService(key);
    setPickup(null);
    setDrop(null);
    setVia([]);
    setSameAsPickup(true);
    setRoundTrip(false);
    setSelected([]);
    setCompare(null);
    setEstimate(null);
    setCompareError("");
    setEstimateError("");
    setAirportDir("pickup");
    if (key === "airport") setPickup(KIA);
  };

  const setDir = (dir) => {
    setAirportDir(dir);
    setPickup(dir === "pickup" ? KIA : null);
    setDrop(dir === "drop" ? KIA : null);
  };

  /* ---------- lists for package modes ---------- */
  useEffect(() => {
    if (pkgMode && !localPkgs)
      api.get("/api/local-packages").then((r) => setLocalPkgs(r.data.data || [])).catch(() => setLocalPkgs([]));
  }, [pkgMode, localPkgs]);

  /* ---------- build the trip the server will price ---------- */
  const stopsPayload = useMemo(() => {
    if (!isRouteService) return [];
    const mid = via.filter((v) => isStop(v.stop)).map((v) => ({ ...v.stop, kind: v.overnight ? "overnight" : "stop" }));
    let end = drop;
    if (service === "outstation" && sameAsPickup) end = pickup;
    const stops = [pickup, ...mid, end];
    if (roundTrip && service !== "airport" && service !== "outstation") stops.push(pickup);
    return stops.filter(Boolean).map((s) => {
      const o = { name: s.name };
      if (s.placeId) o.placeId = s.placeId;
      if (s.lat != null) {
        o.lat = s.lat;
        o.lng = s.lng;
      }
      if (s.kind) o.kind = s.kind;
      return o;
    });
  }, [isRouteService, via, drop, pickup, service, sameAsPickup, roundTrip]);

  const effectiveReturn = service === "wedding" && Number(weddingDays) > 1 && startDate ? addDays(startDate, Number(weddingDays) - 1) : returnDate || null;

  const missing = useMemo(() => {
    if (!service) return "Choose a service";
    if (pkgMode && !localId) return "Choose a package";
    if (corpPackage && !isStop(pickup)) return "Pick the pickup location from the suggestions";
    if (service === "corporate" && corpMode === "multi_day" && !returnDate) return "Choose the last day of the event";
    if (service === "corporate" && corpMode === "monthly" && !(Number(corp.workingDays) >= 1 && Number(corp.workingDays) <= 31)) return "Enter how many working days there are in a month";
    if (service === "corporate" && corpMode === "monthly" && !(Number(corp.months) >= 1)) return "Enter the contract length in months";
    if (!startDate) return "Choose the travel date";
    if (startDate < minStart) return "Travel date cannot be in the past";
    if (returnDate && returnDate < startDate) return "The return date cannot be before the travel date";
    if (returnDate && returnDate === startDate && startTime && returnTime && returnTime <= startTime) return "The return time must be later than the pickup time";
    if (returnTime && !returnDate) return "Choose the return date as well";
    if (!(Number(passengers) >= 1)) return "Enter the number of passengers";
    if (service === "airport" && (!flight.number || !flight.airline || !flight.at)) return "Enter your flight details";
    if (isRouteService) {
      if (!isStop(pickup)) return "Pick the pickup location from the suggestions";
      if (service !== "outstation" && !isStop(drop)) return service === "wedding" ? "Pick the venue from the suggestions" : "Pick the drop location from the suggestions";
      if (service === "outstation") {
        if (!via.length || !via.every((v) => isStop(v.stop))) return "Add at least one destination (pick each from the suggestions)";
        if (!sameAsPickup && !isStop(drop)) return "Pick the final drop location";
      } else if (via.some((v) => !isStop(v.stop))) return "Pick every extra stop from the suggestions, or remove it";
    }
    return "";
  }, [service, pkgMode, corpPackage, corpMode, corp.workingDays, corp.months, localId, startDate, startTime, returnDate, returnTime, passengers, flight, isRouteService, pickup, drop, via, sameAsPickup, minStart]);
  const ready = !missing;

  const tripBase = useCallback(() => {
    const b = { service_code: serviceCode, passengers: Number(passengers) || 1, start_date: startDate };
    if (startTime) b.start_time = startTime;
    if (effectiveReturn) b.return_date = effectiveReturn;
    if (returnDate && returnTime && service !== "wedding") b.return_time = returnTime;
    const bags = parseInt(String(luggage).match(/\d+/)?.[0] ?? "", 10);
    if (bags > 0) b.luggage_bags = bags;
    if (service === "corporate") b.booking_mode = corpMode;
    if (service === "airport") {
      b.airport_direction = airportDir;
      if (flight.at) b.start_time = flight.at.slice(11, 16); // the airport time (late-night surcharge)
    }
    if (service === "wedding") {
      if (Number(wedding.trips) > 0) b.event_trips = Number(wedding.trips);
      if (Number(wedding.hours) > 0) b.event_hours = Number(wedding.hours);
    }
    if (pkgMode) {
      b.local_package_id = localId;
      b.trip_type = "local";
      if (Number(extraHours) > 0) b.extra_hours = Number(extraHours);
      if (Number(extraKm) > 0) b.extra_km = Number(extraKm);
      if (isStop(pickup)) {
        const st = { name: pickup.name };
        if (pickup.placeId) st.placeId = pickup.placeId;
        if (pickup.lat != null) { st.lat = pickup.lat; st.lng = pickup.lng; }
        b.stops = [st];
      }
    } else {
      b.stops = stopsPayload;
      b.trip_type = via.length > 0 ? "multi_stop" : roundTrip || (service === "outstation" && sameAsPickup) ? "round_trip" : "one_way";
      if (service === "wedding" && wedding.decoration !== "none") b.decoration_level = wedding.decoration;
    }
    return b;
  }, [serviceCode, airportDir, flight.at, wedding.trips, wedding.hours, passengers, startDate, startTime, effectiveReturn, returnDate, returnTime, luggage, pkgMode, corpMode, pickup, extraHours, extraKm, localId, stopsPayload, via.length, roundTrip, service, sameAsPickup, wedding.decoration]);

  const tripKey = ready ? JSON.stringify(tripBase()) : "";

  /* ---------- price every vehicle for this trip ---------- */
  const reqId = useRef(0);
  useEffect(() => {
    if (!tripKey) {
      setCompare(null);
      setCompareError("");
      return undefined;
    }
    const mine = ++reqId.current;
    setComparing(true);
    const t = setTimeout(async () => {
      try {
        const res = await api.post("/api/fares/compare", JSON.parse(tripKey));
        if (mine !== reqId.current) return;
        setCompare(res.data.data);
        setCompareError("");
      } catch (err) {
        if (mine !== reqId.current) return;
        setCompare(null);
        setCompareError(apiError(err));
      } finally {
        if (mine === reqId.current) setComparing(false);
      }
    }, 500);
    return () => clearTimeout(t);
  }, [tripKey]);

  const cmpById = useMemo(() => Object.fromEntries((compare?.vehicles || []).map((v) => [v.vehicle_id, v])), [compare]);

  // drop vehicles that became unavailable / unsuitable after the trip changed
  useEffect(() => {
    if (!compare) return;
    setSelected((cur) => {
      const ok = cur.filter((id) => cmpById[id]?.available && cmpById[id]?.offered !== false);
      const pre = preVehicle.current;
      if (pre) {
        preVehicle.current = null; // preselect only once, the customer can change it
        if (cmpById[pre]?.available && cmpById[pre]?.offered !== false && !ok.includes(pre)) ok.push(pre);
      }
      return ok;
    });
  }, [compare, cmpById]);

  /* ---------- final estimate for the chosen vehicles ---------- */
  const estId = useRef(0);
  const selKey = selected.slice().sort().join(",");
  useEffect(() => {
    if (!tripKey || !selected.length) {
      setEstimate(null);
      setEstimateError("");
      return undefined;
    }
    const mine = ++estId.current;
    setEstimating(true);
    const t = setTimeout(async () => {
      try {
        const res = await api.post("/api/fares/estimate", { ...JSON.parse(tripKey), vehicle_ids: selected });
        if (mine !== estId.current) return;
        setEstimate(res.data.data);
        setEstimateError("");
      } catch (err) {
        if (mine !== estId.current) return;
        setEstimate(null);
        setEstimateError(apiError(err));
      } finally {
        if (mine === estId.current) setEstimating(false);
      }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey, selKey]);

  const publicVehicles = useMemo(() => vehicles.filter((v) => v.status !== "INACTIVE"), [vehicles]);
  const seatsOf = (id) => publicVehicles.find((v) => v.id === id)?.seats || 0;
  const selectedSeats = selected.reduce((s, id) => s + seatsOf(id), 0);

  const toggleVehicle = (id) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  /* ---------- via stops ---------- */
  const addVia = (stop = null) => setVia((v) => [...v, { id: uid(), stop, overnight: false, time: "" }]);
  const updVia = (id, patch) => setVia((v) => v.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const delVia = (id) => setVia((v) => v.filter((x) => x.id !== id));
  // Choose one of our destinations from the list. Saved coordinates are used when the admin has them, otherwise we look the place up.
  const pickDestination = async (id, name) => {
    if (!name) return updVia(id, { pick: "", stop: null });
    if (name === OTHER) return updVia(id, { pick: OTHER, stop: null });
    const p = (places || []).find((x) => x.name === name);
    if (p?.lat != null && p?.lng != null) return updVia(id, { pick: name, stop: { name: p.state ? `${p.name}, ${p.state}` : p.name, lat: Number(p.lat), lng: Number(p.lng) } });
    updVia(id, { pick: name, stop: null });
    try {
      const res = await api.post("/api/places/autocomplete", { input: name });
      const hit = (res.data.data || []).find((i) => i.text.toLowerCase().startsWith(name.toLowerCase())) || res.data.data?.[0];
      if (hit) updVia(id, { stop: { name: hit.text, lat: hit.lat, lng: hit.lng, placeId: hit.placeId } });
    } catch {
      /* the traveller can pick "Other" and search instead */
    }
  };
  // "Book This Route": start with that destination already chosen
  useEffect(() => {
    if (!prePlace.current || service !== "outstation" || !places?.length) return;
    const name = prePlace.current;
    prePlace.current = null;
    const p = places.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!p) return;
    const id = uid();
    setVia([{ id, stop: null, overnight: false, time: "", pick: p.name }]);
    pickDestination(id, p.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, places]);
  const addSight = () => {
    const v = sightInput.trim();
    if (v && !sights.includes(v)) setSights([...sights, v]);
    setSightInput("");
  };

  /* ---------- submit ---------- */
  const detailsPayload = () => {
    if (service === "airport")
      return { direction: airportDir, flight_number: flight.number.trim(), airline: flight.airline.trim(), flight_datetime: flight.at, luggage_details: luggage || undefined };
    if (service === "corporate")
      return { company_name: corp.company.trim(), contact_person: corp.contact.trim(), gst_number: corp.gst.trim() || undefined, vehicles_required: Number(vehiclesNeeded) || 1, recurring: corp.recurring, recurrence_note: corp.recurNote || undefined, booking_mode: corpMode,
        ...(corpMode === "monthly" ? { working_days: Number(corp.workingDays), employee_count: Number(corp.employees) > 0 ? Number(corp.employees) : undefined, contract_months: Number(corp.months) } : {}) };
    if (service === "wedding")
      return {
        event_date: startDate, venue: drop?.name || "",
        pickup_locations: [pickup?.name, ...via.map((v) => v.stop?.name)].filter(Boolean),
        pickup_times: [startTime, ...via.map((v) => v.time)].filter(Boolean),
        decoration: wedding.decoration !== "none", decoration_level: wedding.decoration, instructions: wedding.instructions || undefined,
        trips: Number(wedding.trips) > 0 ? Number(wedding.trips) : undefined, hours_per_day: Number(wedding.hours) > 0 ? Number(wedding.hours) : undefined,
      };
    if (service === "local") return { pickup_location: isStop(pickup) ? pickup.name : localPickup };
    return { sightseeing: sights, overnight_required: via.some((v) => v.overnight), overnight_locations: via.filter((v) => v.overnight && v.stop).map((v) => v.stop.name) };
  };

  const needCount = (service === "corporate" || service === "wedding") && Number(vehiclesNeeded) > 1 ? Number(vehiclesNeeded) : 0;
  const blockers = [];
  if (!ready) blockers.push(missing);
  else if (!selected.length) blockers.push("Select at least one vehicle");
  else if (selectedSeats < Number(passengers)) blockers.push(`Selected vehicles seat ${selectedSeats} — you have ${passengers} passengers`);
  else if (needCount && selected.length !== needCount) blockers.push(`Select ${needCount} vehicles (you chose ${selected.length})`);
  if (service === "corporate" && (!corp.company.trim() || !corp.contact.trim())) blockers.push("Enter the company name and contact person");

  const detailsOk = cust.name.trim().length >= 2 && /^(\+91[\s-]?)?[6-9]\d{9}$/.test(cust.mobile.trim()) && /^\S+@\S+\.\S+$/.test(cust.email.trim());

  const submit = async (e) => {
    e.preventDefault();
    if (blockers.length || !detailsOk) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const body = {
        ...tripBase(), vehicle_ids: selected, customer_name: cust.name.trim(), customer_mobile: cust.mobile.trim(), customer_email: cust.email.trim(),
        luggage: luggage || undefined, customer_offer: offerNum ?? undefined, special_requirements: cust.notes || undefined, service_details: detailsPayload(), website: cust.website,
      };
      const res = await api.post("/api/bookings", body);
      setDone(res.data.data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(apiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // One plain sentence telling the customer exactly what to do next
  const nextStep = !service
    ? "Choose a service above"
    : blockers[0] || (!detailsOk ? "Enter your name, mobile number and email" : "Press “Get my quotation”");

  /* ---------- success ---------- */
  if (done)
    return (
      <>
        <Title eyebrow="QUOTATION REQUESTED" title={<>Thank you, we are <em>preparing your quote.</em></>} />
        <main className="bg-[#f4f1ea] pb-[100px]">
          <Wrap>
            <div className="bg-white p-[36px] max-w-[640px] max-sm:p-[22px]">
              <CircleCheck className="text-[#2e7d57] mb-[12px]" size={34} />
              <p className="text-[13px] text-[#67716c] m-0">Your quotation reference</p>
              <b className="block font-['Playfair_Display',serif] text-[34px] font-medium my-[4px]">{done.reference}</b>
              <p className="text-[13px] leading-[1.7] text-[#10231e]">
                {done.estimate?.customQuote ? "We will send you the price for your trip." : <>Estimated total <b>{inr(done.estimate?.total)}</b>.</>} {done.offer_noted ? <>We have noted the price you suggested ({inr(done.offer_noted)}). </> : null}Our team will check availability and send you the final quotation. Tolls, parking and entry
                tickets are billed at actuals unless included.
              </p>
              <div className="flex gap-[12px] flex-wrap mt-[22px]">
                {done.whatsapp_link && (
                  <a href={done.whatsapp_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-[8px] no-underline bg-[#209e5e] text-white px-[18px] py-[14px] text-[12px] font-semibold">
                    <MessageCircle size={16} /> Confirm on WhatsApp
                  </a>
                )}
                <a href={"tel:" + phoneNumber} className="inline-flex items-center gap-[8px] no-underline bg-[#10231e] text-white px-[18px] py-[14px] text-[12px] font-semibold">
                  <Phone size={16} /> Call us
                </a>
                <Link to="/" className="inline-flex items-center gap-[8px] no-underline border border-[#10231e] text-[#10231e] px-[18px] py-[14px] text-[12px] font-semibold">
                  Back to home
                </Link>
              </div>
              <p className="text-[11px] text-[#67716c] mt-[20px] mb-0">Keep this reference number handy. If you do not receive your quotation, call us and quote this number. Nothing is booked until you confirm our quotation.</p>
            </div>
          </Wrap>
        </main>
      </>
    );

  /* ---------------------------------------------------------------- render */
  const routeNames = stopsPayload.map((s) => s.name.split(",")[0]);

  return (
    <>
      <Title
        eyebrow="PLAN YOUR TRIP"
        title={<>Estimate your <em>fare.</em></>}
        copy="Tell us about your trip and see an instant estimate for every suitable vehicle. Send it to us and we will reply with your final quotation. Nothing is booked until you confirm."
      />
      <main className="bg-[#f4f1ea] pb-[100px]">
        <Wrap>
          {(() => {
            const steps = [
              ["Service", !!service],
              ["Trip details", ready],
              ["Vehicle & price", selected.length > 0 && !!estimate],
              ["Get quotation", false],
            ];
            const current = steps.findIndex((x) => !x[1]);
            return (
              <ol className="list-none p-0 m-0 mb-[18px] flex items-center max-sm:text-[11px]">
                {steps.map(([t, done], i) => {
                  const active = i === current;
                  return (
                    <li key={t} className={`flex items-center ${i < steps.length - 1 ? "flex-1" : ""}`}>
                      <span className="flex items-center gap-[7px] whitespace-nowrap">
                        <span className={`w-[22px] h-[22px] rounded-full text-[11px] font-semibold grid place-items-center shrink-0 ${done ? "bg-[#2e7d57] text-white" : active ? "bg-[#10231e] text-white" : "bg-[#e4e1d8] text-[#67716c]"}`}>
                          {done ? <Check size={13} /> : i + 1}
                        </span>
                        <span className={`text-[12px] max-sm:hidden ${active ? "text-[#10231e] font-semibold" : done ? "text-[#10231e]" : "text-[#67716c]"}`}>{t}</span>
                      </span>
                      {i < steps.length - 1 && <span className={`flex-1 h-px mx-[10px] ${done ? "bg-[#2e7d57]" : "bg-[#d8d5cc]"}`} />}
                    </li>
                  );
                })}
              </ol>
            );
          })()}
          <div className="grid grid-cols-[1fr_380px] gap-[24px] items-start max-lg:grid-cols-1">
            <div>
              {/* 1 service */}
              <Card n="1" title="What do you need?">
                <div className="grid grid-cols-5 gap-[10px] max-lg:grid-cols-3 max-sm:grid-cols-2">
                  {offered.map(([key, Icon, t, d]) => {
                    const info = svcInfo(key, t, d);
                    const on = service === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => chooseService(key)}
                        className={`text-left p-[14px] border cursor-pointer transition-colors ${on ? "bg-[#10231e] border-[#10231e] text-white" : "bg-[#f8f7f3] border-[#e4e1d8] text-[#10231e] hover:border-[#c9a469]"}`}
                      >
                        <Icon size={20} className={on ? "text-[#d5ad6e]" : "text-[#b48648]"} />
                        <b className="block text-[12px] mt-[10px] leading-[1.3]">{info.title}</b>
                      </button>
                    );
                  })}
                </div>
                {service && (
                  <p className="text-[12px] text-[#67716c] leading-[1.6] mt-[14px] mb-0">
                    {svcInfo(service, ...(SERVICE_DEFS.find((s) => s[0] === service).slice(2))).desc}
                  </p>
                )}
              </Card>

              {/* 2 journey */}
              {service && (
                <Card n="2" title="Tell us about your trip">
                  <p className="text-[12px] text-[#67716c] bg-[#f4f1ea] px-[12px] py-[8px] mt-0 mb-[16px]">We run trips across <b>South India</b>: Karnataka, Kerala, Tamil Nadu, Andhra Pradesh, Goa, Telangana and Puducherry.</p>
                  {/* AIRPORT */}
                  {service === "airport" && (
                    <>
                      <div className="flex gap-[8px] mb-[18px]">
                        {[["pickup", "Airport pickup"], ["drop", "Airport drop"]].map(([k, t]) => (
                          <button key={k} type="button" onClick={() => setDir(k)} className={`px-[14px] py-[9px] text-[12px] border cursor-pointer ${airportDir === k ? "bg-[#10231e] border-[#10231e] text-white" : "bg-white border-[#d8d5cc] text-[#67716c]"}`}>
                            {t}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-[22px] max-sm:grid-cols-1">
                        <Field text={airportDir === "pickup" ? "Pickup (airport)" : "Pickup location"}>
                          {airportDir === "pickup" ? <input className={input} value={KIA.name} disabled /> : <LocationInput startPoint value={pickup} onChange={setPickup} placeholder="Where should we pick you up? (in or near Bangalore)" />}
                        </Field>
                        <Field text={airportDir === "drop" ? "Drop (airport)" : "Drop location"}>
                          {airportDir === "drop" ? <input className={input} value={KIA.name} disabled /> : <LocationInput value={drop} onChange={setDrop} placeholder="Where should we drop you?" />}
                        </Field>
                          <div className="col-span-full"><Toggle checked={roundTrip} onChange={setRoundTrip}>I also need the return journey (a separate transfer, charged again)</Toggle>
                            {roundTrip && <p className="text-[11px] text-[#67716c] mt-[6px] mb-0">Please write the return pickup date and time in the notes at the end. We will confirm it in your quotation.</p>}</div>
                        <Field text="Flight number"><input className={input} value={flight.number} onChange={(e) => setFlight({ ...flight, number: e.target.value.toUpperCase() })} placeholder="6E 123" maxLength={10} /></Field>
                        <Field text="Airline"><input className={input} value={flight.airline} onChange={(e) => setFlight({ ...flight, airline: e.target.value })} placeholder="IndiGo" /></Field>
                        <Field text="Flight date & time" className="col-span-2 max-sm:col-span-1">
                          <input
                            type="datetime-local" className={input} min={`${minStart}T00:00`} value={flight.at}
                            onChange={(e) => {
                              setFlight({ ...flight, at: e.target.value });
                              setStartDate(e.target.value.slice(0, 10));
                              setStartTime(e.target.value.slice(11, 16));
                            }}
                          />
                        </Field>
                      </div>
                      <p className="flex gap-[8px] text-[11px] text-[#67716c] leading-[1.6] mt-[16px] mb-0"><Info size={14} className="shrink-0 mt-[1px]" /> We track your flight and adjust the pickup for delays. Standard waiting time applies after landing.</p>
                    </>
                  )}

                  {/* CORPORATE */}
                  {service === "corporate" && (
                    <div className="grid grid-cols-2 gap-[22px] max-sm:grid-cols-1 mb-[22px]">
                      <div className="col-span-2 max-sm:col-span-1">
                        <span className={label}>What do you need?</span>
                        <div className="flex gap-[8px] flex-wrap mt-[8px]">
                          {[["transfer", "One transfer"], ["half_day", "Half day"], ["full_day", "Full day"], ["multi_day", "Several days / event"], ["monthly", "Monthly contract"]].map(([k, t]) => (
                            <button key={k} type="button" onClick={() => { setCorpMode(k); setSelected([]); setLocalId(null); }} className={`px-[14px] py-[9px] text-[12px] border cursor-pointer ${corpMode === k ? "bg-[#10231e] border-[#10231e] text-white" : "bg-white border-[#d8d5cc] text-[#67716c]"}`}>{t}</button>
                          ))}
                        </div>
                      </div>
                      <Field text="Company name"><input className={input} value={corp.company} onChange={(e) => setCorp({ ...corp, company: e.target.value })} /></Field>
                      <Field text="Contact person"><input className={input} value={corp.contact} onChange={(e) => setCorp({ ...corp, contact: e.target.value })} /></Field>
                      <Field text="GST number (optional)"><input className={input} value={corp.gst} onChange={(e) => setCorp({ ...corp, gst: e.target.value.toUpperCase() })} placeholder="29ABCDE1234F1Z5" maxLength={15} /></Field>
                      <Field text="How many vehicles do you need?"><input type="number" min="1" max="20" className={input} value={vehiclesNeeded} onChange={(e) => setVehiclesNeeded(e.target.value)} /></Field>
                      {corpMode === "monthly" && (
                        <>
                          <Field text="Working days in a month"><input type="number" min="1" max="31" className={input} value={corp.workingDays} onChange={(e) => setCorp({ ...corp, workingDays: e.target.value })} /></Field>
                          <Field text="How many employees travel?"><input type="number" min="1" className={input} value={corp.employees} onChange={(e) => setCorp({ ...corp, employees: e.target.value })} placeholder="Optional" /></Field>
                          <Field text="Contract length (months)"><input type="number" min="1" max="60" className={input} value={corp.months} onChange={(e) => setCorp({ ...corp, months: e.target.value })} /></Field>
                          <p className="col-span-2 max-sm:col-span-1 text-[12px] text-[#67716c] leading-[1.6] m-0">Monthly contracts are priced for your routes and working days. Enter the main pick-up and drop below (add extra stops for more pick-up points). We will send you a quotation.</p>
                        </>
                      )}
                      <div className="col-span-2 max-sm:col-span-1">
                        <Toggle checked={corp.recurring} onChange={(v) => setCorp({ ...corp, recurring: v })}>Recurring trip (daily / weekly)</Toggle>
                        {corp.recurring && <input className={`${input} mt-[8px]`} placeholder="Describe the schedule, e.g. Mon–Fri 8:30 AM pickup" value={corp.recurNote} onChange={(e) => setCorp({ ...corp, recurNote: e.target.value })} />}
                      </div>
                    </div>
                  )}

                  {/* route fields (corporate / wedding / outstation) */}
                  {(service === "wedding" || service === "outstation" || (service === "corporate" && !corpPackage)) && (
                    <div className="grid gap-[20px]">
                      <Field text={service === "outstation" ? "Starting point" : "Pickup location"}>
                        <LocationInput startPoint value={pickup} onChange={setPickup} placeholder={service === "outstation" ? "Where will we pick you up? e.g. Indiranagar, Bangalore" : "e.g. Indiranagar, Bangalore"} />
                      </Field>
                      {via.map((v, i) => (
                        <div key={v.id} className="border border-[#ece9e0] bg-[#fbfaf7] p-[14px]">
                          <div className="flex items-center justify-between mb-[6px]">
                            <span className={label}>
                              {service === "outstation" ? `Destination ${i + 1}` : service === "wedding" ? `Additional pickup ${i + 1}` : `Extra stop on the way ${i + 1}`}
                            </span>
                            <button type="button" onClick={() => delVia(v.id)} className="border-0 bg-transparent text-[#b94c45] cursor-pointer p-0" aria-label="Remove stop"><Trash2 size={15} /></button>
                          </div>
                          {service === "outstation" ? (
                            <>
                              <select className={input} value={v.pick ?? (v.stop ? OTHER : "")} onChange={(e) => pickDestination(v.id, e.target.value)}>
                                <option value="">Choose a destination…</option>
                                {(places || []).map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                                <option value={OTHER}>Other — my place is not in this list</option>
                              </select>
                              {(v.pick === OTHER || (v.pick == null && v.stop)) && (
                                <div className="mt-[8px]"><LocationInput value={v.stop} onChange={(s) => updVia(v.id, { stop: s, pick: OTHER })} placeholder="Type your place, e.g. Hampi, Munnar, Pondicherry" /></div>
                              )}
                              {v.pick && v.pick !== OTHER && !v.stop && <p className="text-[11px] text-[#67716c] mt-[6px] mb-0">Finding {v.pick}…</p>}
                            </>
                          ) : (
                            <LocationInput value={v.stop} onChange={(s) => updVia(v.id, { stop: s })} placeholder="Search a place" />
                          )}
                          <div className="flex gap-[18px] items-center flex-wrap mt-[10px]">
                            {service === "outstation" && <Toggle checked={v.overnight} onChange={(x) => updVia(v.id, { overnight: x })}><Moon size={13} /> Stay overnight here</Toggle>}
                            {service === "wedding" && <Field text="Pickup time"><input type="time" className={`${input} !py-[6px] w-[120px]`} value={v.time} onChange={(e) => updVia(v.id, { time: e.target.value })} /></Field>}
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-[10px] flex-wrap items-center">
                        <button type="button" onClick={() => addVia()} className="inline-flex items-center gap-[6px] bg-[#edf2ee] border-0 px-[12px] py-[9px] text-[12px] cursor-pointer text-[#10231e]">
                          <Plus size={14} /> {service === "outstation" ? (via.length ? "Add another destination" : "Add a destination") : service === "wedding" ? "Add another pickup" : "Add a stop on the way"}
                        </button>
                      </div>
                      {service === "outstation" ? (
                        <div>
                          <Toggle checked={sameAsPickup} onChange={setSameAsPickup}>Bring me back to the starting point</Toggle>
                          {!sameAsPickup && <div className="mt-[10px]"><Field text="Where should the trip end?"><LocationInput value={drop} onChange={setDrop} placeholder="Final drop location, e.g. Whitefield, Bangalore" /></Field></div>}
                        </div>
                      ) : (
                        <>
                          <Field text={service === "wedding" ? "Event venue" : "Destination"}>
                            <LocationInput value={drop} onChange={setDrop} placeholder={service === "wedding" ? "Venue / hall name" : "Where are you going?"} />
                          </Field>
                          <Toggle checked={roundTrip} onChange={setRoundTrip}>Return trip (bring us back to the pickup)</Toggle>
                        </>
                      )}
                      {service === "outstation" && (
                        <div>
                          <span className={label}>Sightseeing spots (optional)</span>
                          <p className="text-[11px] text-[#67716c] mt-0 mb-[6px]">Specific spots you want to see at your destinations, for example Abbey Falls or Raja’s Seat. This helps us plan the day.</p>
                          <div className="flex gap-[8px] items-end">
                            <input className={input} value={sightInput} onChange={(e) => setSightInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSight())} placeholder="Type a spot name, e.g. Abbey Falls, then press Enter" />
                            <button type="button" onClick={addSight} className="bg-[#10231e] text-white border-0 px-[14px] py-[10px] text-[12px] cursor-pointer">Add</button>
                          </div>
                          {!!sights.length && (
                            <div className="flex flex-wrap gap-[6px] mt-[10px]">
                              {sights.map((s) => (
                                <span key={s} className="inline-flex items-center gap-[6px] bg-[#f1ede2] px-[10px] py-[5px] text-[11px]">
                                  {s}
                                  <button type="button" onClick={() => setSights(sights.filter((x) => x !== s))} className="border-0 bg-transparent cursor-pointer p-0 text-[#67716c]" aria-label={`Remove ${s}`}>×</button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* LOCAL */}
                  {pkgMode && (
                    <>
                      {!localPkgs && <p className="text-[12px] text-[#67716c]">Loading packages…</p>}
                      {localPkgs && !localPkgs.length && <p className="text-[12px] text-[#67716c]">No local packages are available right now. Please contact us.</p>}
                      <div className="grid grid-cols-3 gap-[10px] max-sm:grid-cols-1">
                        {(localPkgs || []).filter((p) => !corpPackage || (corpMode === "half_day" ? p.hours <= 6 : p.hours >= 8)).map((p) => (
                          <button key={p.id} type="button" onClick={() => setLocalId(p.id)} className={`text-left p-[16px] border cursor-pointer ${localId === p.id ? "bg-[#10231e] border-[#10231e] text-white" : "bg-[#f8f7f3] border-[#e4e1d8] text-[#10231e] hover:border-[#c9a469]"}`}>
                            <b className="block text-[15px]">{p.name}</b>
                            <span className={`block text-[11px] mt-[6px] ${localId === p.id ? "text-[#cfd8d3]" : "text-[#67716c]"}`}>
                              {p.hours} hours · {p.included_km} km included<br />{p.start_policy === "garage" ? "Counted from our garage and back" : "Counted from your pickup to the final drop"}<br />Extra: {inr(p.extra_km_rate)}/km · {inr(p.extra_hour_rate)}/hr
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="mt-[20px]">
                        <Field text={corpPackage ? "Pickup location" : "Pickup location (optional)"}><LocationInput startPoint value={pickup} onChange={setPickup} placeholder="Where should the vehicle come? e.g. Koramangala, Bangalore" /></Field>
                        {service === "local" && (
                          <div className="grid grid-cols-2 gap-[22px] mt-[20px] max-sm:grid-cols-1">
                            <Field text="Extra hours you may need (optional)"><input type="number" min="0" max="48" className={input} value={extraHours} onChange={(e) => setExtraHours(e.target.value)} placeholder="0" /></Field>
                            <Field text="Extra km you may need (optional)"><input type="number" min="0" max="2000" className={input} value={extraKm} onChange={(e) => setExtraKm(e.target.value)} placeholder="0" /></Field>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* common: dates + passengers */}
                  <div className="grid grid-cols-4 gap-[22px] mt-[24px] max-lg:grid-cols-2 max-sm:grid-cols-1">
                    {service !== "airport" && (
                      <Field text={service === "wedding" ? "Wedding / event date" : service === "corporate" && corpMode === "monthly" ? "Contract start date" : "Travel date"}>
                        <input type="date" className={input} min={minStart} value={startDate} onChange={(e) => { setStartDate(e.target.value); if (returnDate && returnDate < e.target.value) setReturnDate(""); }} />
                      </Field>
                    )}
                    {service !== "airport" && (
                      <Field text={service === "wedding" ? "First pickup time" : "Pickup time"}>
                        <input type="time" className={input} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                      </Field>
                    )}
                    {(service === "outstation" || (service === "corporate" && corpMode === "multi_day")) && (
                      <Field text="Return date (leave empty for a one-day trip)">
                        <input type="date" className={input} min={startDate || minStart} value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
                      </Field>
                    )}
                    {(service === "outstation" || (service === "corporate" && corpMode === "multi_day")) && !!returnDate && (
                      <Field text="Return time">
                        <input type="time" className={input} value={returnTime} onChange={(e) => setReturnTime(e.target.value)} />
                      </Field>
                    )}
                    <Field text="Passengers">
                      <div className="flex items-center gap-[8px]"><Users size={15} className="text-[#b48648]" /><input type="number" min="1" max="60" className={input} value={passengers} onChange={(e) => setPassengers(e.target.value)} /></div>
                    </Field>
                    <Field text="Luggage (optional)"><input className={input} value={luggage} onChange={(e) => setLuggage(e.target.value)} placeholder="e.g. 4 large bags" /></Field>
                  </div>

                  {service === "wedding" && (
                    <div className="mt-[22px] grid gap-[14px]">
                      <Field text="How many days do you need the vehicles?"><select className={`${input} max-w-[200px]`} value={weddingDays} onChange={(e) => setWeddingDays(e.target.value)}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} day{n > 1 ? "s" : ""}</option>)}</select></Field>
                      <Field text="How many vehicles do you need?"><input type="number" min="1" max="20" className={`${input} max-w-[140px]`} value={vehiclesNeeded} onChange={(e) => setVehiclesNeeded(e.target.value)} /></Field>
                      <div className="grid grid-cols-2 gap-[14px] max-sm:grid-cols-1">
                        <Field text="Number of trips (optional)"><input type="number" min="1" max="100" className={input} value={wedding.trips} onChange={(e) => setWedding({ ...wedding, trips: e.target.value })} placeholder="e.g. 4 pickups and drops" /></Field>
                        <Field text="Hours needed each day (optional)"><input type="number" min="1" max="24" className={input} value={wedding.hours} onChange={(e) => setWedding({ ...wedding, hours: e.target.value })} placeholder="e.g. 8" /></Field>
                      </div>
                      <Field text="Vehicle decoration">
                        <select className={`${input} max-w-[360px]`} value={wedding.decoration} onChange={(e) => setWedding({ ...wedding, decoration: e.target.value })}>
                          <option value="none">No decoration</option>
                          <option value="basic">Basic decoration</option>
                          <option value="premium">Premium decoration</option>
                          <option value="custom">Custom decoration — we will quote it for you</option>
                        </select>
                      </Field>
                      <Field text="Special instructions"><input className={input} value={wedding.instructions} onChange={(e) => setWedding({ ...wedding, instructions: e.target.value })} placeholder="Flowers, colour theme, timings…" /></Field>
                    </div>
                  )}

                  {!ready && <p className="flex gap-[8px] items-center text-[12px] text-[#9a7340] mt-[20px] mb-0"><Info size={14} /> {missing}</p>}
                </Card>
              )}

              {/* 3 vehicles */}
              {service && ready && (
                <Card n="3" title="Choose a vehicle (prices are for your trip)">
                  {comparing && <p className="flex gap-[8px] items-center text-[12px] text-[#67716c] m-0 mb-[12px]"><Loader2 size={14} className="animate-spin" /> Calculating fares…</p>}
                  {compareError && <p className="flex gap-[8px] text-[12px] text-[#b94c45] m-0 mb-[12px]"><AlertCircle size={15} className="shrink-0" /> {compareError}</p>}
                  {needCount > 0 && <p className="text-[12px] text-[#9a7340] mt-0">You asked for {needCount} vehicles — select {needCount} below.</p>}
                  <div className="grid grid-cols-2 gap-[14px] max-sm:grid-cols-1">
                    {publicVehicles.map((v) => {
                      const c = cmpById[v.id];
                      const on = selected.includes(v.id);
                      const disabled = !c || !c.available || c.offered === false;
                      const reason = !c ? (comparing ? "" : "") : !c.available ? "Not available on these dates" : c.offered === false ? (c.note?.includes("not configured") ? "Price on request" : "Not available for this trip") : !c.fits ? `Seats ${v.seats} — combine with another vehicle` : "";
                      return (
                        <button
                          key={v.id} type="button" disabled={disabled} onClick={() => toggleVehicle(v.id)}
                          className={`text-left border bg-[#f8f7f3] p-0 overflow-hidden relative ${on ? "border-[#10231e] ring-2 ring-[#c9a469]" : "border-[#e4e1d8]"} ${disabled ? "opacity-55 cursor-not-allowed" : "cursor-pointer hover:border-[#c9a469]"}`}
                        >
                          {on && <span className="absolute top-[10px] right-[10px] z-10 w-[24px] h-[24px] rounded-full bg-[#10231e] text-white grid place-items-center"><Check size={14} /></span>}
                          <div className="h-[130px] bg-[#e8e6de]">{v.images?.[0] && <img src={v.images[0]} alt={v.name} className="w-full h-full object-cover" />}</div>
                          <div className="p-[14px]">
                            <b className="block text-[14px] text-[#10231e]">{v.name}</b>
                            <div className="flex gap-[12px] text-[11px] text-[#67716c] mt-[6px] items-center">
                              <span className="flex items-center gap-[4px]"><Users size={12} /> {v.seats} seats</span>
                              {v.has_ac ? <span className="flex items-center gap-[4px]"><Snowflake size={12} /> AC</span> : null}
                              {v.has_recliner ? <span className="flex items-center gap-[4px]"><Armchair size={12} /> Recliner</span> : null}
                              {v.has_charging ? <span className="flex items-center gap-[4px]"><BatteryCharging size={12} /> Charging</span> : null}
                            </div>
                            <div className="mt-[10px] flex items-end justify-between">
                              {c?.total != null ? <b className="font-['Playfair_Display',serif] text-[20px] font-medium">{inr(c.total)}</b> : c?.custom_quote ? <span className="text-[12px] text-[#9a7340]">Price in your quotation</span> : <span className="text-[12px] text-[#67716c]">—</span>}
                              <span className={`text-[11px] ${c?.available ? "text-[#2e7d57]" : "text-[#b94c45]"}`}>{c ? (c.available ? "Available" : "Unavailable") : ""}</span>
                            </div>
                            {reason && <p className="text-[11px] text-[#9a7340] m-0 mt-[6px]">{reason}</p>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {!!selected.length && <p className="text-[12px] text-[#67716c] mt-[14px] mb-0">Seats in your chosen vehicles: <b className={selectedSeats >= Number(passengers) ? "text-[#2e7d57]" : "text-[#b94c45]"}>{selectedSeats}</b> / {passengers} passengers</p>}
                </Card>
              )}

              {/* 4 customer details */}
              {estimate && (
                <Card n="4" title="Your contact details">
                  <form onSubmit={submit}>
                    <div className="grid grid-cols-2 gap-[22px] max-sm:grid-cols-1">
                      <Field text="Full name"><input className={input} value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} autoComplete="name" /></Field>
                      <Field text="Mobile number (we will call or WhatsApp you)"><input className={input} value={cust.mobile} onChange={(e) => setCust({ ...cust, mobile: e.target.value })} inputMode="tel" placeholder="10-digit mobile" autoComplete="tel" /></Field>
                      <Field text="Email" className="col-span-2 max-sm:col-span-1"><input type="email" className={input} value={cust.email} onChange={(e) => setCust({ ...cust, email: e.target.value })} autoComplete="email" /></Field>
                      <Field text="Special requirements (optional)" className="col-span-2 max-sm:col-span-1"><input className={input} value={cust.notes} onChange={(e) => setCust({ ...cust, notes: e.target.value })} placeholder="Child seat, early start, pets…" /></Field>
                      <Field text="Have a price in mind? (optional)" className="col-span-2 max-sm:col-span-1">
                        <input className={input} type="number" inputMode="numeric" min="1000" max="2000000" value={cust.offer} onChange={(e) => setCust({ ...cust, offer: e.target.value })} placeholder="Your expected price in ₹" />
                        <span className="block text-[11px] text-[#67716c] mt-[6px] leading-[1.6]">{offerBad ? "Enter an amount of at least ₹1000." : "The estimate above is only a guide. Tell us the price you would like and our team will review it and call you to agree the final price."}</span>
                      </Field>
                      {/* honeypot: hidden from people, bots fill it */}
                      <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] opacity-0 h-0 w-0" value={cust.website} onChange={(e) => setCust({ ...cust, website: e.target.value })} name="website" />
                    </div>
                    {submitError && <p className="flex gap-[8px] text-[12px] text-[#b94c45] mt-[18px] mb-0"><AlertCircle size={15} className="shrink-0" /> {submitError}</p>}
                    {!!blockers.length && <p className="flex gap-[8px] text-[12px] text-[#9a7340] mt-[18px] mb-0"><Info size={14} className="shrink-0 mt-[1px]" /> {blockers[0]}</p>}
                    <button type="submit" disabled={submitting || !!blockers.length || !detailsOk || offerBad} className="mt-[22px] inline-flex items-center gap-[10px] bg-[#c69a59] border border-[#c69a59] text-[#10231e] px-[22px] py-[15px] text-[13px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                      {submitting ? <Loader2 size={16} className="animate-spin" /> : null} Get my quotation <ArrowRight size={16} />
                    </button>
                    {!detailsOk && !blockers.length && <p className="text-[11px] text-[#67716c] mt-[10px] mb-0">Enter your name, a valid 10-digit mobile number and email to continue.</p>}
                    <p className="text-[11px] text-[#67716c] mt-[14px] mb-0 leading-[1.6]">This is only a quotation request — nothing is booked and you pay nothing now. We will check availability and send you a final quotation by WhatsApp or email.</p>
                  </form>
                </Card>
              )}
            </div>

            {/* summary */}
            <aside className="lg:sticky lg:top-[100px] bg-[#10231e] text-white p-[26px] max-sm:p-[18px]">
              <b className="block font-['DM_Mono',monospace] text-[11px] tracking-[1.5px] text-[#d5ad6e] mb-[14px]">YOUR TRIP</b>
              {!service ? (
                <p className="text-[13px] text-[#cfd8d3] leading-[1.7] m-0">Choose a service to begin. Your estimate will appear here as you fill in the details.</p>
              ) : (
                <>
                  <b className="block text-[15px] mb-[8px]">{isLocal ? "Local rental" : svcInfo(service, ...(SERVICE_DEFS.find((s) => s[0] === service).slice(2))).title}</b>
                  {routeNames.length > 1 && <p className="text-[12px] text-[#cfd8d3] leading-[1.6] m-0 mb-[8px]">{routeNames.join(" → ")}</p>}
                  {startDate && <p className="text-[12px] text-[#cfd8d3] m-0">{prettyDate(startDate)}{startTime ? `, ${startTime}` : ""}{effectiveReturn ? ` → ${prettyDate(effectiveReturn)}` : ""}</p>}
                  {service && <p className="text-[12px] text-[#cfd8d3] m-0 mb-[4px]">{passengers} passenger{Number(passengers) > 1 ? "s" : ""}</p>}
                </>
              )}

              {service && (
                <div className="mt-[16px] bg-[#c9a469] text-[#10231e] px-[12px] py-[10px] text-[12px] font-semibold leading-[1.4]">
                  Next: {nextStep}
                </div>
              )}

              {estimate?.route && (
                <div className="border-t border-[#ffffff22] mt-[16px] pt-[14px]">
                  <div className="mb-[12px]"><RouteMap stops={stopsPayload} polyline={estimate.route.polyline} height={170} /></div>
                  {estimate.route.legs.map((l, i) => (
                    <div key={i} className="flex justify-between text-[11px] text-[#cfd8d3] py-[2px]">
                      <span>{routeNames[i]?.slice(0, 18)} → {routeNames[i + 1]?.slice(0, 18)}</span>
                      <span>{l.km} km · {duration(l.minutes)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-[12px] mt-[6px]"><b>Total distance</b><b>{estimate.route.totalKm} km · {duration(estimate.route.totalMinutes)}</b></div>
                </div>
              )}

              {estimating && <p className="flex gap-[8px] items-center text-[12px] text-[#cfd8d3] mt-[16px] mb-0"><Loader2 size={14} className="animate-spin" /> Updating estimate…</p>}
              {estimateError && <p className="text-[12px] text-[#ffb4ac] mt-[16px] mb-0">{estimateError}</p>}

              {estimate?.customQuote ? (
                <div className="border-t border-[#ffffff22] mt-[16px] pt-[14px] text-[13px] leading-[1.6] text-[#e6ece8]">
                  <b className="block text-[#f1d29c] mb-[4px]">Price in your quotation</b>
                  There is no fixed online price for this choice yet. Send your request and we will reply with the price for your trip. You pay nothing now.
                </div>
              ) : estimate ? (
                <div className="border-t border-[#ffffff22] mt-[16px] pt-[14px]">
                  <b className="block text-[11px] tracking-[1px] text-[#d5ad6e] mb-[8px]">YOUR TRIP ESTIMATE</b>
                  <div className="text-[12px] text-[#e6ece8] mb-[14px]">
                    <div className="flex justify-between py-[2px]"><span>Pickup</span><span>{fmtDate(startDate)}{startTime ? `, ${startTime}` : ""}</span></div>
                    {effectiveReturn && <div className="flex justify-between py-[2px]"><span>Return</span><span>{fmtDate(effectiveReturn)}</span></div>}
                    {estimate.route && <div className="flex justify-between py-[2px]"><span>Route distance</span><span>{estimate.route.totalKm} km</span></div>}
                    <div className="flex justify-between py-[2px]"><span>Billing duration</span><span>{estimate.billingDays} day{estimate.billingDays > 1 ? "s" : ""}</span></div>
                    {estimate.vehicles.map((v) => v.includedKm != null && v.routeKm > 0 && (
                      <div key={v.vehicle_id}>
                        {estimate.vehicles.length > 1 && <b className="block text-[11px] text-[#d5ad6e] mt-[6px]">{v.vehicle}</b>}
                        {v.billingDays !== estimate.billingDays && <div className="flex justify-between py-[2px]"><span>Minimum days for this vehicle</span><span>{v.billingDays} days</span></div>}
                        <div className="flex justify-between py-[2px]"><span>Included distance</span><span>{v.includedKm} km</span></div>
                        <div className="flex justify-between py-[2px]"><span>Extra distance</span><span>{v.extraKm} km</span></div>
                      </div>
                    ))}
                  </div>
                  <b className="block text-[11px] tracking-[1px] text-[#d5ad6e] mb-[8px]">ESTIMATED FARE</b>
                  {estimate.vehicles.map((v) => (
                    <div key={v.vehicle_id} className="mb-[12px]">
                      {estimate.vehicles.length > 1 && <b className="block text-[12px] text-[#d5ad6e] mb-[4px]">{v.vehicle}</b>}
                      {v.lines.map((l, i) => (
                        <div key={i} className="flex justify-between gap-[12px] text-[12px] py-[3px] text-[#e6ece8]"><span>{l.label}</span><span className="shrink-0">{inr(l.amount)}</span></div>
                      ))}
                    </div>
                  ))}
                  <div className="flex justify-between text-[12px] py-[3px] border-t border-[#ffffff22] pt-[8px]"><span>Subtotal</span><span>{inr(estimate.subtotal)}</span></div>
                  {estimate.gstApplied ? <div className="flex justify-between text-[12px] py-[3px]"><span>GST</span><span>{inr(estimate.gst)}</span></div> : <p className="text-[11px] text-[#9fb0a8] m-0 py-[3px]">GST and other taxes, if applicable, are added in your quotation.</p>}
                  <div className="flex justify-between items-end mt-[8px] pt-[10px] border-t border-[#ffffff33]">
                    <b className="text-[13px]">Estimated total</b>
                    <b className="font-['Playfair_Display',serif] text-[28px] font-medium text-[#f1d29c]">{inr(estimate.total)}</b>
                  </div>
                  {estimate.vehicles[0]?.includedInPrice?.length > 0 && (
                    <div className="border border-[#ffffff33] p-[10px] mt-[10px]">
                      <b className="block text-[11px] text-[#f1d29c] mb-[4px]">Included in the price</b>
                      <p className="text-[11px] text-[#cfd8d3] leading-[1.6] m-0">{estimate.vehicles[0].includedInPrice.join(" · ")}.</p>
                    </div>
                  )}
                  <div className="border border-[#ffffff33] p-[10px] mt-[10px]">
                    <b className="block text-[11px] text-[#f1d29c] mb-[4px]">Not included — payable at actuals</b>
                    <p className="text-[11px] text-[#cfd8d3] leading-[1.6] m-0">{(estimate.vehicles[0]?.payableAtActuals || ["Toll charges", "Parking", "State entry permits", "Sightseeing entry tickets"]).join(" · ")}. We do not guess these amounts. You pay the real amount.</p>
                  </div>
                  <p className="text-[10px] text-[#9fb0a8] leading-[1.6] mt-[8px] mb-0"><b>This is an estimate, not a confirmed booking.</b> You pay nothing now. We check availability and send your final quotation.</p>
                </div>
              ) : (
                service && ready && !estimating && !estimateError && <p className="text-[12px] text-[#cfd8d3] border-t border-[#ffffff22] mt-[16px] pt-[14px] mb-0">Select a vehicle to see your fare breakdown.</p>
              )}
            </aside>
          </div>
        </Wrap>
      </main>
    </>
  );
}
