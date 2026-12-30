import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { api, apiError } from "../lib/api";
import { inr, fdate } from "../lib/bookingStatus";
import { useSiteData } from "../context/SiteDataContext";
import { Eyebrow } from "./ui/Eyebrow";
import { LocationInput, isStop } from "./book/LocationInput";

const rs = (n) => inr(Math.round(Number(n))); // whole rupees: this is an estimate
const MOBILE_OK = /^[6-9]\d{9}$/; // 10 digits, starting with 6 to 9
// keep digits only; a pasted "+91 98765 43210" becomes 9876543210
const digits = (v) => {
  let d = String(v).replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
  return d.slice(0, 10);
};
const BLR = { name: "Bangalore", lat: 12.9716, lng: 77.5946 };
const KIA = { name: "Kempegowda International Airport (KIA), Bangalore", lat: 13.1986, lng: 77.7066 };
const OTHER = "__other__";
// white boxes on the dark card, light labels above them
const field = "block w-full h-[50px] mt-[5px] px-[14px] border-0 bg-white outline-none text-[14px] text-[#10231e] placeholder:text-[#9aa39e] focus:ring-2 focus:ring-[#c9a469]";
const lab = "block text-[12px] text-[#cfd9d3]";
const box = "mt-[5px] bg-white px-[14px] min-h-[50px] flex flex-col justify-center [&_input]:!border-b-0 [&_input]:!py-[13px]";
const dayStr = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-CA");
const slim = (s) => ({ name: s.name, lat: s.lat, lng: s.lng, ...(s.placeId ? { placeId: s.placeId } : {}) });

