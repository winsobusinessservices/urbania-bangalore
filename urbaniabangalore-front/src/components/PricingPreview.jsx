import { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { api } from "../lib/api";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const errMsg = (e) =>
  e.response?.data?.errors?.map((x) => `${x.field}: ${x.message}`).join(", ") || e.response?.data?.message || e.message;
const inputCls = "w-full border border-[#d8d5cc] bg-white px-[10px] py-[10px] text-[14px] outline-none focus:border-[#10231e]";

const SERVICE_OPTIONS = [
  ["airport", "Airport transfer"],
  ["local", "Hourly rental in the city"],
  ["outstation", "Trip out of the city"],
  ["wedding", "Wedding or event"],
  ["corporate", "Company travel (single trip or several days)"],
];

function Field({ label, hint, children }) {
  return (
    <label className="block text-[12px] text-[#10231e]">
      {label}
      <div className="mt-[6px]">{children}</div>
      {hint && <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">{hint}</span>}
    </label>
  );
}

// Shows exactly what a customer would be charged. The price is worked out by the server, with the same
// code customers get — this page only collects the numbers and shows the answer.
export function PricingPreview() {
  const [vehicles, setVehicles] = useState([]);
  const [packages, setPackages] = useState([]);
  const [f, setF] = useState({
    service: "airport", vehicle_id: "", km: "52", days: "1", trip_type: "one_way", airport_direction: "pickup",
    local_package_id: "", extra_km: "", extra_hours: "", waiting_hours: "", decoration_level: "none", date: "", start_time: "",
  });
  const [out, setOut] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    Promise.all([api.get("/api/admin/pricing/tariffs"), api.get("/api/admin/pricing/local-packages")])
      .then(([t, l]) => {
        const vs = t.data.data.vehicles.filter((v) => v.is_active);
        const ps = l.data.data.filter((p) => p.is_active);
        setVehicles(vs);
        setPackages(ps);
        setF((x) => ({ ...x, vehicle_id: vs[0]?.id ?? "", local_package_id: ps[1]?.id ?? ps[0]?.id ?? "" }));
      })
      .catch((e) => setErr(errMsg(e)));
  }, []);

  const body = () => {
    const n = (v) => (v === "" || v == null ? undefined : Number(v));
    const b = { service: f.service, vehicle_id: Number(f.vehicle_id) };
    if (f.date) b.date = f.date;
    if (f.service === "local") {
      b.local_package_id = Number(f.local_package_id);
      b.extra_km = n(f.extra_km);
      b.extra_hours = n(f.extra_hours);
      return b;
    }
    b.km = n(f.km) ?? 0;
    b.days = Math.max(1, Math.floor(Number(f.days) || 1));
    if (f.service === "airport") { b.airport_direction = f.airport_direction; if (f.start_time) b.start_time = f.start_time; b.waiting_hours = n(f.waiting_hours); }
    if (f.service === "outstation") { b.trip_type = f.trip_type; b.waiting_hours = n(f.waiting_hours); }
    if (f.service === "wedding") b.decoration_level = f.decoration_level;
    return b;
  };

  useEffect(() => {
    if (!f.vehicle_id) return undefined;
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await api.post("/api/admin/pricing/preview", body());
        if (mine === seq.current) { setOut(r.data.data.estimate.vehicles[0]); setErr(""); }
      } catch (e) {
        if (mine === seq.current) { setOut(null); setErr(errMsg(e)); }
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  const svc = f.service;
  const lines = (out?.lines || []).filter((l) => l.code !== "quote");
  return (
    <div className="grid grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-[24px] max-lg:grid-cols-1">
      <div className="bg-white border border-[#e7e3d9] p-[20px] flex flex-col gap-[16px]">
        <b className="text-[14px]">The trip</b>
        <Field label="Service">
          <select className={inputCls} value={svc} onChange={(e) => set("service", e.target.value)}>{SERVICE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Vehicle">
          <select className={inputCls} value={f.vehicle_id} onChange={(e) => set("vehicle_id", e.target.value)}>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
        </Field>
        {svc === "airport" && (
          <>
            <Field label="Which way?"><select className={inputCls} value={f.airport_direction} onChange={(e) => set("airport_direction", e.target.value)}><option value="pickup">From the airport (pickup)</option><option value="drop">To the airport (drop)</option></select></Field>
            <Field label="Road distance (km)" hint="Typed in by you here. Customers get it from the map. Example: 52"><input className={inputCls} type="number" min="0" value={f.km} onChange={(e) => set("km", e.target.value)} placeholder="e.g. 52" /></Field>
            <Field label="Pickup time (optional)" hint="Late-night trips can have an extra charge."><input className={inputCls} type="time" value={f.start_time} onChange={(e) => set("start_time", e.target.value)} /></Field>
            <Field label="Extra waiting (hours, optional)"><input className={inputCls} type="number" min="0" step="0.5" value={f.waiting_hours} onChange={(e) => set("waiting_hours", e.target.value)} placeholder="e.g. 1" /></Field>
          </>
        )}
        {svc === "local" && (
          <>
            <Field label="Package"><select className={inputCls} value={f.local_package_id} onChange={(e) => set("local_package_id", e.target.value)}>{packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Kilometres over the package(Extra KM)" hint="0 if the customer stays within the package. Example: 15"><input className={inputCls} type="number" min="0" value={f.extra_km} onChange={(e) => set("extra_km", e.target.value)} placeholder="e.g. 15" /></Field>
            <Field label="Hours over the package" hint="Example: 1"><input className={inputCls} type="number" min="0" step="0.5" value={f.extra_hours} onChange={(e) => set("extra_hours", e.target.value)} placeholder="e.g. 1" /></Field>
          </>
        )}
        {(svc === "outstation" || svc === "corporate") && (
          <>
            {svc === "outstation" && <Field label="Type of trip"><select className={inputCls} value={f.trip_type} onChange={(e) => set("trip_type", e.target.value)}><option value="one_way">One-way</option><option value="round_trip">Round trip</option></select></Field>}
            <Field label="Number of days" hint={svc === "corporate" ? "1 day = a single pick-up or drop. More days are charged per km." : undefined}><input className={inputCls} type="number" min="1" max="30" value={f.days} onChange={(e) => set("days", e.target.value)} placeholder="e.g. 3" /></Field>
            <Field label="Total distance for the whole trip (km)" hint={svc === "outstation" ? "For a round trip, include the way back. Example: 750" : "Example: 25"}><input className={inputCls} type="number" min="0" value={f.km} onChange={(e) => set("km", e.target.value)} placeholder="e.g. 750" /></Field>
            {svc === "outstation" && <Field label="Extra waiting (hours, optional)"><input className={inputCls} type="number" min="0" step="0.5" value={f.waiting_hours} onChange={(e) => set("waiting_hours", e.target.value)} placeholder="e.g. 2" /></Field>}
          </>
        )}
        {svc === "wedding" && (
          <>
            <Field label="Number of days"><input className={inputCls} type="number" min="1" max="30" value={f.days} onChange={(e) => set("days", e.target.value)} placeholder="e.g. 2" /></Field>
            <Field label="Vehicle decoration"><select className={inputCls} value={f.decoration_level} onChange={(e) => set("decoration_level", e.target.value)}><option value="none">No decoration</option><option value="basic">Basic decoration</option><option value="premium">Premium decoration</option><option value="custom">Custom decoration</option></select></Field>
          </>
        )}
        <Field label="Travel date (optional)" hint="Only matters if you have extra charges for busy days. Left empty, a date a week from now is used."><input className={inputCls} type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></Field>
      </div>

      <div>
        <div className="bg-white border border-[#e7e3d9] p-[20px]">
          <div className="flex items-center justify-between mb-[12px]">
            <b className="text-[14px]">What the customer will see</b>
            {busy && <span className="text-[11px] text-[#8a8f8b]">Working it out…</span>}
          </div>
          {err && <p className="flex gap-[8px] text-[13px] text-[#b94c45] bg-[#fdf0f0] p-[12px] m-0"><AlertTriangle size={16} className="shrink-0" /> {err}</p>}
          {!err && out?.customQuote && (
            <div className="bg-[#fdf1dc] p-[16px]">
              <b className="block text-[15px] text-[#6b4a0b] mb-[6px]">Quotation required</b>
              <p className="text-[13px] text-[#6b4a0b] m-0 leading-[1.6]">{out.lines?.[0]?.label && out.lines[0].label !== "Price will be confirmed in your quotation" ? `${out.lines[0].label}. ` : ""}No price is set for this vehicle and service, so the customer is told a quotation will follow. Set a price under Pricing to change this.</p>
            </div>
          )}
          {!err && out && !out.customQuote && (
            <>
              <table className="w-full border-collapse">
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={i} className="border-b border-[#f1eee6]"><td className="py-[10px] text-[13px] text-[#33403b] pr-[12px]">{l.label}</td><td className="py-[10px] text-[13px] text-right whitespace-nowrap">{inr(l.amount)}</td></tr>
                  ))}
                  {Number(out.gstPercent) > 0 && (
                    <>
                      <tr className="border-b border-[#f1eee6]"><td className="py-[10px] text-[13px] text-[#67716c]">Price before GST</td><td className="py-[10px] text-[13px] text-right text-[#67716c]">{inr(out.subtotal)}</td></tr>
                      <tr className="border-b border-[#f1eee6]"><td className="py-[10px] text-[13px] text-[#33403b]">GST ({out.gstPercent}%)</td><td className="py-[10px] text-[13px] text-right">{inr(out.gst)}</td></tr>
                    </>
                  )}
                </tbody>
              </table>
              <div className="flex items-end justify-between mt-[16px] pt-[14px] border-t-2 border-[#10231e]">
                <span className="text-[13px] text-[#67716c]">Customer pays{Number(out.gstPercent) > 0 ? " (including GST)" : ""}</span>
                <b className="text-[30px] text-[#10231e] font-['Playfair_Display',serif]">{inr(out.total)}</b>
              </div>
              {out.note && <p className="text-[12px] text-[#67716c] leading-[1.6] mt-[14px] mb-0">{out.note}</p>}
              {out.payableAtActuals?.length > 0 && <p className="text-[12px] text-[#67716c] leading-[1.6] mt-[8px] mb-0"><b>Not in this price, paid at the real cost:</b> {out.payableAtActuals.join(", ")}.</p>}
              {out.includedInPrice?.length > 0 && <p className="text-[12px] text-[#23704a] leading-[1.6] mt-[8px] mb-0"><b>Already included:</b> {out.includedInPrice.join(", ")}.</p>}
            </>
          )}
          {!err && !out && !busy && <p className="text-[13px] text-[#67716c] m-0">Choose a vehicle to see its price.</p>}
        </div>
        <p className="text-[12px] text-[#67716c] leading-[1.6] mt-[12px] mb-0">This is calculated by the same system customers use, with the distance typed in by you instead of taken from the map. Nothing is saved.</p>
      </div>
    </div>
  );
}
