import { useCallback, useEffect, useState } from "react";
import { Check, Plane, Building2, Save, Trash2, Plus, Pencil, X, Clock, Route, Heart, Receipt, ArrowLeft, ChevronRight, CheckCircle2, AlertTriangle, Calculator } from "lucide-react";
import { api } from "../lib/api";
import { ContractCalculator } from "./CorporateContractCalc";
import { PricingGrid } from "./PricingGrid";
import { PricingPreview } from "./PricingPreview";
import { LocalExtras, OnewayReturnPanel, ChangeHistory } from "./PricingExtras";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const errMsg = (e) =>
  e.response?.data?.errors?.map((x) => `${x.field}: ${x.message}`).join(", ") ||
  e.response?.data?.message ||
  e.message;

const inputCls = "w-full border border-[#d8d5cc] bg-[#fbfaf7] px-[8px] py-[8px] text-[13px] outline-none focus:border-[#c9a469]";
const btnDark = "inline-flex items-center gap-[7px] bg-[#10231e] border border-[#10231e] text-white px-[16px] py-[10px] text-[13px] font-medium cursor-pointer disabled:opacity-50";
const btnLight = "inline-flex items-center gap-[7px] bg-[#edf2ee] border-0 text-[#10231e] px-[12px] py-[9px] text-[12px] cursor-pointer disabled:opacity-50";
const btnDanger = "inline-flex items-center gap-[7px] bg-[#fdf0f0] border-0 text-[#b94c45] px-[12px] py-[9px] text-[12px] cursor-pointer disabled:opacity-50";

function Toast({ msg }) {
  if (!msg) return null;
  return <div className={`fixed top-[16px] left-1/2 -translate-x-1/2 z-[300] w-max px-[18px] py-[11px] text-[13px] text-white shadow-lg max-w-[92vw] break-words ${msg.type === "error" ? "bg-[#b94c45]" : "bg-[#2e7d57]"}`}>{msg.text}</div>;
}


/* ---------- small shared pieces: every pricing screen uses the same card ---------- */
const TONES = { live: "bg-[#e1f3e8] text-[#23704a]", wait: "bg-[#fdf1dc] text-[#9a6a14]", off: "bg-[#eee] text-[#555]" };
const Chip = ({ tone, children }) => <span className={`px-[10px] py-[4px] text-[11px] font-medium ${TONES[tone]}`}>{children}</span>;
const Hint = ({ children }) => <span className="block text-[11px] text-[#67716c] mt-[3px]">{children}</span>;
const Note = ({ children }) => <p className="text-[12px] text-[#6b4a0b] bg-[#fdf1dc] px-[12px] py-[8px] mt-[12px] mb-0 leading-[1.6]">{children}</p>;

function Panel({ title, chip, summary, editing, onEdit, editLabel = "Edit", children }) {
  return (
    <div className="bg-white border border-[#e7e3d9] mb-[16px]">
      <div className="p-[20px] flex items-start justify-between gap-[14px] flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-[10px] flex-wrap">
            <h2 className="text-[17px] m-0">{title}</h2>
            {chip}
          </div>
          {summary}
        </div>
        {!editing && onEdit && <button type="button" className={btnDark} onClick={onEdit}><Pencil size={14} /> {editLabel}</button>}
      </div>
      {editing && <div className="border-t border-[#f0ede4] bg-[#fbfaf7] p-[20px]">{children}</div>}
    </div>
  );
}

function SaveBar({ onCancel, onSave, busy, saveLabel = "Save", left }) {
  return (
    <div className="flex items-center justify-between gap-[12px] flex-wrap mt-[16px]">
      <div>{left}</div>
      <div className="flex gap-[8px]">
        <button type="button" className={btnLight} onClick={onCancel}><X size={14} /> Cancel</button>
        <button type="button" className={btnDark} disabled={busy} onClick={onSave}><Save size={14} /> {busy ? "Saving…" : saveLabel}</button>
      </div>
    </div>
  );
}

function NumberField({ label, hint, value, onChange, width }) {
  return (
    <label className="text-[12px] text-[#10231e] leading-[1.4]">
      {label}
      <input type="number" min="0" step="any" className={`${inputCls} mt-[6px] ${width || ""}`} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      {hint && <Hint>{hint}</Hint>}
    </label>
  );
}

function FieldGrid({ fields, v, setV }) {
  const main = fields.filter((f) => !f.adv), adv = fields.filter((f) => f.adv);
  const cell = (f) => <NumberField key={f.key} label={f.q} hint={f.ex} value={v[f.key]} onChange={(x) => setV({ ...v, [f.key]: x })} />;
  const filled = adv.some((f) => v[f.key] !== "" && v[f.key] != null && Number(v[f.key]) > (f.key === "min_billing_days" ? 1 : 0));
  return (
    <>
      <div className="grid grid-cols-3 gap-[16px] max-lg:grid-cols-2 max-sm:grid-cols-1">{main.map(cell)}</div>
      {adv.length > 0 && (
        <details className="mt-[16px]" open={filled}>
          <summary className="cursor-pointer text-[12px] font-medium text-[#10231e] select-none">Advanced settings <span className="font-normal text-[#67716c]">(you can usually leave these)</span></summary>
          <div className="grid grid-cols-3 gap-[16px] mt-[14px] max-lg:grid-cols-2 max-sm:grid-cols-1">{adv.map(cell)}</div>
        </details>
      )}
    </>
  );
}
const SWITCH_OFF = "Customers will stop seeing this price and will get a quotation instead. Switch it off?";

const isNeg = (...vals) => vals.some((x) => x !== "" && x != null && (!Number.isFinite(Number(x)) || Number(x) < 0));

/* ---------- shared per-km prices (one price for a group of vehicles) ---------- */
const CAT_FIELDS = [
  { key: "per_km_rate", q: "Price for each kilometre (₹)", ex: "Example: 25" },
  { key: "min_km_per_day", q: "Minimum km charged for each day", ex: "Example: 300. A 1-day trip is charged at least this many km" },
  { key: "driver_allowance_per_day", q: "Driver allowance for each day (₹)", ex: "Example: 500" },
  { key: "extra_km_rate", adv: true, q: "Price for each extra km (₹) — optional", ex: "Leave empty to use the price for each kilometre" },
  { key: "night_allowance", adv: true, q: "Night halt charge for each night (₹) — optional", ex: "Leave empty if you do not charge for night halts" },
  { key: "min_billing_days", adv: true, q: "Minimum days to charge", ex: "Example: 1" },
];