/** A quick price check on the home page. It uses the same price calculation as the quotation form. */
export function QuickFare() {
  const { vehicles, places } = useSiteData();
  const [tab, setTab] = useState("outstation");
  const [dest, setDest] = useState(""); // a destination name, or OTHER
  const [destStop, setDestStop] = useState(null);
  const [back, setBack] = useState(true); // come back to Bangalore
  const [airDir, setAirDir] = useState("pickup");
  const [addr, setAddr] = useState(null);
  const [start, setStart] = useState(dayStr(0)); // today; the traveller changes it
  const [ret, setRet] = useState(dayStr(1));
  const [time, setTime] = useState("");
  const [pax, setPax] = useState(4);
  const [mobile, setMobile] = useState("");
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false); // the price pop-up
  const reqId = useRef(0);

  // choose one of our destinations: saved coordinates if the admin has them, otherwise look the place up
  const pickDest = async (name) => {
    setDest(name);
    setDestStop(null);
    if (!name || name === OTHER) return;
    const p = (places || []).find((x) => x.name === name);
    if (p?.lat != null && p?.lng != null) return setDestStop({ name: p.state ? p.name + ", " + p.state : p.name, lat: Number(p.lat), lng: Number(p.lng) });
    try {
      const r = await api.post("/api/places/autocomplete", { input: name });
      const hit = (r.data.data || []).find((i) => i.text.toLowerCase().startsWith(name.toLowerCase())) || r.data.data?.[0];
      if (hit) setDestStop({ name: hit.text, lat: hit.lat, lng: hit.lng, placeId: hit.placeId });
    } catch {
      /* the traveller can choose "Other" and search instead */
    }
  };

  const trip = useMemo(() => {
    if (!start || !(Number(pax) >= 1)) return null;
    const base = { passengers: Number(pax), start_date: start };
    if (tab === "outstation") {
      if (!isStop(destStop)) return null;
      if (!ret || ret < start) return null;
      return { ...base, service_code: "outstation", trip_type: back ? "round_trip" : "one_way", return_date: back ? ret : undefined, stops: (back ? [BLR, destStop, BLR] : [BLR, destStop]).map(slim) };
    }
    if (!isStop(addr)) return null;
    return { ...base, service_code: "airport", trip_type: "one_way", airport_direction: airDir, ...(time ? { start_time: time } : {}), stops: (airDir === "pickup" ? [KIA, addr] : [addr, KIA]).map(slim) };
  }, [tab, destStop, addr, back, start, ret, time, pax, airDir]);
  const tripKey = trip && open ? JSON.stringify(trip) : ""; // priced only once the pop-up is opened

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!tripKey) {
      setRes(null);
      setErr("");
      return undefined;
    }
    const mine = ++reqId.current;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await api.post("/api/fares/compare", JSON.parse(tripKey));
        if (mine === reqId.current) { setRes(r.data.data); setErr(""); }
      } catch (e) {
        if (mine === reqId.current) { setRes(null); setErr(apiError(e)); }
      } finally {
        if (mine === reqId.current) setBusy(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [tripKey]);

  const options = useMemo(() => {
    const byId = Object.fromEntries((vehicles || []).map((v) => [v.id, v]));
    return (res?.vehicles || [])
      .filter((x) => x.available && x.fits && x.offered !== false && byId[x.vehicle_id])
      .map((x) => ({ ...x, name: byId[x.vehicle_id].name }))
      .sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity));
  }, [res, vehicles]);
  const priced = options.filter((o) => o.total != null);
  // carry the trip over to the quotation form so the customer does not have to enter it again
  const bookTo = (() => {
    const q = new URLSearchParams({ service: tab, start, pax: String(pax), mobile: mobile.trim() });
    const to = tab === "outstation" ? destStop : addr;
    if (to) { q.set("to", to.name); q.set("tlat", String(to.lat)); q.set("tlng", String(to.lng)); if (to.placeId) q.set("tpid", to.placeId); }
    if (tab === "outstation") {
      q.set("back", back ? "1" : "0");
      if (back && ret) q.set("ret", ret);
      if (dest && dest !== OTHER) q.set("place", dest);
    } else {
      q.set("dir", airDir);
      if (time) q.set("time", time);
    }
    return "/book?" + q.toString();
  })();
  const mobileOk = MOBILE_OK.test(mobile.trim());
  const ready = !!trip && mobileOk;

  const hint = !trip ? (tab === "outstation" ? "Choose where you are going" : "Choose your pickup or drop location") : "Enter your 10-digit mobile number";
  const tabBtn = (k, t) => (
    <button key={k} type="button" onClick={() => setTab(k)}
      className={"flex-1 px-[10px] py-[12px] text-[13px] font-semibold cursor-pointer border " + (tab === k ? "bg-[#c69a59] border-[#c69a59] text-[#10231e]" : "bg-transparent border-white/30 text-white hover:border-[#c9a469]")}>{t}</button>
  );
  const tripLine = tab === "outstation"
    ? "Bangalore to " + (destStop?.name || dest) + (back ? " and back" : " (one way)") + " · " + fdate(start) + (back ? " to " + fdate(ret) : "")
    : (airDir === "pickup" ? "From the airport to " + (addr?.name || "") : (addr?.name || "") + " to the airport") + " · " + fdate(start) + (time ? ", " + time : "");
  const full = "col-span-2";

  return (
    <>
      {/* the card that sits on the right side of the Home page banner */}
      <div id="fare" className="bg-[#10231e]/95 border-t-[3px] border-[#c9a469] shadow-[0_24px_60px_-26px_rgba(0,0,0,0.8)] p-[28px] max-sm:p-[16px] text-white w-full">
        <h2 className="m-0 mb-[18px] !text-[26px] !leading-[1.2] text-white">Check your fare</h2>
        <div className="flex gap-[8px] mb-[18px]">{[["outstation", "Outstation trip"], ["airport", "Airport transfer"]].map(([k, t]) => tabBtn(k, t))}</div>

        <div className="grid grid-cols-2 gap-x-[14px] gap-y-[14px]">
          {tab === "outstation" ? (
            <>
              <label className={lab + " " + full}>Going to (from Bangalore)
                <select className={field} value={dest} onChange={(e) => pickDest(e.target.value)}>
                  <option value="">Choose a destination…</option>
                  {(places || []).map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                  <option value={OTHER}>Other — my place is not in this list</option>
                </select>
                {dest === OTHER && <div className={box}><LocationInput value={destStop} onChange={setDestStop} placeholder="Type your place, e.g. Hampi, Munnar" /></div>}
              </label>
              <label className={lab}>Travel date<input className={field} type="date" min={dayStr(0)} value={start} onChange={(e) => { setStart(e.target.value); if (ret < e.target.value) setRet(e.target.value); }} /></label>
              <label className={lab}>Return date<input className={field + (back ? "" : " opacity-40")} type="date" min={start || dayStr(0)} value={ret} disabled={!back} onChange={(e) => setRet(e.target.value)} /></label>
            </>
          ) : (
            <>
              <label className={lab + " " + full}>Which way?
                <select className={field} value={airDir} onChange={(e) => setAirDir(e.target.value)}>
                  <option value="pickup">From the airport</option>
                  <option value="drop">To the airport</option>
                </select>
              </label>
              <label className={lab + " " + full}>{airDir === "pickup" ? "Drop location" : "Pickup location"}
                <div className={box}><LocationInput startPoint={airDir === "drop"} value={addr} onChange={setAddr} placeholder="e.g. Indiranagar, Bangalore" /></div>
              </label>
              <label className={lab}>Date<input className={field} type="date" min={dayStr(0)} value={start} onChange={(e) => setStart(e.target.value)} /></label>
              <label className={lab}>Time (optional)<input className={field} type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
            </>
          )}
          <label className={lab}>Passengers<input className={field} type="number" min="1" max="40" value={pax} onChange={(e) => setPax(e.target.value)} /></label>
          <label className={lab}>Mobile number <span className="text-[#c9a469]">*</span>
            <input className={field + (mobile && !mobileOk ? " ring-2 ring-[#b94c45]" : "")} type="tel" inputMode="numeric" pattern="[0-9]*" autoComplete="tel" required value={mobile} maxLength={14} onChange={(e) => setMobile(digits(e.target.value))} placeholder="10 digits" aria-invalid={!!mobile && !mobileOk} />
          </label>
        </div>

        {tab === "outstation" && (
          <label className="flex items-center gap-[8px] text-[13px] text-[#e9efe9] cursor-pointer mt-[16px]">
            <input type="checkbox" className="accent-[#c9a469] w-[14px] h-[14px]" checked={back} onChange={(e) => setBack(e.target.checked)} /> Round trip (come back to Bangalore)
          </label>
        )}
        <button type="button" disabled={!ready} onClick={() => setOpen(true)} title={ready ? "" : hint}
          className="block w-full h-[52px] mt-[18px] border-0 bg-[#c69a59] text-[#10231e] text-[14px] font-semibold cursor-pointer hover:bg-[#d3aa6e] disabled:opacity-50 disabled:cursor-not-allowed">Check fare</button>
        {!!mobile && !mobileOk && <p className="text-[11.5px] text-[#f0b4ae] m-0 mt-[8px]">Enter a valid 10-digit mobile number</p>}
      </div>

      {open && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-[12px] sm:p-[16px]" role="dialog" aria-modal="true" aria-label="Estimated fare">
          <div className="absolute inset-0 bg-black/55" onClick={() => setOpen(false)} />
          <div className="relative bg-white text-[#10231e] w-full max-w-[690px] max-h-[calc(100dvh-24px)] overflow-y-auto overflow-x-hidden p-[26px] max-sm:p-[16px] break-words">
            <div className="flex items-start justify-between gap-[12px] mb-[6px]">
              <div className="min-w-0">
                <Eyebrow dark>ESTIMATED FARE</Eyebrow>
                <p className="text-[12px] text-[#67716c] m-0">{tripLine} · {pax} passenger{Number(pax) === 1 ? "" : "s"}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="border-0 bg-transparent text-[22px] leading-none cursor-pointer text-[#67716c]">×</button>
            </div>
            {busy && <p className="text-[13px] text-[#67716c] flex items-center gap-[8px] my-[24px]"><Loader2 size={16} className="animate-spin" /> Working out the price…</p>}
            {!busy && err && <p className="text-[13px] text-[#b94c45] my-[18px]">{err}</p>}
            {!busy && !err && res && (
              options.length === 0 ? (
                <p className="text-[13px] text-[#67716c] my-[18px]">No vehicle is free for these dates and this many passengers. Try other dates, or send a request and we will help.</p>
              ) : (
                <>
                  {priced.length > 0 && <p className="text-[13px] m-0 mt-[10px] mb-[14px]">From <b className="text-[30px] text-[#10231e] font-['Playfair_Display',serif] mx-[2px]">{rs(priced[0].total)}</b> {tab === "outstation" && back ? "for the round trip" : "one way"}</p>}
                  <div className="grid grid-cols-2 gap-[10px] max-sm:grid-cols-1 min-w-0">
                    {options.slice(0, 8).map((o) => (
                      <div key={o.vehicle_id} className="bg-[#f7f5ef] px-[14px] py-[11px] flex justify-between items-center gap-[10px] text-[13px]">
                        <span className="min-w-0"><b>{o.name}</b><span className="block text-[11px] text-[#67716c]">{o.seats} seats</span></span>
                        <b>{o.total != null ? rs(o.total) : <span className="text-[12px] font-normal text-[#9a6a14]">Price on request</span>}</b>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#67716c] mt-[12px] mb-0">This is an estimate. Tolls, parking and entry fees are extra unless written in your quotation.</p>
                </>
              )
            )}
            <div className="flex gap-[12px] items-center flex-wrap mt-[18px]">
              <Link to={bookTo} className="inline-flex items-center no-underline font-semibold text-[12px] border px-[20px] py-[13px] bg-[#c69a59] border-[#c69a59] text-[#10231e]">Get my quotation</Link>
              <button type="button" onClick={() => setOpen(false)} className="border-0 bg-transparent text-[12px] text-[#2a56b8] cursor-pointer underline">Change my trip</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
