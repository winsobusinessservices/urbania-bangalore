import { useEffect, useState } from "react";
import { Calculator } from "lucide-react";
import { api } from "../lib/api";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const input = "w-full border border-[#d8d5cc] bg-[#fbfaf7] px-[8px] py-[8px] text-[13px] outline-none focus:border-[#c9a469]";
const btn = "inline-flex items-center gap-[7px] bg-[#10231e] border border-[#10231e] text-white px-[16px] py-[10px] text-[13px] font-medium cursor-pointer disabled:opacity-50";
const btnLight = "inline-flex items-center gap-[7px] bg-[#edf2ee] border-0 text-[#10231e] px-[14px] py-[10px] text-[12px] cursor-pointer disabled:opacity-50";

/** Works out a corporate monthly-contract price from the costs set in Pricing → Corporate Pricing.
 *  The admin never calculates anything by hand. `onUse(lines)` puts the result into a quotation. */
export function ContractCalculator({ initial = {}, onUse, title = "Contract price calculator" }) {
  const [vehicles, setVehicles] = useState(null);
  const [f, setF] = useState({ vehicle_id: initial.vehicle_id ? String(initial.vehicle_id) : "", vehicles: String(initial.vehicles ?? 1), working_days: String(initial.working_days ?? 22), daily_km: initial.daily_km != null ? String(initial.daily_km) : "", months: String(initial.months ?? 12), overtime_hours: "", extra_km: "" });
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/api/admin/pricing/corporate-costs").then((r) => {
      const list = r.data.data.filter((v) => v.cost && v.cost.is_active);
      setVehicles(list);
      setF((cur) => (cur.vehicle_id || !list.length ? cur : { ...cur, vehicle_id: String(list[0].id) }));
    }).catch(() => setVehicles([]));
  }, []);

  const run = async () => {
    setBusy(true);
    setErr("");
    setRes(null);
    try {
      const r = await api.post("/api/admin/pricing/corporate/calculate", {
        vehicle_id: Number(f.vehicle_id), vehicles: Number(f.vehicles), working_days: Number(f.working_days), daily_km: Number(f.daily_km),
        months: Number(f.months), overtime_hours: Number(f.overtime_hours || 0), extra_km: Number(f.extra_km || 0),
      });
      setRes(r.data.data);
    } catch (e) {
      setErr(e.response?.data?.errors?.map((x) => `${x.field}: ${x.message}`).join(", ") || e.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ready = f.vehicle_id && Number(f.vehicles) >= 1 && Number(f.working_days) >= 1 && f.daily_km !== "" && Number(f.months) >= 1;

  if (!vehicles) return <p className="text-[12px] text-[#67716c]">Loading…</p>;
  return (
    <div className="bg-white border border-[#e7e3d9] p-[18px] mb-[16px]">
      <b className="flex items-center gap-[8px] text-[14px] mb-[4px]"><Calculator size={16} className="text-[#b48648]" /> {title}</b>
      {!vehicles.length ? (
        <p className="text-[12px] text-[#9a6a14] bg-[#fdf1dc] p-[10px] m-0">No vehicle has contract costs yet. Set them in <b>Pricing → Corporate Pricing</b> first, then this calculator will work out the price for you.</p>
      ) : (
        <>
          <p className="text-[12px] text-[#67716c] mt-0 mb-[12px] leading-[1.6]">Enter the contract details. The price is worked out from the costs you set for each vehicle: running cost per km, driver cost, other monthly costs and your margin.</p>
          <div className="grid grid-cols-3 gap-[14px] max-md:grid-cols-2 max-sm:grid-cols-1">
            <label className="text-[12px] text-[#10231e]">Vehicle<select className={`${input} mt-[6px]`} value={f.vehicle_id} onChange={set("vehicle_id")}>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
            <label className="text-[12px] text-[#10231e]">Number of vehicles<input type="number" min="1" className={`${input} mt-[6px]`} value={f.vehicles} onChange={set("vehicles")} /></label>
            <label className="text-[12px] text-[#10231e]">Working days in a month<input type="number" min="1" max="31" className={`${input} mt-[6px]`} value={f.working_days} onChange={set("working_days")} /></label>
            <label className="text-[12px] text-[#10231e]">Km each working day<input type="number" min="0" className={`${input} mt-[6px]`} value={f.daily_km} onChange={set("daily_km")} placeholder="Pick-up and drop, both ways" /></label>
            <label className="text-[12px] text-[#10231e]">Contract length (months)<input type="number" min="1" max="60" className={`${input} mt-[6px]`} value={f.months} onChange={set("months")} /></label>
            <label className="text-[12px] text-[#10231e]">Overtime hours each month (optional)<input type="number" min="0" className={`${input} mt-[6px]`} value={f.overtime_hours} onChange={set("overtime_hours")} /></label>
            <label className="text-[12px] text-[#10231e]">Extra km each month (optional)<input type="number" min="0" className={`${input} mt-[6px]`} value={f.extra_km} onChange={set("extra_km")} /></label>
          </div>
          <div className="mt-[14px]"><button type="button" className={btn} disabled={!ready || busy} onClick={run}>{busy ? "Working it out…" : "Work out the price"}</button></div>
          {err && <p className="text-[12px] text-[#b94c45] mt-[10px] mb-0">{err}</p>}
          {res && (
            <div className="mt-[14px] border border-[#d6ead9] bg-[#f3faf5] p-[14px]">
              <div className="grid grid-cols-2 gap-x-[24px] gap-y-[4px] text-[13px] max-sm:grid-cols-1">
                <span>Km in a month: <b>{res.monthlyKm}</b></span><span>Running cost: <b>{inr(res.perVehicleMonthly.kmCost)}</b> per vehicle</span>
                <span>Driver: <b>{inr(res.perVehicleMonthly.driver)}</b> per vehicle</span><span>Other costs: <b>{inr(res.perVehicleMonthly.other)}</b> per vehicle</span>
                <span>Margin: <b>{inr(res.perVehicleMonthly.margin)}</b> per vehicle</span>
                {res.perVehicleMonthly.overtime > 0 && <span>Overtime: <b>{inr(res.perVehicleMonthly.overtime)}</b> per vehicle</span>}
                {res.perVehicleMonthly.extraKm > 0 && <span>Extra km: <b>{inr(res.perVehicleMonthly.extraKm)}</b> per vehicle</span>}
              </div>
              <div className="flex justify-between items-end mt-[12px] pt-[10px] border-t border-[#d6ead9] flex-wrap gap-[8px]">
                <span className="text-[13px]">Each month: <b>{inr(res.monthly)}</b> · {res.months} month{res.months > 1 ? "s" : ""}</span>
                <span className="text-right"><span className="block text-[11px] text-[#67716c]">Contract total{res.gst > 0 ? ` (incl. GST ${res.gstPercent}%)` : ""}</span><b className="text-[20px]">{inr(res.total)}</b></span>
              </div>
              {onUse && <button type="button" className={`${btnLight} mt-[12px]`} onClick={() => onUse(res.lines)}>Use this price in the quotation</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