function CategoryCard({ cat, notify, onSaved }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState({});
  const [live, setLive] = useState(!!cat.is_active);
  const [busy, setBusy] = useState(false);
  const open = () => {
    setV(Object.fromEntries(CAT_FIELDS.map((f) => [f.key, Number(cat[f.key]) === 0 && ["extra_km_rate", "night_allowance"].includes(f.key) ? "" : String(Number(cat[f.key]))])));
    setLive(!!cat.is_active);
    setEdit(true);
  };
  const save = async () => {
    const body = { is_active: live };
    for (const f of CAT_FIELDS) body[f.key] = Number(v[f.key] || 0);
    if (CAT_FIELDS.some((f) => !Number.isFinite(body[f.key]) || body[f.key] < 0)) return notify("Prices and kilometres cannot be negative.", "error");
    if (!(body.per_km_rate > 0)) return notify("Enter the price for each kilometre.", "error");
    body.min_km_per_day = Math.round(body.min_km_per_day);
    body.min_billing_days = Math.max(1, Math.round(body.min_billing_days || 1));
    if (cat.is_active && !live && !confirm(SWITCH_OFF)) return;
    setBusy(true);
    try {
      await api.put(`/api/admin/pricing/categories/${cat.id}`, body);
      notify(`${cat.name}: saved. ${cat.vehicles.length} vehicle(s) now use this price.`);
      setEdit(false);
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const status = !cat.approved_at ? ["Waiting for your approval", "bg-[#fdf1dc] text-[#9a6a14]"] : !cat.is_active ? ["Hidden from customers", "bg-[#eee] text-[#555]"] : ["Live", "bg-[#e1f3e8] text-[#23704a]"];
  return (
    <div className="bg-white border border-[#e7e3d9] mb-[16px]">
      <div className="p-[20px] flex items-start justify-between gap-[14px] flex-wrap">
        <div>
          <div className="flex items-center gap-[10px] flex-wrap">
            <h2 className="text-[17px] m-0">{cat.name}</h2>
            <span className={`px-[10px] py-[4px] text-[11px] font-medium ${status[1]}`}>{status[0]}</span>
          </div>
          <p className="font-['Playfair_Display',serif] text-[32px] m-0 mt-[6px] text-[#10231e]">{inr(cat.per_km_rate)}<span className="text-[14px] text-[#67716c] font-sans"> per km</span></p>
          <p className="text-[12px] text-[#67716c] m-0 mt-[4px] leading-[1.7]">
            At least {Number(cat.min_km_per_day)} km charged each day · Driver {inr(cat.driver_allowance_per_day)} each day
            {Number(cat.extra_km_rate) > 0 ? ` · Extra km ${inr(cat.extra_km_rate)}` : ""}
            {Number(cat.night_allowance) > 0 ? ` · Night halt ${inr(cat.night_allowance)}` : ""}
            {Number(cat.min_billing_days) > 1 ? ` · Minimum ${cat.min_billing_days} days` : ""}
          </p>
        </div>
        {!edit && <button type="button" className={btnDark} onClick={open}><Pencil size={14} /> Edit pricing</button>}
      </div>
      <div className="px-[20px] pb-[18px]">
        <b className="block text-[11px] tracking-[1px] text-[#67716c] mb-[8px]">VEHICLES USING THIS PRICE ({cat.vehicles.length})</b>
        {cat.vehicles.length ? (
          <div className="flex gap-[8px] flex-wrap">
            {cat.vehicles.map((x) => <span key={x.id} className={`text-[12px] px-[10px] py-[6px] ${x.is_active ? "bg-[#edf2ee]" : "bg-[#eee] text-[#888]"}`}>{x.name}</span>)}
          </div>
        ) : <p className="text-[12px] text-[#67716c] m-0">No vehicle yet. Choose this category when you add or edit a vehicle.</p>}
      </div>
      {edit && (
        <div className="border-t border-[#f0ede4] bg-[#fbfaf7] p-[20px]">
          <FieldGrid fields={CAT_FIELDS} v={v} setV={setV} />
          <p className="text-[12px] text-[#67716c] leading-[1.6] mt-[14px] mb-0">The customer pays for whichever is more: the real route km, or the minimum km × the number of days. That is charged at the price above, plus the driver allowance for each day. Tolls, parking, permits and entry tickets are paid at actuals.</p>
          <p className="text-[12px] text-[#6b4a0b] bg-[#fdf1dc] px-[12px] py-[8px] mt-[12px] mb-0">Saving changes the price for all {cat.vehicles.length} vehicle(s) above, from the next quotation. Bookings and quotations already made keep their price.</p>
          <div className="flex items-center justify-between gap-[12px] flex-wrap mt-[16px]">
            <label className="flex items-center gap-[8px] text-[13px] cursor-pointer select-none">
              <input type="checkbox" className="accent-[#10231e] w-[16px] h-[16px]" checked={live} onChange={(e) => setLive(e.target.checked)} />
              Show this price to customers
            </label>
            <div className="flex gap-[8px]">
              <button type="button" className={btnLight} onClick={() => setEdit(false)}><X size={14} /> Cancel</button>
              <button type="button" className={btnDark} disabled={busy} onClick={save}><Save size={14} /> {busy ? "Saving…" : "Save pricing"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CategoryPrices({ notify }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try {
      setData((await api.get("/api/admin/pricing/categories")).data.data);
      setErr("");
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  if (err) return <p className="text-[#b94c45] text-[13px]">{err}</p>;
  if (!data) return <p className="text-[#67716c] text-[13px]">Loading…</p>;
  const approveAll = async () => {
    try {
      const r = await api.post("/api/admin/pricing/approve", {});
      notify(`${r.data.data.approved} price(s) approved`);
      await load();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };
  return (
    <>
      <p className="text-[13px] text-[#33403b] leading-[1.6] mt-0 mb-[16px] max-w-[760px]">
        One price for each group of vehicles. It is used for <b>outstation tours and multi-day corporate trips</b>. Change a price once and every vehicle in the group follows. Airport transfers and local rental have their own tabs.
      </p>
      {data.pending > 0 && (
        <div className="bg-[#fdf1dc] border border-[#f0d9a8] p-[16px] mb-[18px] flex items-center justify-between gap-[14px] flex-wrap">
          <div className="text-[13px] text-[#6b4a0b] leading-[1.5]"><b>{data.pending} price{data.pending > 1 ? "s are" : " is"} waiting for your approval.</b> Customers do not see {data.pending > 1 ? "them" : "it"} yet.</div>
          <button className={btnDark} onClick={approveAll}><Check size={14} /> Approve</button>
        </div>
      )}
      {data.unassigned.length > 0 && (
        <p className="text-[12px] text-[#6b4a0b] bg-[#fdf1dc] px-[12px] py-[10px] mb-[16px]">
          These vehicles have no pricing category, so customers get a quotation instead of a price: <b>{data.unassigned.map((x) => x.name).join(", ")}</b>. Choose a category for them under Vehicles.
        </p>
      )}
      {data.categories.map((c) => <CategoryCard key={`${c.id}-${c.updated_at}`} cat={c} notify={notify} onSaved={load} />)}
    </>
  );
}


/* ---------- airport & corporate transfers: one fixed fare for each pricing category ---------- */
const FARE_TYPES = {
  airport: {
    label: "Airport transfer", icon: Plane,
    blurb: "A fixed fare for one pickup from, or drop at, Kempegowda Airport (KIA). No driver allowance is added.",
    fields: [
      { key: "base_fare", q: "Airport pickup fare — from KIA (₹)", ex: "Example: 2500" },
      { key: "drop_fare", opt: true, q: "Airport drop fare — to KIA (₹) — optional", ex: "Leave empty if the drop fare is the same as the pickup fare" },
      { key: "included_km", q: "Km covered by this fare", ex: "Example: 40" },
      { key: "extra_km_rate", adv: true, q: "Price for each extra km (₹)", ex: "Example: 20. Charged after the km covered" },
      { key: "waiting_charge_per_hour", adv: true, q: "Price for each hour of extra waiting (₹)", ex: "Charged only after the free waiting time" },
      { key: "free_waiting_minutes", opt: true, adv: true, q: "Free waiting time (minutes) — optional", ex: "Leave empty to use the shared airport rule (Taxes & extra charges)" },
    ],
  },
  corporate: {
    label: "Corporate transfer", icon: Building2,
    blurb: "A fixed fare for one corporate trip from A to B. Multi-day trips use the per-km price; half-day and full-day use the Local rental packages.",
    fields: [
      { key: "base_fare", q: "Fixed fare for one transfer (₹)", ex: "Example: 1200" },
      { key: "included_km", q: "Km covered by this fare", ex: "Example: 30" },
      { key: "extra_km_rate", adv: true, q: "Price for each extra km (₹)", ex: "Example: 18" },
    ],
  },
};

function FareRow({ cat, code, notify, onSaved }) {
  const def = FARE_TYPES[code];
  const row = cat.services?.[code];
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState({});
  const [live, setLive] = useState(true);
  const [busy, setBusy] = useState(false);
  const open = () => {
    setV(Object.fromEntries(def.fields.map((f) => [f.key, row && row[f.key] != null && (Number(row[f.key]) > 0 || f.key === "free_waiting_minutes") ? String(Number(row[f.key])) : ""])));
    setLive(row ? !!row.is_active : true);
    setEdit(true);
  };
  const save = async () => {
    const body = { service_code: code, is_active: live };
    for (const f of def.fields) body[f.key] = f.opt && (v[f.key] === "" || v[f.key] == null) ? null : Number(v[f.key] || 0);
    if (isNeg(...Object.values(v))) return notify("Prices and kilometres cannot be negative.", "error");
    if (!(body.base_fare > 0)) return notify("Enter the fixed fare.", "error");
    if (body.drop_fare === 0) return notify("Enter the drop fare, or leave it empty if it is the same as the pickup fare.", "error");
    body.included_km = Math.round(body.included_km);
    if (body.free_waiting_minutes != null) body.free_waiting_minutes = Math.round(body.free_waiting_minutes);
    if (row?.is_active && !live && !confirm(SWITCH_OFF)) return;
    setBusy(true);
    try {
      await api.put(`/api/admin/pricing/categories/${cat.id}/service`, body);
      notify(`${cat.name} · ${def.label}: saved. ${cat.vehicles.length} vehicle(s) use this fare.`);
      setEdit(false);
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const chip = !row ? <Chip tone="off">Not set</Chip> : !row.is_active ? <Chip tone="off">Hidden from customers</Chip> : <Chip tone="live">Live</Chip>;
  const Icon = def.icon;
  return (
    <div className="border-t border-[#f0ede4]">
      <div className="px-[20px] py-[16px] flex items-start justify-between gap-[14px] flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-[8px] flex-wrap">
            <Icon size={16} className="text-[#b48648]" />
            <b className="text-[14px]">{def.label}</b>
            {chip}
          </div>
          <p className="text-[13px] text-[#10231e] m-0 mt-[6px]">
            {row ? (
              <>
                {code === "airport" ? <>Pickup <b>{inr(row.base_fare)}</b> · Drop <b>{Number(row.drop_fare) > 0 ? inr(row.drop_fare) : "same as pickup"}</b></> : <b>{inr(row.base_fare)}</b>} for up to {row.included_km} km
                {Number(row.extra_km_rate) > 0 ? ` · extra km ${inr(row.extra_km_rate)}` : ""}
                {Number(row.waiting_charge_per_hour) > 0 ? ` · extra waiting ${inr(row.waiting_charge_per_hour)}/hour` : ""}
              </>
            ) : (
              <span className="text-[#67716c]">No fare yet. Customers will be told the price comes in your quotation.</span>
            )}
          </p>
        </div>
        {!edit && <button type="button" className={btnLight} onClick={open}><Pencil size={13} /> {row ? "Edit fare" : "Set fare"}</button>}
      </div>
      {edit && (
        <div className="bg-[#fbfaf7] px-[20px] pb-[20px] pt-[4px]">
          <p className="text-[12px] text-[#67716c] leading-[1.6] mt-0 mb-[14px]">{def.blurb}</p>
          <FieldGrid fields={def.fields} v={v} setV={setV} />
          <Note>This fare applies to all {cat.vehicles.length} vehicle(s) in {cat.name}, from the next quotation. Bookings and quotations already made keep their price.</Note>
          <SaveBar
            onCancel={() => setEdit(false)} onSave={save} busy={busy} saveLabel="Save fare"
            left={<label className="flex items-center gap-[8px] text-[13px] cursor-pointer select-none"><input type="checkbox" className="accent-[#10231e] w-[16px] h-[16px]" checked={live} onChange={(e) => setLive(e.target.checked)} /> Show this fare to customers</label>}
          />
        </div>
      )}
    </div>
  );
}

function TransferPrices({ notify }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try {
      setData((await api.get("/api/admin/pricing/categories")).data.data);
      setErr("");
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  if (err) return <p className="text-[#b94c45] text-[13px]">{err}</p>;
  if (!data) return <p className="text-[#67716c] text-[13px]">Loading…</p>;
  return (
    <>
      <p className="text-[13px] text-[#33403b] leading-[1.6] mt-0 mb-[16px] max-w-[760px]">
        A fixed fare for <b>airport transfers</b> and <b>single corporate transfers</b>. Set it once for each vehicle group — every vehicle in the group uses it. A group with no fare gives customers a quotation instead of a price.
      </p>
      {data.categories.map((c) => (
        <div key={c.id} className="bg-white border border-[#e7e3d9] mb-[16px]">
          <div className="p-[20px]">
            <h2 className="text-[17px] m-0">{c.name}</h2>
            <div className="flex gap-[8px] flex-wrap mt-[10px]">
              {c.vehicles.length ? c.vehicles.map((x) => <span key={x.id} className="text-[12px] px-[10px] py-[6px] bg-[#edf2ee]">{x.name}</span>) : <span className="text-[12px] text-[#67716c]">No vehicle yet.</span>}
            </div>
          </div>
          {["airport", "corporate"].map((code) => <FareRow key={`${code}-${c.updated_at}-${c.services?.[code]?.updated_at}`} cat={c} code={code} notify={notify} onSaved={load} />)}
        </div>
      ))}
    </>
  );
}


/* ---------- tax & extra charges ---------- */
function useRuleEditor(rules, load, notify) {
  const [busy, setBusy] = useState(false);
  const find = (key, active) => rules.find((r) => r.rule_key === key && (active === undefined || !!r.is_active === active));
  const put = async (rule_key, label, value_type, value, service_code = null, is_active = 1, config) => {
    const n = Number(value);
    if (value === "" || Number.isNaN(n) || n < 0) throw new Error("Enter a valid number (0 or more).");
    const existing = rules.find((r) => r.rule_key === rule_key);
    if (existing) await api.put(`/api/admin/pricing/rules/${existing.id}`, { value: n, is_active, ...(config ? { config } : {}) });
    else await api.post("/api/admin/pricing/rules", { rule_key, label, value_type, value: n, service_code, is_active, ...(config ? { config } : {}) });
  };
  const run = async (fn, okMsg, done) => {
    setBusy(true);
    try {
      await fn();
      await load();
      notify(okMsg);
      done?.();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return { busy, find, put, run, notify };
}

function GstPanel({ ed }) {
  const r = ed.find("gst_percent");
  const [edit, setEdit] = useState(false);
  const [on, setOn] = useState(false);
  const [rate, setRate] = useState("");
  const [mode, setMode] = useState("exclusive");
  const open = () => {
    setMode(r?.config?.mode === "inclusive" ? "inclusive" : "exclusive");
    setOn(!!r?.is_active);
    setRate(r?.value != null ? String(Number(r.value)) : "");
    setEdit(true);
  };
  const save = () => {
    if (on && !(Number(rate) > 0 && Number(rate) <= 40)) return ed.notify("Enter the GST rate, between 0 and 40.", "error");
    return ed.run(() => ed.put("gst_percent", "GST", "percent", on ? rate : rate === "" ? 0 : rate, null, on ? 1 : 0, { mode }), "GST setting saved", () => setEdit(false));
  };
  return (
    <Panel
      title="GST (tax)" editing={edit} onEdit={open}
      chip={r?.is_active ? <Chip tone="live">On · {Number(r.value)}%</Chip> : <Chip tone="off">Off</Chip>}
      summary={<p className="text-[13px] text-[#10231e] m-0 mt-[6px]">{r?.is_active ? (r?.config?.mode === "inclusive" ? `${Number(r.value)}% GST is already included in your prices. The quotation shows how much of the total is GST.` : `${Number(r.value)}% GST is added on top of every customer price.`) : "GST is not added to customer prices."}</p>}
    >
      <p className="text-[12px] text-[#67716c] leading-[1.6] mt-0 mb-[14px]">Please check the correct GST rate for your business with your accountant before switching this on.</p>
      <div className="flex gap-[18px] items-end flex-wrap">
        <label className="flex items-center gap-[8px] text-[13px] cursor-pointer select-none pb-[9px]">
          <input type="checkbox" className="accent-[#10231e] w-[16px] h-[16px]" checked={on} onChange={(e) => setOn(e.target.checked)} /> Add GST to prices
        </label>
        <NumberField label="GST rate (%)" value={rate} onChange={setRate} width="w-[120px]" />
        <label className="block">
          <span className="block text-[12px] font-bold text-[#10231e] mb-[6px]">How are your prices entered?</span>
          <select className="border border-[#d9d4c6] bg-white px-[10px] py-[9px] text-[13px] w-full sm:w-auto sm:min-w-[260px] max-w-full" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="exclusive">Prices do not include GST (add GST on top)</option>
            <option value="inclusive">Prices already include GST</option>
          </select>
        </label>
      </div>
      <SaveBar onCancel={() => setEdit(false)} onSave={save} busy={ed.busy} />
    </Panel>
  );
}

function AirportRulesPanel({ ed }) {
  const wait = ed.find("airport_free_waiting_minutes");
  const park = ed.find("airport_parking_charge", true);
  const [edit, setEdit] = useState(false);
  const [w, setW] = useState("");
  const [p, setP] = useState("");
  const open = () => {
    setW(wait?.value != null ? String(Number(wait.value)) : "");
    setP(park?.value != null ? String(Number(park.value)) : "");
    setEdit(true);
  };
  const save = () =>
    ed.run(async () => {
      await ed.put("airport_free_waiting_minutes", "Free waiting time at the airport (minutes)", "amount", w, "airport");
      await ed.put("airport_parking_charge", "Airport parking", "amount", p === "" ? 0 : p, "airport", p === "" || Number(p) === 0 ? 0 : 1);
    }, "Airport rules saved", () => setEdit(false));
  return (
    <Panel
      title="Airport rules" editing={edit} onEdit={open}
      summary={
        <p className="text-[13px] text-[#10231e] m-0 mt-[6px] leading-[1.7]">
          Free waiting time: <b>{wait ? `${Number(wait.value)} minutes` : "not set"}</b> · Airport parking charge: <b>{park && Number(park.value) > 0 ? inr(park.value) : "none"}</b>
        </p>
      }
    >
      <div className="grid grid-cols-2 gap-[16px] max-md:grid-cols-1">
        <NumberField label="Minutes the driver waits for free after landing" hint="Example: 60. After this, the waiting price from Airport Transfers applies." value={w} onChange={setW} />
        <NumberField label="Airport parking charge added to every airport trip (₹)" hint="Leave empty or 0 if you do not charge parking." value={p} onChange={setP} />
      </div>
      <SaveBar onCancel={() => setEdit(false)} onSave={save} busy={ed.busy} />
    </Panel>
  );
}

function DecorationPanel({ ed }) {
  const basic = ed.find("wedding_decoration_charge");
  const premium = ed.find("wedding_decoration_premium");
  const [edit, setEdit] = useState(false);
  const [vb, setVb] = useState("");
  const [vp, setVp] = useState("");
  const open = () => {
    setVb(basic?.value != null ? String(Number(basic.value)) : "");
    setVp(premium?.value != null ? String(Number(premium.value)) : "");
    setEdit(true);
  };
  const shown = (r) => (r && Number(r.value) > 0 ? <b>{inr(r.value)}</b> : <span className="text-[#67716c]">not set — customers get a quotation</span>);
  return (
    <Panel
      title="Wedding decoration" editing={edit} onEdit={open}
      summary={<p className="text-[13px] text-[#10231e] m-0 mt-[6px] leading-[1.8]">Basic decoration: {shown(basic)}<br />Premium decoration: {shown(premium)}<br /><span className="text-[#67716c]">Custom decoration is always priced by you in the quotation.</span></p>}
    >
      <div className="grid grid-cols-2 gap-[16px] max-sm:grid-cols-1">
        <NumberField label="Basic decoration, for one vehicle (₹)" hint="Example: 3000" value={vb} onChange={setVb} />
        <NumberField label="Premium decoration, for one vehicle (₹)" hint="Example: 5000. Leave empty if you only quote this." value={vp} onChange={setVp} />
      </div>
      <SaveBar onCancel={() => setEdit(false)} busy={ed.busy} onSave={() => ed.run(async () => {
        await ed.put("wedding_decoration_charge", "Wedding decoration", "amount", vb, "wedding");
        if (vp !== "") await ed.put("wedding_decoration_premium", "Premium wedding decoration", "amount", vp, "wedding");
      }, "Decoration prices saved", () => setEdit(false))} />
    </Panel>
  );
}

const blankSurcharge = { label: "", value_type: "percent", value: "", start_date: "", end_date: "" };
function SurchargesPanel({ rules, ed, notify }) {
  const list = rules.filter((r) => r.rule_key === "special_date_surcharge");
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState(blankSurcharge);
  const add = () => {
    const n = Number(f.value);
    if (!f.label.trim()) return notify("Give this charge a name, for example “New Year peak”.", "error");
    if (!(n > 0)) return notify("Enter a charge above 0.", "error");
    if (!f.start_date || !f.end_date || f.end_date < f.start_date) return notify("Choose a valid date range.", "error");
    return ed.run(
      () => api.post("/api/admin/pricing/rules", { rule_key: "special_date_surcharge", label: f.label.trim(), value_type: f.value_type, value: n, start_date: f.start_date, end_date: f.end_date }),
      "Peak-day charge added", () => { setF(blankSurcharge); setAdding(false); },
    );
  };
  const toggle = (r) => ed.run(() => api.put(`/api/admin/pricing/rules/${r.id}`, { is_active: r.is_active ? 0 : 1 }), r.is_active ? "Switched off" : "Switched on");
  const del = (r) => confirm(`Delete “${r.label}”?`) && ed.run(() => api.delete(`/api/admin/pricing/rules/${r.id}`), "Deleted");
  return (
    <>
      <Panel
        title="Peak-day extra charges" editing={adding} onEdit={() => setAdding(true)} editLabel="Add a charge"
        summary={<p className="text-[12px] text-[#67716c] m-0 mt-[6px] leading-[1.6]">Added automatically to the fare when a trip falls on these dates (festivals, New Year, peak season).</p>}
      >
        <div className="grid grid-cols-3 gap-[16px] max-md:grid-cols-1">
          <label className="text-[12px] text-[#10231e]">Name<input className={`${inputCls} mt-[6px]`} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="New Year peak" /></label>
          <label className="text-[12px] text-[#10231e]">Charge type
            <select className={`${inputCls} mt-[6px]`} value={f.value_type} onChange={(e) => setF({ ...f, value_type: e.target.value })}>
              <option value="percent">Percent of the fare (%)</option>
              <option value="amount">Fixed amount (₹)</option>
            </select>
          </label>
          <NumberField label={f.value_type === "percent" ? "Percent (%)" : "Amount (₹)"} value={f.value} onChange={(x) => setF({ ...f, value: x })} />
          <label className="text-[12px] text-[#10231e]">From date<input type="date" className={`${inputCls} mt-[6px]`} value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></label>
          <label className="text-[12px] text-[#10231e]">To date<input type="date" className={`${inputCls} mt-[6px]`} value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></label>
        </div>
        <SaveBar onCancel={() => { setAdding(false); setF(blankSurcharge); }} onSave={add} busy={ed.busy} saveLabel="Add charge" />
      </Panel>
      {list.map((r) => (
        <div key={r.id} className="bg-white border border-[#e7e3d9] mb-[10px] px-[20px] py-[14px] flex items-center justify-between gap-[12px] flex-wrap">
          <div>
            <b className="text-[14px]">{r.label}</b>
            <p className="text-[12px] text-[#67716c] m-0 mt-[3px]">{r.value_type === "percent" ? `${Number(r.value)}% extra` : `${inr(r.value)} extra`} · {r.start_date} to {r.end_date}</p>
          </div>
          <div className="flex items-center gap-[12px]">
            <label className="flex items-center gap-[6px] text-[12px] cursor-pointer select-none"><input type="checkbox" className="accent-[#10231e]" checked={!!r.is_active} onChange={() => toggle(r)} /> Active</label>
            <button type="button" className={btnDanger} onClick={() => del(r)}><Trash2 size={13} /> Delete</button>
          </div>
        </div>
      ))}
      {!list.length && !adding && <p className="text-[13px] text-[#67716c] mt-0 mb-[16px]">No peak-day charges yet.</p>}
    </>
  );
}

function Rules({ notify }) {
  const [rules, setRules] = useState(null);
  const load = useCallback(async () => {
    try {
      setRules((await api.get("/api/admin/pricing/rules")).data.data);
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  const ed = useRuleEditor(rules || [], load, notify);
  if (!rules) return <p className="text-[#67716c] text-[13px]">Loading…</p>;
  return (
    <>
      <p className="text-[13px] text-[#33403b] leading-[1.6] mt-0 mb-[16px] max-w-[760px]">Tax and extra charges that are added on top of the fares.</p>
      <GstPanel ed={ed} />
      <AirportRulesPanel ed={ed} />
      <PoliciesPanel notify={notify} />
      <DecorationPanel ed={ed} />
      <SurchargesPanel rules={rules} ed={ed} notify={notify} />
    </>
  );
}


/* ---------- local rental packages: one price for each vehicle group ---------- */
const blankPkg = { id: null, name: "", hours: 8, included_km: 80, extra_km_rate: 0, extra_hour_rate: 0, service_area: "", start_policy: "pickup", is_active: 1, category_prices: [], prices: [] };

function PackageCard({ pkg, cats, notify, onSaved, startOpen = false, onDiscard }) {
  const vehicles = cats.flatMap((c) => c.vehicles).filter((x) => x.is_active);
  const [edit, setEdit] = useState(startOpen);
  const [d, setD] = useState({});
  const [busy, setBusy] = useState(false);
  const priceOf = (catId) => pkg.category_prices.find((x) => x.category_id === catId)?.price;
  const open = () => {
    setD({
      name: pkg.name, hours: String(pkg.hours), included_km: String(pkg.included_km),
      extra_km_rate: Number(pkg.extra_km_rate) ? String(Number(pkg.extra_km_rate)) : "", extra_hour_rate: Number(pkg.extra_hour_rate) ? String(Number(pkg.extra_hour_rate)) : "",
      service_area: pkg.service_area || "", start_policy: pkg.start_policy || "pickup", is_active: !!pkg.is_active,
      vprices: Object.fromEntries(vehicles.map((x) => [x.id, pkg.prices.find((p) => p.vehicle_id === x.id)?.price != null ? String(Number(pkg.prices.find((p) => p.vehicle_id === x.id).price)) : ""])),
      prices: Object.fromEntries(cats.map((c) => [c.id, priceOf(c.id) != null ? String(Number(priceOf(c.id))) : ""])),
    });
    setEdit(true);
  };
  useEffect(() => {
    if (startOpen) open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = () => (pkg.id ? setEdit(false) : onDiscard?.());

  const save = async () => {
    if (d.name.trim().length < 2) return notify("Give the package a name, for example “8 Hours / 80 KM”.", "error");
    if (!(Number(d.hours) >= 1)) return notify("Enter how many hours the package covers.", "error");
    if (isNeg(d.included_km, d.extra_km_rate, d.extra_hour_rate, ...Object.values(d.prices), ...Object.values(d.vprices))) return notify("Prices and kilometres cannot be negative.", "error");
    const category_prices = cats.filter((c) => d.prices[c.id] !== "" && Number(d.prices[c.id]) > 0).map((c) => ({ category_id: c.id, price: Number(d.prices[c.id]) }));
    if (d.is_active && !category_prices.length) return notify("Enter the package price for at least one vehicle group, or untick “Show to customers”.", "error");
    const body = {
      name: d.name.trim(), hours: Math.round(Number(d.hours)), included_km: Math.round(Number(d.included_km || 0)),
      extra_km_rate: Number(d.extra_km_rate || 0), extra_hour_rate: Number(d.extra_hour_rate || 0),
      service_area: d.service_area.trim() || undefined, start_policy: d.start_policy, is_active: d.is_active ? 1 : 0, category_prices,
      prices: vehicles.filter((x) => Number(d.vprices[x.id]) > 0).map((x) => ({ vehicle_id: x.id, price: Number(d.vprices[x.id]) })), // a price for one vehicle, if any
    };
    if (pkg.id && pkg.is_active && !d.is_active && !confirm("Customers will no longer be able to choose this package. Switch it off?")) return;
    setBusy(true);
    try {
      if (pkg.id) await api.put(`/api/admin/pricing/local-packages/${pkg.id}`, body);
      else await api.post("/api/admin/pricing/local-packages", body);
      notify(`${body.name}: saved`);
      await onSaved();
      if (pkg.id) setEdit(false);
      else onDiscard?.();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm(`Delete the package “${pkg.name}”? Customers will no longer be able to choose it.`)) return;
    try {
      await api.delete(`/api/admin/pricing/local-packages/${pkg.id}`);
      notify("Package deleted");
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };

  const summary = pkg.id ? (
    <>
      <p className="text-[12px] text-[#67716c] m-0 mt-[6px] leading-[1.7]">
        {pkg.hours} hours · {pkg.included_km} km included
        {Number(pkg.extra_km_rate) > 0 ? ` · extra km ${inr(pkg.extra_km_rate)}` : ""}
        {Number(pkg.extra_hour_rate) > 0 ? ` · extra hour ${inr(pkg.extra_hour_rate)}` : ""}
        {pkg.service_area ? ` · ${pkg.service_area}` : ""}
      </p>
      <p className="text-[12px] text-[#67716c] m-0 mt-[2px]">Hours and km are counted {pkg.start_policy === "garage" ? "from our garage and back to the garage" : "from the customer’s pickup to the final drop"}.</p>
      <div className="flex gap-[8px] flex-wrap mt-[12px]">
        {cats.map((c) => (
          <span key={c.id} className={`text-[12px] px-[10px] py-[6px] ${priceOf(c.id) != null ? "bg-[#edf2ee] text-[#10231e]" : "bg-[#f3f1ea] text-[#8a8f8b]"}`}>
            {c.name}: <b>{priceOf(c.id) != null ? inr(priceOf(c.id)) : "not set"}</b>
          </span>
        ))}
        {pkg.prices.map((p) => <span key={p.vehicle_id} className="text-[12px] px-[10px] py-[6px] bg-[#fdf1dc] text-[#6b4a0b]">{vehicles.find((x) => x.id === p.vehicle_id)?.name || "Vehicle"}: <b>{inr(p.price)}</b> (own price)</span>)}
      </div>
    </>
  ) : null;

  return (
    <Panel
      title={pkg.id ? pkg.name : "New package"} editing={edit} onEdit={open} editLabel="Edit package" summary={summary}
      chip={pkg.id ? (pkg.is_active ? <Chip tone="live">Live</Chip> : <Chip tone="off">Hidden from customers</Chip>) : null}
    >
      {edit && (
        <>
          <div className="grid grid-cols-3 gap-[16px] max-lg:grid-cols-2 max-sm:grid-cols-1">
            <label className="text-[12px] text-[#10231e] leading-[1.4] col-span-2 max-sm:col-span-1">
              Package name
              <input className={`${inputCls} mt-[6px]`} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="8 Hours / 80 KM" />
              <Hint>This is the name customers see.</Hint>
            </label>
            <NumberField label="Hours covered" hint="Example: 8" value={d.hours} onChange={(x) => setD({ ...d, hours: x })} />
            <NumberField label="Km included" hint="Example: 80" value={d.included_km} onChange={(x) => setD({ ...d, included_km: x })} />
            <NumberField label="Price for each extra km (₹)" hint="After the included km" value={d.extra_km_rate} onChange={(x) => setD({ ...d, extra_km_rate: x })} />
            <NumberField label="Price for each extra hour (₹)" hint="After the hours covered" value={d.extra_hour_rate} onChange={(x) => setD({ ...d, extra_hour_rate: x })} />
          </div>
          <label className="block text-[12px] text-[#10231e] mt-[16px]">
            Where do the package hours and km start?
            <select className={`${inputCls} mt-[6px] max-w-[420px]`} value={d.start_policy} onChange={(e) => setD({ ...d, start_policy: e.target.value })}>
              <option value="pickup">From the customer’s pickup to the final drop</option>
              <option value="garage">From our garage and back to the garage</option>
            </select>
            <Hint>Customers see this on their estimate.</Hint>
          </label>
          <label className="block text-[12px] text-[#10231e] mt-[16px]">
            Area covered (optional)
            <input className={`${inputCls} mt-[6px]`} value={d.service_area} onChange={(e) => setD({ ...d, service_area: e.target.value })} placeholder="Bangalore city" />
          </label>
          <b className="block text-[13px] mt-[20px]">Package price for each vehicle group (₹)</b>
          <p className="text-[12px] text-[#67716c] mt-[4px] mb-[12px]">One price for the whole group. Leave a group empty if you do not offer this package with those vehicles.</p>
          <div className="grid grid-cols-3 gap-[16px] max-lg:grid-cols-2 max-sm:grid-cols-1">
            {cats.map((c) => (
              <NumberField key={c.id} label={c.name} hint={c.vehicles.map((x) => x.name).join(", ") || "No vehicle yet"} value={d.prices[c.id]} onChange={(x) => setD({ ...d, prices: { ...d.prices, [c.id]: x } })} />
            ))}
          </div>
          <details className="mt-[18px]" open={Object.values(d.vprices).some((x) => x !== "")}>
            <summary className="cursor-pointer text-[12px] font-medium text-[#10231e] select-none">Advanced settings <span className="font-normal text-[#67716c]">— a different price for one vehicle</span></summary>
            <p className="text-[12px] text-[#67716c] leading-[1.6] mt-[10px] mb-[12px]">Only fill this in if one vehicle needs a price that differs from its group. Leave it empty and the vehicle uses its group price.</p>
            <div className="grid grid-cols-3 gap-[16px] max-lg:grid-cols-2 max-sm:grid-cols-1">
              {vehicles.map((x) => <NumberField key={x.id} label={`${x.name} (₹)`} value={d.vprices[x.id]} onChange={(val) => setD({ ...d, vprices: { ...d.vprices, [x.id]: val } })} />)}
            </div>
          </details>
          <SaveBar
            onCancel={close} onSave={save} busy={busy} saveLabel="Save package"
            left={
              <div className="flex items-center gap-[16px] flex-wrap">
                <label className="flex items-center gap-[8px] text-[13px] cursor-pointer select-none"><input type="checkbox" className="accent-[#10231e] w-[16px] h-[16px]" checked={d.is_active} onChange={(e) => setD({ ...d, is_active: e.target.checked })} /> Show to customers</label>
                {pkg.id && <button type="button" className={btnDanger} onClick={remove}><Trash2 size={13} /> Delete package</button>}
              </div>
            }
          />
        </>
      )}
    </Panel>
  );
}

function LocalPackages({ notify }) {
  const [pkgs, setPkgs] = useState(null);
  const [cats, setCats] = useState([]);
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api.get("/api/admin/pricing/local-packages"), api.get("/api/admin/pricing/categories")]);
      setPkgs(p.data.data);
      setCats(c.data.data.categories);
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!pkgs) return <p className="text-[#67716c] text-[13px]">Loading…</p>;
  return (
    <>
      <div className="flex items-start justify-between gap-[14px] flex-wrap mb-[16px]">
        <p className="text-[13px] text-[#33403b] leading-[1.6] m-0 max-w-[760px]">
          Local rental is sold as a package: a set number of hours and km for one price (for example 8 hours / 80 km). Set the price once for each vehicle group.
        </p>
        {!adding && <button type="button" className={btnDark} onClick={() => setAdding(true)}><Plus size={14} /> Add a package</button>}
      </div>
      {adding && <PackageCard key="new" pkg={blankPkg} cats={cats} notify={notify} startOpen onDiscard={() => setAdding(false)} onSaved={load} />}
      {pkgs.map((p) => <PackageCard key={`${p.id}-${p.name}-${p.start_policy}-${p.category_prices.map((x) => `${x.category_id}:${x.price}`).join(",")}-${p.prices.map((x) => `${x.vehicle_id}:${x.price}`).join(",")}-${p.is_active}`} pkg={p} cats={cats} notify={notify} onSaved={load} />)}
      {!pkgs.length && !adding && <p className="text-center text-[#67716c] text-[13px] py-[30px]">No packages yet. Press “Add a package”.</p>}
    </>
  );
}


/* ---------- price check: which vehicles have a price, which are missing one ---------- */
/* ---------- a price for ONE vehicle that differs from its group ---------- */
const OVERRIDES = {
  airport: {
    codes: ["airport"], title: "Airport fare for one vehicle", main: "the airport pickup fare", fields: FARE_TYPES.airport.fields,
    blurb: "Only use this if one vehicle needs a different airport fare from the rest of its group — for example a luxury 9-seater priced above a standard one. Remove it and the vehicle uses its group fare again.",
    line: (t) => <>Pickup <b>{inr(t.base_fare)}</b> · Drop <b>{Number(t.drop_fare) > 0 ? inr(t.drop_fare) : "same as pickup"}</b> · up to {t.included_km} km</>,
  },
  perkm: {
    codes: ["outstation"], title: "Per-km price for one vehicle", main: "the price for each kilometre", fields: CAT_FIELDS,
    blurb: "Only use this if one vehicle needs a different per-km price from its group. It is used for outstation tours. Remove it and the vehicle uses its group price again.",
    line: (t) => <><b>{inr(t.per_km_rate)}</b> per km · at least {t.min_km_per_day} km a day · driver {inr(t.driver_allowance_per_day)} a day</>,
  },
};

function OverrideForm({ vehicle, def, row, notify, onDone }) {
  const [v, setV] = useState(() => Object.fromEntries(def.fields.map((f) => [f.key, row && row[f.key] != null && (Number(row[f.key]) > 0 || f.key === "free_waiting_minutes") ? String(Number(row[f.key])) : f.key === "min_billing_days" ? "1" : ""])));
  const [live, setLive] = useState(row ? !!row.is_active : true);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const body = { vehicle_id: vehicle.id, is_active: live };
    for (const f of def.fields) body[f.key] = f.opt && (v[f.key] === "" || v[f.key] == null) ? null : Number(v[f.key] || 0);
    if (isNeg(...Object.values(v))) return notify("Prices and kilometres cannot be negative.", "error");
    if (!(body[def.fields[0].key] > 0)) return notify(`Enter ${def.main}.`, "error");
    if (body.drop_fare === 0) return notify("Enter the drop fare, or leave it empty if it is the same as the pickup fare.", "error");
    for (const k of ["included_km", "min_km_per_day", "free_waiting_minutes", "included_hours", "included_trips"]) if (body[k] != null) body[k] = Math.round(body[k]);
    if ("min_billing_days" in body) body.min_billing_days = Math.max(1, Math.round(body.min_billing_days || 1));
    if (row?.is_active && !live && !confirm(SWITCH_OFF)) return;
    setBusy(true);
    try {
      for (const code of def.codes) await api.put("/api/admin/pricing/tariffs", { ...body, service_code: code });
      notify(`${vehicle.name}: its own price is saved`);
      await onDone();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <FieldGrid fields={def.fields} v={v} setV={setV} />
      <Note>This price is used only for {vehicle.name}, from the next quotation. Bookings and quotations already made keep their price.</Note>
      <SaveBar
        onCancel={() => onDone(false)} onSave={save} busy={busy} saveLabel="Save price"
        left={<label className="flex items-center gap-[8px] text-[13px] cursor-pointer select-none"><input type="checkbox" className="accent-[#10231e] w-[16px] h-[16px]" checked={live} onChange={(e) => setLive(e.target.checked)} /> Show this price to customers</label>}
      />
    </>
  );
}

function VehicleOverrides({ kind, notify }) {
  const def = OVERRIDES[kind];
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null);
  const [pick, setPick] = useState("");
  const load = useCallback(async () => {
    try {
      setData((await api.get("/api/admin/pricing/tariffs")).data.data.vehicles);
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!data) return null;
  const code = def.codes[0];
  const own = data.filter((x) => x.tariffs[code]);
  const free = data.filter((x) => x.is_active && !x.tariffs[code]);
  const done = async (reload = true) => {
    setEdit(null);
    setPick("");
    if (reload) await load();
  };
  const remove = async (x) => {
    if (!confirm(`Remove the price set for ${x.name}? It will use its group price again.`)) return;
    try {
      for (const c of def.codes) await api.delete(`/api/admin/pricing/tariffs/${x.id}/${c}`);
      notify(`${x.name}: back to its group price`);
      await done();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };
  const adding = edit && !own.some((x) => x.id === edit) ? data.find((x) => x.id === edit) : null;
  return (
    <div className="mt-[30px] pt-[22px] border-t border-[#e7e3d9]">
      <h2 className="text-[16px] m-0 mb-[4px]">{def.title}</h2>
      <p className="text-[12px] text-[#67716c] leading-[1.6] mt-0 mb-[14px] max-w-[760px]">{def.blurb}</p>
      {own.map((x) => {
        const t = x.tariffs[code];
        return (
          <div key={`${x.id}-${t.id}`} className="bg-white border border-[#e7e3d9] mb-[10px]">
            <div className="px-[20px] py-[14px] flex items-start justify-between gap-[12px] flex-wrap">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-[8px] flex-wrap"><b className="text-[14px]">{x.name}</b><span className="text-[12px] text-[#67716c]">{x.seats} seats</span>{t.is_active ? <Chip tone="live">Own price · Live</Chip> : <Chip tone="off">Hidden from customers</Chip>}</div>
                <p className="text-[13px] m-0 mt-[6px]">{def.line(t)}</p>
              </div>
              {edit !== x.id && (
                <div className="flex gap-[8px]">
                  <button type="button" className={btnLight} onClick={() => setEdit(x.id)}><Pencil size={13} /> Edit price</button>
                  <button type="button" className={btnDanger} onClick={() => remove(x)}><Trash2 size={13} /> Remove</button>
                </div>
              )}
            </div>
            {edit === x.id && <div className="border-t border-[#f0ede4] bg-[#fbfaf7] p-[20px]"><OverrideForm vehicle={x} def={def} row={t} notify={notify} onDone={done} /></div>}
          </div>
        );
      })}
      {!own.length && !adding && <p className="text-[13px] text-[#67716c] mt-0 mb-[12px]">No vehicle has its own price. Every vehicle uses its group price.</p>}
      {adding && (
        <div className="bg-white border border-[#e7e3d9] mb-[10px]">
          <div className="px-[20px] py-[14px]"><b className="text-[14px]">{adding.name}</b> <span className="text-[12px] text-[#67716c]">{adding.seats} seats</span></div>
          <div className="border-t border-[#f0ede4] bg-[#fbfaf7] p-[20px]"><OverrideForm vehicle={adding} def={def} row={null} notify={notify} onDone={done} /></div>
        </div>
      )}
      {!adding && free.length > 0 && (
        <div className="flex items-end gap-[10px] flex-wrap">
          <label className="text-[12px] text-[#10231e]">
            Give one vehicle its own price
            <select className={`${inputCls} mt-[6px] sm:min-w-[240px]`} value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Choose a vehicle…</option>
              {free.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.seats} seats)</option>)}
            </select>
          </label>
          <button type="button" className={btnLight} disabled={!pick} onClick={() => setEdit(Number(pick))}><Plus size={13} /> Add a price</button>
        </div>
      )}
    </div>
  );
}

/* ---------- toll, parking and permits ---------- */
const POLICY_ROWS = [
  { svc: "airport", label: "Airport transfers", permit: false },
  { svc: "local", label: "Local rental", permit: false },
  { svc: "outstation", label: "Outstation tours (also wedding and multi-day corporate trips)", permit: true },
];
const WHO = { actuals: "Customer pays on the day", included: "Included in our price" };
const POLICY_ITEMS = [["toll", "Toll"], ["parking", "Parking"], ["permit", "State entry permits"]];

function PoliciesPanel({ notify }) {
  const [pol, setPol] = useState(null);
  const [edit, setEdit] = useState(false);
  const [d, setD] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setPol((await api.get("/api/admin/pricing/policies")).data.data);
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!pol) return null;
  const open = () => {
    setD(JSON.parse(JSON.stringify(pol)));
    setEdit(true);
  };
  const save = async () => {
    setBusy(true);
    try {
      for (const r of POLICY_ROWS) if (JSON.stringify(d[r.svc]) !== JSON.stringify(pol[r.svc])) await api.put(`/api/admin/pricing/policies/${r.svc}`, d[r.svc]);
      notify("Toll, parking and permit settings saved");
      setEdit(false);
      await load();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel
      title="Tolls, parking & permits" editing={edit} onEdit={open}
      summary={
        <div className="mt-[8px] text-[13px] leading-[1.8]">
          {POLICY_ROWS.map((r) => (
            <div key={r.svc}><b>{r.label.split(" (")[0]}:</b> <span className="text-[#33403b]">{POLICY_ITEMS.filter(([k]) => k !== "permit" || r.permit).map(([k, l]) => `${l} — ${pol[r.svc][k] === "included" ? "included" : "paid on the day"}`).join(" · ")}</span></div>
          ))}
        </div>
      }
    >
      <p className="text-[12px] text-[#67716c] leading-[1.6] mt-0 mb-[14px]">Tell customers who pays for these. This is shown on every price estimate. “Paid on the day” means the customer pays the actual amount; “Included” means it is already inside your price. Sightseeing entry tickets are always paid by the customer.</p>
      <div className="grid gap-[16px]">
        {POLICY_ROWS.map((r) => (
          <div key={r.svc} className="border border-[#e7e3d9] bg-white p-[14px]">
            <b className="block text-[13px] mb-[10px]">{r.label}</b>
            <div className="grid grid-cols-3 gap-[14px] max-md:grid-cols-1">
              {POLICY_ITEMS.filter(([k]) => k !== "permit" || r.permit).map(([k, l]) => (
                <label key={k} className="text-[12px] text-[#10231e]">
                  {l}
                  <select className={`${inputCls} mt-[6px]`} value={d[r.svc]?.[k] || "actuals"} onChange={(e) => setD({ ...d, [r.svc]: { ...d[r.svc], [k]: e.target.value } })}>
                    {Object.entries(WHO).map(([val, t]) => <option key={val} value={val}>{t}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <SaveBar onCancel={() => setEdit(false)} onSave={save} busy={busy} />
    </Panel>
  );
}


/* ---------- airport destination zones ---------- */
function ZoneCard({ zone, vehicles, notify, onSaved }) {
  const [edit, setEdit] = useState(false);
  const [d, setD] = useState({});
  const [busy, setBusy] = useState(false);
  const fareOf = (vid) => zone.fares.find((f) => f.vehicle_id === vid);
  const open = () => {
    setD({
      name: zone.name, max_km: String(Number(zone.max_km)), is_active: !!zone.is_active,
      pick: Object.fromEntries(vehicles.map((x) => [x.id, fareOf(x.id) ? String(Number(fareOf(x.id).pickup_fare)) : ""])),
      drop: Object.fromEntries(vehicles.map((x) => [x.id, fareOf(x.id)?.drop_fare != null ? String(Number(fareOf(x.id).drop_fare)) : ""])),
    });
    setEdit(true);
  };
  const save = async () => {
    if (d.name.trim().length < 2) return notify("Give the zone a name, for example “Up to 25 km”.", "error");
    if (!(Number(d.max_km) >= 1)) return notify("Enter how far this zone reaches from the airport (km).", "error");
    if (isNeg(...Object.values(d.pick), ...Object.values(d.drop))) return notify("Fares cannot be negative.", "error");
    const fares = vehicles.filter((x) => Number(d.pick[x.id]) > 0).map((x) => ({ vehicle_id: x.id, pickup_fare: Number(d.pick[x.id]), drop_fare: Number(d.drop[x.id]) > 0 ? Number(d.drop[x.id]) : null }));
    if (vehicles.some((x) => d.drop[x.id] !== "" && !(Number(d.pick[x.id]) > 0))) return notify("A drop fare needs a pickup fare too.", "error");
    if (zone.is_active && !d.is_active && !confirm("Customers will no longer get this zone’s fares. Switch it off?")) return;
    setBusy(true);
    try {
      await api.put(`/api/admin/pricing/airport-zones/${zone.id}`, { name: d.name.trim(), max_km: Number(d.max_km), is_active: d.is_active });
      await api.put(`/api/admin/pricing/airport-zones/${zone.id}/fares`, { fares });
      notify(`${d.name.trim()}: saved`);
      setEdit(false);
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm(`Delete the zone “${zone.name}” and all its fares?`)) return;
    try {
      await api.delete(`/api/admin/pricing/airport-zones/${zone.id}`);
      notify("Zone deleted");
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };
  return (
    <Panel
      title={zone.name} editing={edit} onEdit={open} editLabel="Edit zone & fares"
      chip={zone.is_active ? <Chip tone="live">Live</Chip> : <Chip tone="off">Hidden from customers</Chip>}
      summary={
        <>
          <p className="text-[12px] text-[#67716c] m-0 mt-[6px]">Destinations up to <b>{Number(zone.max_km)} km</b> by road from the airport · {zone.fares.length} of {vehicles.length} vehicles have a fare</p>
          {zone.fares.length > 0 && <div className="flex gap-[8px] flex-wrap mt-[10px]">{zone.fares.map((f) => <span key={f.vehicle_id} className="text-[12px] px-[10px] py-[6px] bg-[#edf2ee]">{vehicles.find((x) => x.id === f.vehicle_id)?.name || "Vehicle"}: <b>{inr(f.pickup_fare)}</b>{f.drop_fare != null ? ` / drop ${inr(f.drop_fare)}` : ""}</span>)}</div>}
        </>
      }
    >
      {edit && (
        <>
          <div className="grid grid-cols-3 gap-[16px] max-lg:grid-cols-2 max-sm:grid-cols-1">
            <label className="text-[12px] text-[#10231e] col-span-2 max-sm:col-span-1">Zone name<input className={`${inputCls} mt-[6px]`} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Up to 25 km" /></label>
            <NumberField label="Reaches up to (km by road from the airport)" hint="Example: 25" value={d.max_km} onChange={(x) => setD({ ...d, max_km: x })} />
          </div>
          <b className="block text-[13px] mt-[18px]">Fixed fares in this zone (₹)</b>
          <p className="text-[12px] text-[#67716c] mt-[4px] mb-[10px]">Leave a vehicle empty to use its standard airport fare. Leave the drop fare empty if it is the same as the pickup fare.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse">
              <thead><tr className="text-left text-[11px] text-[#67716c]"><th className="py-[6px]">Vehicle</th><th>Pickup from airport (₹)</th><th>Drop to airport (₹)</th></tr></thead>
              <tbody>
                {vehicles.map((x) => (
                  <tr key={x.id} className="border-t border-[#eee]">
                    <td className="py-[8px] pr-[10px] text-[13px]">{x.name}</td>
                    <td className="pr-[10px]"><input type="number" min="0" className={inputCls} value={d.pick[x.id]} onChange={(e) => setD({ ...d, pick: { ...d.pick, [x.id]: e.target.value } })} /></td>
                    <td><input type="number" min="0" className={inputCls} value={d.drop[x.id]} onChange={(e) => setD({ ...d, drop: { ...d.drop, [x.id]: e.target.value } })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <SaveBar
            onCancel={() => setEdit(false)} onSave={save} busy={busy} saveLabel="Save zone"
            left={
              <div className="flex items-center gap-[16px] flex-wrap">
                <label className="flex items-center gap-[8px] text-[13px] cursor-pointer select-none"><input type="checkbox" className="accent-[#10231e] w-[16px] h-[16px]" checked={d.is_active} onChange={(e) => setD({ ...d, is_active: e.target.checked })} /> Show to customers</label>
                <button type="button" className={btnDanger} onClick={remove}><Trash2 size={13} /> Delete zone</button>
              </div>
            }
          />
        </>
      )}
    </Panel>
  );
}

function AirportZones({ notify }) {
  const [zones, setZones] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", max_km: "" });
  const load = useCallback(async () => {
    try {
      const [z, v] = await Promise.all([api.get("/api/admin/pricing/airport-zones"), api.get("/api/admin/pricing/tariffs")]);
      setZones(z.data.data);
      setVehicles(v.data.data.vehicles.filter((x) => x.is_active));
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!zones) return null;
  const add = async () => {
    if (f.name.trim().length < 2) return notify("Give the zone a name, for example “Up to 25 km”.", "error");
    if (!(Number(f.max_km) >= 1)) return notify("Enter how far this zone reaches from the airport (km).", "error");
    try {
      await api.post("/api/admin/pricing/airport-zones", { name: f.name.trim(), max_km: Number(f.max_km) });
      notify("Zone added. Now open it to enter the fares.");
      setF({ name: "", max_km: "" });
      setAdding(false);
      await load();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };
  return (
    <div className="mt-[30px] pt-[22px] border-t border-[#e7e3d9]">
      <div className="flex items-start justify-between gap-[14px] flex-wrap mb-[12px]">
        <div className="max-w-[760px]">
          <h2 className="text-[16px] m-0 mb-[4px]">Airport zones (optional)</h2>
          <p className="text-[12px] text-[#67716c] leading-[1.6] m-0">Charge different fixed fares by how far the destination is from the airport. The road distance picks the zone, so customers never choose one. With no zones, each vehicle’s standard airport fare above is used. If you add zones, a destination beyond the biggest zone gets a quotation.</p>
        </div>
        {!adding && <button type="button" className={btnDark} onClick={() => setAdding(true)}><Plus size={14} /> Add a zone</button>}
      </div>
      {adding && (
        <div className="bg-white border border-[#e7e3d9] p-[18px] mb-[16px]">
          <div className="grid grid-cols-3 gap-[16px] max-lg:grid-cols-2 max-sm:grid-cols-1">
            <label className="text-[12px] text-[#10231e] col-span-2 max-sm:col-span-1">Zone name<input className={`${inputCls} mt-[6px]`} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Up to 25 km" /></label>
            <NumberField label="Reaches up to (km by road)" hint="Example: 25" value={f.max_km} onChange={(x) => setF({ ...f, max_km: x })} />
          </div>
          <SaveBar onCancel={() => setAdding(false)} onSave={add} saveLabel="Add zone" />
        </div>
      )}
      {zones.map((z) => <ZoneCard key={`${z.id}-${z.name}-${z.max_km}-${z.is_active}-${z.fares.map((x) => `${x.vehicle_id}:${x.pickup_fare}:${x.drop_fare}`).join(",")}`} zone={z} vehicles={vehicles} notify={notify} onSaved={load} />)}
      {!zones.length && !adding && <p className="text-[13px] text-[#67716c] m-0">No zones yet. Every airport trip uses the vehicle’s standard fare.</p>}
    </div>
  );
}

/* ---------- a price for every vehicle (wedding / event daily fare) ---------- */
const WEDDING = {
  codes: ["wedding"], main: "the daily fare",
  fields: [
    { key: "base_fare", q: "Daily fare for one vehicle (₹)", ex: "Charged for each day of the event" },
    { key: "included_hours", opt: true, q: "Hours covered each day — optional", ex: "Example: 8. Leave empty if hours are not limited" },
    { key: "included_trips", opt: true, q: "Trips covered each day — optional", ex: "Example: 2 (for example one pickup and one drop)" },
    { key: "extra_hour_rate", adv: true, q: "Price for each extra hour (₹)", ex: "Charged when the customer needs more hours than covered" },
    { key: "extra_trip_charge", adv: true, q: "Price for each extra trip (₹)", ex: "Charged for trips beyond those covered" },
    { key: "waiting_charge_per_hour", adv: true, q: "Price for each hour of additional waiting (₹)", ex: "Example: 300" },
    { key: "night_allowance", adv: true, q: "Overnight and driver stay, for each night (₹)", ex: "Example: 500. Added once for every night after the first day. Leave empty if not charged" },
    { key: "decoration_basic", adv: true, opt: true, q: "Basic decoration for this vehicle (₹)", ex: "Optional. Leave empty to use the common price from Taxes & Extra Charges" },
    { key: "decoration_premium", adv: true, opt: true, q: "Premium decoration for this vehicle (₹)", ex: "Optional. Leave empty to use the common price from Taxes & Extra Charges" },
  ],
  line: (t) => <><b>{inr(t.base_fare)}</b> a day{t.included_hours != null ? ` · ${t.included_hours} hours covered` : ""}{t.included_trips != null ? ` · ${t.included_trips} trips covered` : ""}</>,
};

function WeddingPrices({ notify }) {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(async () => {
    try {
      setData((await api.get("/api/admin/pricing/tariffs")).data.data.vehicles.filter((x) => x.is_active));
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!data) return <p className="text-[#67716c] text-[13px]">Loading…</p>;
  const done = async (reload = true) => {
    setEdit(null);
    if (reload) await load();
  };
  const remove = async (x) => {
    if (!confirm(`Remove the wedding price for ${x.name}? Customers will get a quotation for it.`)) return;
    try {
      await api.delete(`/api/admin/pricing/tariffs/${x.id}/wedding`);
      notify(`${x.name}: wedding price removed`);
      await done();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };
  return (
    <>
      <p className="text-[13px] text-[#33403b] leading-[1.6] mt-0 mb-[16px] max-w-[760px]">
        Wedding and event transport is priced as a <b>daily fare for each vehicle</b> — not per km. Several days and several vehicles are added up automatically. Vehicle decoration is set in <b>Taxes & Extra Charges</b>. A vehicle with no daily fare gives the customer a quotation.
      </p>
      {data.map((x) => {
        const t = x.tariffs.wedding;
        return (
          <div key={`${x.id}-${t?.id}-${t?.base_fare}`} className="bg-white border border-[#e7e3d9] mb-[12px]">
            <div className="px-[20px] py-[16px] flex items-start justify-between gap-[12px] flex-wrap">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-[8px] flex-wrap"><b className="text-[14px]">{x.name}</b><span className="text-[12px] text-[#67716c]">{x.seats} seats</span>{!t ? <Chip tone="off">Not set</Chip> : t.is_active ? <Chip tone="live">Live</Chip> : <Chip tone="off">Hidden from customers</Chip>}</div>
                <p className="text-[13px] m-0 mt-[6px]">{t ? WEDDING.line(t) : <span className="text-[#67716c]">No daily fare yet. Customers will be told the price comes in your quotation.</span>}</p>
              </div>
              {edit !== x.id && (
                <div className="flex gap-[8px]">
                  <button type="button" className={btnLight} onClick={() => setEdit(x.id)}><Pencil size={13} /> {t ? "Edit price" : "Set price"}</button>
                  {t && <button type="button" className={btnDanger} onClick={() => remove(x)}><Trash2 size={13} /> Remove</button>}
                </div>
              )}
            </div>
            {edit === x.id && <div className="border-t border-[#f0ede4] bg-[#fbfaf7] p-[20px]"><OverrideForm vehicle={x} def={WEDDING} row={t} notify={notify} onDone={done} /></div>}
          </div>
        );
      })}
    </>
  );
}

/* ---------- corporate pricing ---------- */
const CORP_FIELDS = [
  { key: "per_km_cost", q: "Running cost for each km (₹)", ex: "Fuel, tyres and maintenance. Example: 10" },
  { key: "driver_monthly", q: "Driver cost each month (₹)", ex: "Salary and allowances. Example: 25000" },
  { key: "other_monthly", q: "Other costs each month (₹)", ex: "Insurance, permits, parking, EMI… Example: 3000" },
  { key: "margin_percent", q: "Your margin (%)", ex: "Added on top of the costs. Example: 10" },
  { key: "overtime_per_hour", adv: true, q: "Price for each overtime hour (₹)", ex: "Charged only when you enter overtime hours" },
  { key: "extra_km_rate", adv: true, q: "Price for each extra km (₹)", ex: "Charged only when you enter extra km" },
];

function CorporateCostRow({ vehicle, notify, onSaved }) {
  const c = vehicle.cost;
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState({});
  const [busy, setBusy] = useState(false);
  const open = () => {
    setV(Object.fromEntries(CORP_FIELDS.map((f) => [f.key, c && Number(c[f.key]) > 0 ? String(Number(c[f.key])) : ""])));
    setEdit(true);
  };
  const save = async () => {
    const body = { is_active: true };
    for (const f of CORP_FIELDS) body[f.key] = Number(v[f.key] || 0);
    if (isNeg(...Object.values(v))) return notify("Costs cannot be negative.", "error");
    if (!(body.per_km_cost > 0 || body.driver_monthly > 0 || body.other_monthly > 0)) return notify("Enter at least one cost.", "error");
    setBusy(true);
    try {
      await api.put(`/api/admin/pricing/corporate-costs/${vehicle.id}`, body);
      notify(`${vehicle.name}: contract costs saved`);
      setEdit(false);
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm(`Remove the contract costs for ${vehicle.name}?`)) return;
    try {
      await api.delete(`/api/admin/pricing/corporate-costs/${vehicle.id}`);
      notify(`${vehicle.name}: contract costs removed`);
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };
  return (
    <div className="bg-white border border-[#e7e3d9] mb-[10px]">
      <div className="px-[20px] py-[14px] flex items-start justify-between gap-[12px] flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-[8px] flex-wrap"><b className="text-[14px]">{vehicle.name}</b><span className="text-[12px] text-[#67716c]">{vehicle.seats} seats</span>{c?.is_active ? <Chip tone="live">Costs set</Chip> : <Chip tone="off">Not set</Chip>}</div>
          <p className="text-[13px] m-0 mt-[6px]">{c ? <>Running cost <b>{inr(c.per_km_cost)}</b>/km · driver <b>{inr(c.driver_monthly)}</b>/month · other <b>{inr(c.other_monthly)}</b>/month · margin <b>{Number(c.margin_percent)}%</b></> : <span className="text-[#67716c]">No contract costs yet.</span>}</p>
        </div>
        {!edit && (
          <div className="flex gap-[8px]">
            <button type="button" className={btnLight} onClick={open}><Pencil size={13} /> {c ? "Edit costs" : "Set costs"}</button>
            {c && <button type="button" className={btnDanger} onClick={remove}><Trash2 size={13} /> Remove</button>}
          </div>
        )}
      </div>
      {edit && (
        <div className="border-t border-[#f0ede4] bg-[#fbfaf7] p-[20px]">
          <FieldGrid fields={CORP_FIELDS} v={v} setV={setV} />
          <SaveBar onCancel={() => setEdit(false)} onSave={save} busy={busy} saveLabel="Save costs" />
        </div>
      )}
    </div>
  );
}

function CorporatePricing({ notify }) {
  const [vs, setVs] = useState(null);
  const load = useCallback(async () => {
    try {
      setVs((await api.get("/api/admin/pricing/corporate-costs")).data.data);
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!vs) return <p className="text-[#67716c] text-[13px]">Loading…</p>;
  return (
    <>
      <div className="bg-white border border-[#e7e3d9] p-[18px] mb-[18px]">
        <b className="block text-[14px] mb-[8px]">How each kind of corporate booking is priced</b>
        <ul className="m-0 pl-[18px] text-[13px] leading-[1.9] text-[#33403b]">
          <li><b>One transfer:</b> a fixed fare — set under Airport Pricing (“Corporate transfer”).</li>
          <li><b>Half day / full day:</b> the Local Rental packages.</li>
          <li><b>Several days / event:</b> the Outstation per-km price.</li>
          <li><b>Monthly contract:</b> a custom quotation. The calculator below works out the price from your costs — you never calculate by hand.</li>
        </ul>
      </div>
      <h2 className="text-[16px] m-0 mb-[4px]">Contract costs for each vehicle</h2>
      <p className="text-[12px] text-[#67716c] leading-[1.6] mt-0 mb-[14px] max-w-[760px]">Enter what the vehicle costs you. These numbers are only used by the calculator and are never shown to customers.</p>
      {vs.map((x) => <CorporateCostRow key={`${x.id}-${x.cost?.updated_at}`} vehicle={x} notify={notify} onSaved={load} />)}
      <div className="mt-[24px]"><ContractCalculator key={vs.filter((x) => x.cost).length} /></div>
    </>
  );
}

/* ---------- late-night airport surcharge ---------- */
function NightSurchargePanel({ notify }) {
  const [n, setN] = useState(null);
  const [edit, setEdit] = useState(false);
  const [d, setD] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setN((await api.get("/api/admin/pricing/airport-night")).data.data);
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!n) return null;
  const open = () => {
    setD({ amount: n.amount ? String(n.amount) : "", from: n.from, to: n.to, on: n.is_active });
    setEdit(true);
  };
  const save = async () => {
    if (isNeg(d.amount)) return notify("The surcharge cannot be negative.", "error");
    setBusy(true);
    try {
      await api.put("/api/admin/pricing/airport-night", { amount: Number(d.amount || 0), from: d.from, to: d.to, is_active: d.on });
      notify("Late-night surcharge saved");
      setEdit(false);
      await load();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const on = n.is_active && n.amount > 0;
  return (
    <Panel
      title="Late-night airport surcharge" editing={edit} onEdit={open}
      chip={on ? <Chip tone="live">On</Chip> : <Chip tone="off">Off</Chip>}
      summary={<p className="text-[13px] text-[#10231e] m-0 mt-[6px]">{on ? <>An extra <b>{inr(n.amount)}</b> when the airport time is between <b>{n.from}</b> and <b>{n.to}</b>.</> : "No late-night surcharge is added."}</p>}
    >
      <div className="grid grid-cols-3 gap-[16px] max-md:grid-cols-1">
        <NumberField label="Extra charge (₹)" hint="Added once to the airport fare. Leave empty or 0 for none." value={d.amount} onChange={(x) => setD({ ...d, amount: x })} />
        <label className="text-[12px] text-[#10231e]">Night starts at<input type="time" className={`${inputCls} mt-[6px]`} value={d.from} onChange={(e) => setD({ ...d, from: e.target.value })} /></label>
        <label className="text-[12px] text-[#10231e]">Night ends at<input type="time" className={`${inputCls} mt-[6px]`} value={d.to} onChange={(e) => setD({ ...d, to: e.target.value })} /></label>
      </div>
      <SaveBar onCancel={() => setEdit(false)} onSave={save} busy={busy} left={<label className="flex items-center gap-[8px] text-[13px] cursor-pointer select-none"><input type="checkbox" className="accent-[#10231e] w-[16px] h-[16px]" checked={d.on} onChange={(e) => setD({ ...d, on: e.target.checked })} /> Add this surcharge</label>} />
    </Panel>
  );
}

/* ---------- main ---------- */
function More({ title, text, children, open = false }) {
  return (
    <details className="bg-white border border-[#e7e3d9] mb-[12px] group" open={open}>
      <summary className="cursor-pointer px-[20px] py-[15px] select-none list-none flex items-center justify-between gap-[12px]">
        <span><b className="text-[14px] text-[#10231e]">{title}</b><span className="block text-[12px] text-[#67716c] mt-[3px] font-normal">{text}</span></span>
        <span className="text-[12px] text-[#2a56b8] shrink-0 group-open:hidden">Open</span>
        <span className="text-[12px] text-[#67716c] shrink-0 hidden group-open:inline">Close</span>
      </summary>
      <div className="px-[20px] pb-[20px] pt-[6px] border-t border-[#f0ede4]">{children}</div>
    </details>
  );
}

// What each service is called for the owner, and how the customer's price is worked out — in plain words.
const SERVICES = [
  { id: "airport", icon: Plane, title: "Airport transfers", blurb: "One fixed price for each trip to or from the airport.",
    how: "The customer pays the fixed price of the vehicle they choose. The same price is used for pickup and drop." },
  { id: "local", icon: Clock, title: "Hourly rental in the city", blurb: "Fixed prices for 4, 8 and 12 hour packages.",
    how: "The customer picks a package (for example 8 hours, 80 km) and pays that price. If they use more hours or km, the extra charges are added at the end." },
  { id: "outstation", icon: Route, title: "Trips out of the city", blurb: "You charge for each km, plus the driver’s daily allowance.",
    how: "Price = number of km × price for each km. Every day is charged for at least the “minimum km each day”, even if the trip is shorter. The driver’s daily allowance is added for each day." },
  { id: "wedding", icon: Heart, title: "Weddings & events", blurb: "One price per vehicle for each day of the event.",
    how: "The customer pays the daily price × number of days × number of vehicles. Decorating the vehicle is an extra charge — set it under “Taxes & extra charges”." },
  { id: "corporate", icon: Building2, title: "Company travel", blurb: "Office pick-ups and drops, and monthly staff-transport contracts.",
    how: "One pick-up or drop has a fixed price (set in the table). For monthly staff transport, use the contract calculator below — it works out the price from your own costs." },
];

function Back({ onBack }) {
  return <button type="button" onClick={onBack} className="inline-flex items-center gap-[6px] bg-transparent border-0 text-[#2a56b8] text-[13px] cursor-pointer p-0 mb-[14px]"><ArrowLeft size={15} /> Back to all pricing</button>;
}

function ServicePage({ svc, notify, tick, onBack }) {
  const Icon = svc.icon;
  return (
    <>
      <Back onBack={onBack} />
      <div className="flex items-center gap-[12px] mb-[14px]">
        <span className="w-[40px] h-[40px] bg-[#10231e] text-[#c69a59] grid place-items-center"><Icon size={20} /></span>
        <h2 className="text-[20px] m-0">{svc.title}</h2>
      </div>
      <div className="bg-[#f3f7f4] border border-[#dbe7df] p-[14px] mb-[18px] max-w-[820px]">
        <b className="block text-[12px] text-[#10231e] mb-[4px]">How the customer’s price is worked out</b>
        <p className="text-[13px] text-[#33403b] leading-[1.6] m-0">{svc.how}</p>
      </div>
      <PricingGrid key={tick} service={svc.id} notify={notify} />
      <div className="mt-[26px]">
        {svc.id === "airport" && (
          <>
            <More title="Different price for the drop trip, or for one vehicle" text="Only if a vehicle needs a different airport price from the others."><VehicleOverrides kind="airport" notify={notify} /></More>
            <More title="Prices by distance from the airport (optional)" text="Charge more for far-away destinations. Most owners keep one price per vehicle."><AirportZones notify={notify} /></More>
          </>
        )}
        {svc.id === "local" && (
          <>
            <More title="Extra km and extra hour prices for each vehicle" text="What each vehicle charges when the customer goes over their package."><LocalExtras notify={notify} /></More>
            <More title="Package details — hours and km" text="Change what each package includes, and the default extra charges." open><LocalPackages notify={notify} /></More>
          </>
        )}
        {svc.id === "outstation" && <More title="Charge for the empty drive back on one-way trips" text="Optional. Off by default — one-way customers pay only for the km they travel."><OnewayReturnPanel notify={notify} /></More>}
        {svc.id === "wedding" && <More title="Hours, trips and waiting charges" text="Optional. Set the hours and trips covered each day, and what extra hours or waiting cost."><WeddingPrices notify={notify} /></More>}
        {svc.id === "corporate" && (
          <>
            <h3 className="text-[16px] mb-[4px]">Monthly company contracts</h3>
            <p className="text-[12px] text-[#67716c] mt-0 mb-[14px] max-w-[760px]">For staff pick-up and drop every working day. Enter what each vehicle costs you, then use the calculator to get the monthly price for a customer.</p>
            <CorporatePricing notify={notify} />
          </>
        )}
      </div>
    </>
  );
}

function PricingHome({ onOpen, tick }) {
  const [sum, setSum] = useState(null);
  useEffect(() => {
    let off = false;
    api.get("/api/admin/pricing/summary").then((r) => !off && setSum(r.data.data)).catch(() => {});
    return () => { off = true; };
  }, [tick]);
  const status = (id) => {
    if (!sum || id === "corporate") return null;
    const list = sum.vehicles.map((v) => v[id]).filter((x) => x && x !== "not_offered");
    const missing = list.filter((x) => x === "missing" || x === "partial").length;
    return missing ? { ok: false, text: `${missing} of ${list.length} vehicles have no price` } : { ok: true, text: `All ${list.length} vehicles have a price` };
  };
  const ago = (d) => {
    if (!d) return "";
    const n = Math.floor((Date.now() - new Date(String(d).replace(" ", "T")).getTime()) / 864e5);
    return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
  };
  const meta = (id) => {
    if (!sum) return "";
    const list = sum.vehicles.map((v) => v[id]).filter((x) => x && x !== "not_offered");
    const done = list.filter((x) => ["vehicle", "category", "complete"].includes(x)).length;
    const when = sum.updated?.[id === "taxes" ? "taxes" : id];
    return [list.length && id !== "taxes" ? `${done} of ${list.length} vehicles` : "", when ? `updated ${ago(when)}` : ""].filter(Boolean).join(" · ");
  };
  const Card = ({ icon: Icon, title, blurb, st, onClick, quiet, info }) => (
    <button type="button" onClick={onClick} className={`text-left bg-white border p-[20px] cursor-pointer flex flex-col gap-[10px] hover:border-[#10231e] transition-colors ${quiet ? "border-[#e7e3d9]" : "border-[#d8d5cc]"}`}>
      <span className="flex items-center justify-between">
        <span className="w-[42px] h-[42px] bg-[#10231e] text-[#c69a59] grid place-items-center"><Icon size={21} /></span>
        <ChevronRight size={18} className="text-[#9aa09b]" />
      </span>
      <b className="text-[16px] text-[#10231e]">{title}</b>
      <span className="text-[13px] text-[#67716c] leading-[1.55]">{blurb}</span>
      {st && (
        <span className={`inline-flex items-center gap-[6px] text-[12px] mt-[2px] ${st.ok ? "text-[#23704a]" : "text-[#9a6a14]"}`}>
          {st.ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />} {st.text}
        </span>
      )}
      {info && <span className="text-[11px] text-[#8a8f8b]">{info}</span>}
    </button>
  );
  return (
    <>
      {sum?.overview && (
        <div className="grid grid-cols-4 gap-[12px] mb-[24px] max-md:grid-cols-2">
          {[
            ["Prices set", sum.overview.configured, "text-[#23704a]", "across all services"],
            ["Missing prices", sum.overview.missing, sum.overview.missing ? "text-[#9a6a14]" : "text-[#23704a]", sum.overview.missing ? "customers get a quotation" : "nothing missing"],
            ["Packages switched off", sum.overview.inactive_packages, "text-[#10231e]", "hidden from customers"],
            ["Waiting for approval", sum.overview.pending, sum.overview.pending ? "text-[#9a6a14]" : "text-[#10231e]", "suggested prices not yet live"],
          ].map(([label, n, tone, sub]) => (
            <div key={label} className="bg-white border border-[#e7e3d9] px-[16px] py-[14px]">
              <span className="block text-[11px] text-[#67716c]">{label}</span>
              <b className={`block text-[26px] leading-[1.2] ${tone}`}>{n}</b>
              <span className="block text-[11px] text-[#8a8f8b]">{sub}</span>
            </div>
          ))}
        </div>
      )}
      <h2 className="text-[16px] m-0 mb-[12px]">What would you like to change?</h2>
      <div className="grid grid-cols-3 gap-[16px] max-lg:grid-cols-2 max-sm:grid-cols-1">
        {SERVICES.map((s) => <Card key={s.id} icon={s.icon} title={s.title} blurb={s.blurb} st={status(s.id)} info={meta(s.id)} onClick={() => onOpen(s.id)} />)}
        <Card icon={Receipt} title="Taxes & extra charges" blurb="GST, tolls, parking, waiting time, vehicle decoration and late-night charges." info={meta("taxes")} onClick={() => onOpen("taxes")} />
        <Card icon={Calculator} title="Try a price" blurb="See exactly what a customer would pay for any trip, before they ask." onClick={() => onOpen("preview")} />
      </div>
      <p className="text-[12px] text-[#67716c] mt-[22px] mb-0">
        Need something more detailed — a price for a whole group of vehicles, or a special price for one vehicle?{" "}
        <button type="button" onClick={() => onOpen("more")} className="bg-transparent border-0 p-0 text-[#2a56b8] underline cursor-pointer text-[12px]">More options</button>{" "}· <button type="button" onClick={() => onOpen("history")} className="bg-transparent border-0 p-0 text-[#2a56b8] underline cursor-pointer text-[12px]">Recent price changes</button>
      </p>
    </>
  );
}

export function AdminPricing() {
  const [view, setView] = useState("home");
  const [toast, setToast] = useState(null);
  const [tick, setTick] = useState(0);
  const notify = useCallback((text, type = "ok") => {
    if (type === "ok") setTick((n) => n + 1);
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }, []);
  const open = (v) => { setView(v); window.scrollTo({ top: 0 }); };
  const svc = SERVICES.find((x) => x.id === view);
  return (
    <section>
      <div className="mb-[22px]">
        <h1 className="text-[24px] mb-[5px]">Pricing</h1>
        <p className="m-0 text-[#67716c] text-[13px]">Set what you charge. The website works out every customer price from these numbers — you never have to calculate anything.</p>
      </div>
      {view === "home" && <PricingHome onOpen={open} tick={tick} />}
      {svc && <ServicePage svc={svc} notify={notify} tick={0} onBack={() => open("home")} />}
      {view === "taxes" && (
        <>
          <Back onBack={() => open("home")} />
          <h2 className="text-[20px] mt-0 mb-[6px]">Taxes & extra charges</h2>
          <p className="text-[12px] text-[#67716c] mt-0 mb-[18px] max-w-[760px]">These apply on top of the prices you set for each service.</p>
          <Rules notify={notify} />
          <NightSurchargePanel notify={notify} />
        </>
      )}
      {view === "preview" && (
        <>
          <Back onBack={() => open("home")} />
          <h2 className="text-[20px] mt-0 mb-[6px]">Try a price</h2>
          <p className="text-[12px] text-[#67716c] mt-0 mb-[18px] max-w-[760px]">Pick a trip and see exactly what a customer would be charged. Change a number and the price updates.</p>
          <PricingPreview />
        </>
      )}
      {view === "history" && (
        <>
          <Back onBack={() => open("home")} />
          <h2 className="text-[20px] mt-0 mb-[6px]">Recent price changes</h2>
          <p className="text-[12px] text-[#67716c] mt-0 mb-[18px] max-w-[760px]">Who changed which price, and when.</p>
          <div className="bg-white border border-[#e7e3d9] px-[20px] py-[10px]"><ChangeHistory /></div>
        </>
      )}
      {view === "more" && (
        <>
          <Back onBack={() => open("home")} />
          <h2 className="text-[20px] mt-0 mb-[6px]">More options</h2>
          <p className="text-[12px] text-[#67716c] mt-0 mb-[18px] max-w-[760px]">Most owners never need these. Prices you set for a single vehicle always win over a group price.</p>
          <More title="Prices for a whole group of vehicles (trips out of the city)" text="One per-km price for a group of vehicles, used when a vehicle has no price of its own."><CategoryPrices notify={notify} /></More>
          <More title="Fares for a whole group of vehicles (airport and company trips)" text="Fixed fares for a group of vehicles."><TransferPrices notify={notify} /></More>
          <More title="Extra km price or special per-km price for one vehicle" text="Give a single vehicle its own per-km price, with its own extra-km charge."><VehicleOverrides kind="perkm" notify={notify} /></More>
        </>
      )}
      <Toast msg={toast} />
    </section>
  );
}
