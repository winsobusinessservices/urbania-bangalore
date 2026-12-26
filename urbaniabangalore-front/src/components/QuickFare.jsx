import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { api, apiError } from "../lib/api";
import { inr } from "../lib/bookingStatus";
import { useSiteData } from "../context/SiteDataContext";
import { Wrap } from "./ui/Wrap";
import { Eyebrow } from "./ui/Eyebrow";
import { LocationInput, isStop } from "./book/LocationInput";

const BLR = { name: "Bangalore", lat: 12.9716, lng: 77.5946 };
const KIA = { name: "Kempegowda International Airport (KIA), Bangalore", lat: 13.1986, lng: 77.7066 };
const OTHER = "__other__";
// white boxes on the dark card, light labels above them
const field = "block w-full h-[48px] mt-[6px] px-[12px] border-0 bg-white outline-none text-[13px] text-[#10231e] placeholder:text-[#9aa39e] focus:ring-2 focus:ring-[#c9a469]";
const lab = "block text-[10.5px] uppercase tracking-[.09em] text-[#d6c7a1]";
const box = "mt-[6px] bg-white px-[12px] min-h-[48px] flex flex-col justify-center [&_input]:!border-b-0 [&_input]:!py-[13px]";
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
  const [start, setStart] = useState(dayStr(1));
  const [ret, setRet] = useState(dayStr(2));
  const [time, setTime] = useState("");
  const [pax, setPax] = useState(4);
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
  const bookTo = tab === "outstation" ? "/book?service=outstation" + (dest && dest !== OTHER ? "&place=" + encodeURIComponent(dest) : "") : "/book?service=airport";
  const ready = !!trip;

  const hint = tab === "outstation" ? "Choose where you are going" : "Choose your pickup or drop location";
  const tabBtn = (k, t) => (
    <button key={k} type="button" onClick={() => setTab(k)}
      className={"px-[18px] py-[10px] text-[12px] font-semibold cursor-pointer border " + (tab === k ? "bg-[#c69a59] border-[#c69a59] text-[#10231e]" : "bg-transparent border-white/30 text-white hover:border-[#c9a469]")}>{t}</button>
  );
  const tripLine = tab === "outstation"
    ? "Bangalore to " + (destStop?.name || dest) + (back ? " and back" : " (one way)") + " · " + start + (back ? " to " + ret : "")
    : (airDir === "pickup" ? "From the airport to " + (addr?.name || "") : (addr?.name || "") + " to the airport") + " · " + start + (time ? ", " + time : "");

  return (
    <section id="fare" className="bg-[#f4f1ea] pt-[40px] pb-[30px] max-sm:pt-[26px]">
      <Wrap>
        <div className="bg-[#10231e] border-t-[3px] border-[#c9a469] shadow-[0_24px_60px_-30px_rgba(16,35,30,0.7)] p-[30px] max-sm:p-[18px] text-white">
          <div className="flex items-end justify-between gap-[16px] flex-wrap mb-[22px]">
            <div>
              <div className="font-['DM_Mono',monospace] text-[11px] tracking-[2px] text-[#c9a469] mb-[8px]">CHECK YOUR FARE</div>
              <h2 className="m-0 !text-[30px] max-sm:!text-[24px] !leading-[1.15] text-white">Know your price <em>before you book.</em></h2>
              <p className="text-[13px] text-[#cfd9d3] m-0 mt-[6px]">Pick your trip and see an estimated fare for every vehicle. No sign-up needed.</p>
            </div>
            <div className="flex gap-[8px]">{[["outstation", "Outstation trip"], ["airport", "Airport transfer"]].map(([k, t]) => tabBtn(k, t))}</div>
          </div>

          <div className={"grid gap-x-[18px] gap-y-[16px] items-end max-lg:grid-cols-2 max-sm:grid-cols-1 " + (tab === "outstation" ? "grid-cols-[2fr_1fr_1fr_.8fr_auto]" : "grid-cols-[1.1fr_1.8fr_1fr_.9fr_.7fr_auto]")}>
            {tab === "outstation" ? (
              <>
                <label className={lab + " max-lg:col-span-2 max-sm:col-span-1"}>Going to (from Bangalore)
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
                <label className={lab}>Which way?
                  <select className={field} value={airDir} onChange={(e) => setAirDir(e.target.value)}>
                    <option value="pickup">From the airport</option>
                    <option value="drop">To the airport</option>
                  </select>
                </label>
                <label className={lab + " max-lg:col-span-2 max-sm:col-span-1"}>{airDir === "pickup" ? "Drop location" : "Pickup location"}
                  <div className={box}><LocationInput value={addr} onChange={setAddr} placeholder="e.g. Indiranagar, Bangalore" /></div>
                </label>
                <label className={lab}>Date<input className={field} type="date" min={dayStr(0)} value={start} onChange={(e) => setStart(e.target.value)} /></label>
                <label className={lab}>Time (optional)<input className={field} type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
              </>
            )}
            <label className={lab}>Passengers<input className={field} type="number" min="1" max="40" value={pax} onChange={(e) => setPax(e.target.value)} /></label>
            <button type="button" disabled={!ready} onClick={() => setOpen(true)} title={ready ? "" : hint}
              className="h-[48px] px-[30px] border-0 bg-[#c69a59] text-[#10231e] text-[13px] font-semibold cursor-pointer hover:bg-[#d3aa6e] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap max-lg:col-span-2 max-sm:col-span-1">Check fare</button>
          </div>
          <div className="flex items-center justify-between gap-[12px] flex-wrap mt-[16px] text-[12px]">
            {tab === "outstation" ? (
              <label className="inline-flex items-center gap-[8px] text-[#e9efe9] cursor-pointer">
                <input type="checkbox" className="accent-[#c9a469] w-[15px] h-[15px]" checked={back} onChange={(e) => setBack(e.target.checked)} /> I will come back to Bangalore (round trip)
              </label>
            ) : <span />}
            {!ready && <span className="text-[#b8c4bd]">{hint}</span>}
          </div>
        </div>
      </Wrap>

      {open && (
        <div className="fixed inset-0 z-[90] grid place-items-center p-[16px]" role="dialog" aria-modal="true" aria-label="Estimated fare">
          <div className="absolute inset-0 bg-black/55" onClick={() => setOpen(false)} />
          <div className="relative bg-white w-[720px] max-w-full max-h-[90vh] overflow-auto p-[26px] max-sm:p-[18px]">
            <div className="flex items-start justify-between gap-[12px] mb-[6px]">
              <div>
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
                  {priced.length > 0 && <p className="text-[13px] m-0 mt-[10px] mb-[14px]">From <b className="text-[30px] text-[#10231e] font-['Playfair_Display',serif] mx-[2px]">{inr(priced[0].total)}</b> {tab === "outstation" && back ? "for the round trip" : "one way"}</p>}
                  <div className="grid grid-cols-2 gap-[10px] max-sm:grid-cols-1">
                    {options.slice(0, 8).map((o) => (
                      <div key={o.vehicle_id} className="bg-[#f7f5ef] px-[14px] py-[11px] flex justify-between items-center gap-[10px] text-[13px]">
                        <span><b>{o.name}</b><span className="block text-[11px] text-[#67716c]">{o.seats} seats</span></span>
                        <b>{o.total != null ? inr(o.total) : <span className="text-[12px] font-normal text-[#9a6a14]">Price on request</span>}</b>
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
        </div>
      )}
    </section>
  );
}
