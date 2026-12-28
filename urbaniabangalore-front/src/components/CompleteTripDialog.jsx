import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, apiError } from "../lib/api";
import { inr } from "../lib/bookingStatus";
import { Dialog, inputCls } from "./adminBookingUi";
import { linkCls } from "./BookingMoney";

const QUICK = ["Toll charges", "Parking charges", "Night halt charge", "Waiting charges"];

/** Complete the trip: enter what was really used, see the working, confirm. Nothing is saved until the last button. */
export function CompleteTripDialog({ b, busy, onConfirm, onCancel }) {
  const inv = b.invoice;
  const cfg = b.usage_config;
  const [km, setKm] = useState("");
  const [hrs, setHrs] = useState("");
  const [calc, setCalc] = useState(null);
  const [err, setErr] = useState("");
  const [lines, setLines] = useState((inv?.adjustments || []).filter(() => !cfg).map((l) => ({ label: l.label, amount: String(l.amount) })));
  const original = Number(inv?.original_total ?? inv?.total ?? 0);

  // the working is shown as you type; this only calculates, it never saves
  useEffect(() => {
    if (!cfg || km === "" || hrs === "" || Number(km) < 0 || Number(hrs) < 0) { setCalc(null); setErr(""); return undefined; }
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = (await api.post(`/api/admin/bookings/${b.id}/actual-usage`, { actual_km: Number(km), actual_hours: Number(hrs) })).data.data;
        if (live) { setCalc(r); setErr(""); }
      } catch (e) {
        if (live) { setCalc(null); setErr(apiError(e)); }
      }
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [km, hrs, cfg, b.id]);

  const manual = lines.filter((l) => l.label.trim() && Number(l.amount));
  const usageTotal = calc ? calc.lines.reduce((t, l) => t + l.amount, 0) : 0;
  const extra = usageTotal + manual.reduce((t, l) => t + Number(l.amount), 0);
  const sub = Number(inv?.original_subtotal ?? original) + extra;
  const total = +(sub * (1 + Number(inv?.gst_percent || 0) / 100)).toFixed(2);
  const needUsage = !!cfg && (km === "" || hrs === "") && (km !== "" || hrs !== "");
  const bad = needUsage || (cfg && !!err) || !(total > 0);

  return (
    <Dialog title="Complete the trip" width={560} confirmLabel={extra ? "Confirm charges and complete trip" : "Complete trip"} busy={busy} disabled={bad}
      onCancel={onCancel}
      onConfirm={() => onConfirm({ actual_km: cfg && km !== "" ? Number(km) : undefined, actual_hours: cfg && hrs !== "" ? Number(hrs) : undefined, extras: manual.map((l) => ({ label: l.label.trim(), amount: Number(l.amount) })) })}>
      {cfg && (
        <div className="mb-[14px]">
          <p className="m-0 mb-[8px]">Booked package: <b>{cfg.hours} hours</b> and <b>{Number(cfg.included_km)} km</b> included. We charge only what goes beyond that.</p>
          <div className="flex gap-[10px] flex-wrap">
            <label className="text-[12px] font-semibold">Kilometres driven<input className={`${inputCls} mt-[4px] block !w-[140px]`} type="number" min="0" step="any" value={km} onChange={(e) => setKm(e.target.value)} placeholder="e.g. 380" /></label>
            <label className="text-[12px] font-semibold">Hours used<input className={`${inputCls} mt-[4px] block !w-[140px]`} type="number" min="0" step="any" value={hrs} onChange={(e) => setHrs(e.target.value)} placeholder="e.g. 10" /></label>
          </div>
          {err && <p className="text-[12px] text-[#b94c45] mt-[8px] mb-0">{err}</p>}
          {calc && (
            <div className="bg-[#f7f5ef] p-[12px] mt-[10px] text-[12.5px] leading-[1.7]">
              <div>Included distance: {calc.included_km} km · Actual: {calc.actual_km} km → Extra: <b>{calc.extra_km} km</b>{calc.extra_km > 0 && calc.kmRate > 0 ? <> × ₹{calc.kmRate} = <b>{inr(calc.extra_km * calc.kmRate)}</b></> : ""}</div>
              <div>Included time: {calc.included_hours} hours · Actual: {calc.actual_hours} hours → Extra: <b>{calc.extra_hours} hour(s)</b>{calc.extra_hours > 0 && calc.hrRate > 0 ? <> × ₹{calc.hrRate} = <b>{inr(calc.extra_hours * calc.hrRate)}</b></> : ""}</div>
              {calc.warnings.map((w) => <div key={w} className="text-[#9a6a14]">{w} Add it below by hand.</div>)}
              {!calc.lines.length && !calc.warnings.length && <div className="text-[#23704a]">The trip stayed within the package. Nothing extra to charge.</div>}
            </div>
          )}
        </div>
      )}
      <div className="mb-[8px] font-semibold text-[#10231e]">{cfg ? "Any other charges?" : "Any extra charges? (extra km, tolls, waiting…)"}</div>
      {lines.map((l, i) => (
        <div key={i} className="flex gap-[8px] mb-[6px]">
          <input className={inputCls} placeholder="What is it for? e.g. Extra distance: 40 km × ₹25" value={l.label} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <input className={`${inputCls} !w-[110px]`} type="number" placeholder="₹" value={l.amount} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
          <button type="button" className="border-0 bg-transparent text-[#b94c45] cursor-pointer" aria-label="Remove" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
        </div>
      ))}
      <div className="flex gap-[14px] flex-wrap items-center mb-[14px]">
        <button type="button" className={linkCls} onClick={() => setLines([...lines, { label: "", amount: "" }])}><Plus size={13} /> Add a charge</button>
        {QUICK.map((q) => <button key={q} type="button" className={`${linkCls} !text-[#67716c]`} onClick={() => setLines([...lines, { label: q, amount: "" }])}>{q}</button>)}
      </div>
      <div className="border-t border-[#ece9e0] pt-[12px] grid gap-[3px] text-[13px]">
        <div className="flex justify-between"><span>Original booking price</span><b>{inr(original)}</b></div>
        <div className="flex justify-between"><span>Extra charges</span><b>{inr(extra)}</b></div>
        {Number(inv?.gst_percent) > 0 && <div className="flex justify-between"><span>GST ({Number(inv.gst_percent)}%)</span><span>{inr(total - sub)}</span></div>}
        <div className="flex justify-between text-[16px] text-[#10231e] pt-[6px] mt-[3px] border-t border-[#ece9e0]"><b>Final invoice amount</b><b>{inr(total)}</b></div>
      </div>
      <p className="text-[12px] text-[#67716c] mt-[12px] mb-0 leading-[1.6]">{extra ? "This confirms the extra charges as yours. The customer is sent a message asking them to approve; their approval is recorded separately." : "No extra charges. The final invoice will match the booking price."} The final invoice is created now and then locked.</p>
    </Dialog>
  );
}
