import { useCallback, useEffect, useMemo, useState } from "react";
import { Save, X } from "lucide-react";
import { api } from "../lib/api";

const errMsg = (e) =>
  e.response?.data?.errors?.map((x) => `${x.field}: ${x.message}`).join(", ") ||
  e.response?.data?.message ||
  e.message;

const TYPE = { airport: "FIXED", corporate: "FIXED", wedding: "FIXED", outstation: "PER_KM" };
const GROUP_OF = { airport: "Airport", local: "Local rental", outstation: "Outstation", wedding: "Wedding", corporate: "Corporate" };

// The prices of ONE service, one row per vehicle. Type a number, press Save.
export function PricingGrid({ notify, onSaved, service }) {
  const [vehicles, setVehicles] = useState(null);
  const [pkgs, setPkgs] = useState([]);
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [t, l] = await Promise.all([api.get("/api/admin/pricing/tariffs"), api.get("/api/admin/pricing/local-packages")]);
      setVehicles(t.data.data.vehicles.filter((v) => v.is_active));
      setPkgs(l.data.data.filter((p) => p.is_active));
      setEdits({});
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);

  const cols = useMemo(
    () =>
      [
        { id: "airport", group: "Airport", label: "Price for one trip", unit: "₹ (pickup or drop)", svc: "airport", field: "base_fare" },
        ...pkgs.map((p) => ({ id: `lp${p.id}`, group: "Local rental", label: `${p.hours} hours`, unit: `₹ · includes ${p.included_km} km`, pkg: p })),
        { id: "km", group: "Outstation", label: "Price for each km", unit: "₹ per km", svc: "outstation", field: "per_km_rate" },
        { id: "drv", group: "Outstation", label: "Driver’s daily allowance", unit: "₹ for each day", svc: "outstation", field: "driver_allowance_per_day", aux: true },
        { id: "min", group: "Outstation", label: "Minimum km each day", unit: "km charged per day", svc: "outstation", field: "min_km_per_day", aux: true },
        { id: "wed", group: "Wedding", label: "Price for one day", unit: "₹ per vehicle", svc: "wedding", field: "base_fare" },
        { id: "corp", group: "Corporate", label: "Price for one trip", unit: "₹ per vehicle", svc: "corporate", field: "base_fare" },
      ].filter((c) => c.group === GROUP_OF[service]),
    [pkgs, service],
  );

  const orig = (v, c) => {
    if (c.pkg) {
      const p = c.pkg.prices.find((x) => x.vehicle_id === v.id);
      return p && Number(p.price) > 0 ? String(Number(p.price)) : "";
    }
    const t = v.tariffs[c.svc];
    if (!t) return "";
    const n = Number(t[c.field]);
    return c.aux ? String(n) : n > 0 ? String(n) : "";
  };
  const keyOf = (v, c) => `${v.id}:${c.id}`;
  const valueOf = (v, c) => edits[keyOf(v, c)] ?? orig(v, c);
  const changes = useMemo(() => {
    const out = [];
    for (const v of vehicles || []) for (const c of cols) {
      const k = keyOf(v, c);
      if (k in edits && edits[k].trim() !== orig(v, c)) out.push({ v, c, val: edits[k].trim() });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edits, vehicles, cols]);

  const setCell = (v, c, val) => setEdits((e) => ({ ...e, [keyOf(v, c)]: val }));

  const save = async () => {
    // 1. check every typed number
    for (const { v, c, val } of changes) {
      if (val !== "" && !(Number.isFinite(Number(val)) && Number(val) >= 0)) return notify(`${v.name}: “${val}” is not a valid amount.`, "error");
      if (val !== "" && !c.aux && Number(val) === 0) return notify(`${v.name}: enter an amount above 0, or leave the box empty to remove the price.`, "error");
    }
    // 2. turn the typed numbers into saves
    const ops = [];
    const tariffs = new Map();
    for (const ch of changes.filter((x) => !x.c.pkg)) {
      const k = `${ch.v.id}:${ch.c.svc}`;
      if (!tariffs.has(k)) tariffs.set(k, { v: ch.v, svc: ch.c.svc, fields: {} });
      tariffs.get(k).fields[ch.c.field] = ch.val;
    }
    for (const { v, svc, fields } of tariffs.values()) {
      const main = svc === "outstation" ? "per_km_rate" : "base_fare";
      const ex = v.tariffs[svc];
      const mainVal = main in fields ? fields[main] : ex ? String(Number(ex[main])) : "";
      if (mainVal === "" || Number(mainVal) === 0) {
        if (ex) ops.push({ kind: "remove", label: `${v.name} · ${svc}`, run: () => api.delete(`/api/admin/pricing/tariffs/${v.id}/${svc}`) });
        else if (Object.keys(fields).some((f) => f !== main)) return notify(`${v.name}: enter the price per km first.`, "error");
        continue;
      }
      const sib = vehicles.find((x) => x.tariffs.outstation)?.tariffs.outstation;
      const body = ex
        ? { ...ex }
        : {
            vehicle_id: v.id, service_code: svc, pricing_type: TYPE[svc], per_km_rate: 0, base_fare: 0, included_km: 0, min_billing_days: 1, night_allowance: 0, extra_km_rate: 0,
            waiting_charge_per_hour: 0, extra_hour_rate: 0, is_active: 1,
            min_km_per_day: svc === "outstation" ? Number(sib?.min_km_per_day ?? 0) : 0,
            driver_allowance_per_day: svc === "outstation" ? Number(sib?.driver_allowance_per_day ?? 0) : 0,
          };
      body.vehicle_id = v.id;
      body.service_code = svc;
      body.pricing_type = TYPE[svc];
      for (const [f, val] of Object.entries(fields)) body[f] = Number(val || 0);
      ops.push({ kind: "save", label: `${v.name} · ${svc}`, run: () => api.put("/api/admin/pricing/tariffs", body) });
    }
    const local = new Map();
    for (const ch of changes.filter((x) => x.c.pkg)) {
      const p = ch.c.pkg;
      if (!local.has(p.id)) local.set(p.id, { p, prices: new Map(p.prices.map((x) => [x.vehicle_id, Number(x.price)])) });
      if (ch.val === "") local.get(p.id).prices.delete(ch.v.id);
      else local.get(p.id).prices.set(ch.v.id, Number(ch.val));
    }
    for (const { p, prices } of local.values()) {
      const removed = changes.filter((x) => x.c.pkg?.id === p.id && x.val === "").length;
      ops.push({
        kind: removed ? "remove" : "save", label: `${p.hours} hour package`,
        run: () => api.put(`/api/admin/pricing/local-packages/${p.id}`, { prices: [...prices].map(([vehicle_id, price]) => ({ vehicle_id, price })) }),
      });
    }
    if (!ops.length) return notify("Nothing to save.", "error");
    const removals = changes.filter((x) => x.val === "" && !x.c.aux).length;
    if (removals && !confirm(`${removals} price${removals > 1 ? "s" : ""} will be removed. For those vehicles, customers will get a quotation instead of a price. Continue?`)) return;
    // 3. save
    setBusy(true);
    let done = 0;
    let failed = "";
    for (const op of ops) {
      try {
        await op.run();
        done++;
      } catch (e) {
        failed ||= `${op.label}: ${errMsg(e)}`;
      }
    }
    setBusy(false);
    await load();
    if (failed) notify(`${done ? `${done} saved, but ` : ""}${failed}`, "error");
    else notify(`Saved — ${changes.length} price${changes.length > 1 ? "s" : ""} updated`);
    onSaved?.();
  };

  if (!vehicles) return <p className="text-[#67716c] text-[13px]">Loading prices…</p>;
  return (
    <div>
      <div className="overflow-x-auto bg-white border border-[#e7e3d9]">
        <table className="border-collapse">
          <thead>
            <tr className="text-left">
              <th className="sticky left-0 z-[2] bg-white px-[14px] py-[10px] text-[12px] text-[#67716c] font-medium min-w-[190px]">Vehicle</th>
              {cols.map((c) => (
                <th key={c.id} className="px-[10px] py-[10px] text-right font-normal align-bottom min-w-[140px]">
                  <span className="block text-[12px] text-[#10231e] font-medium">{c.label}</span>
                  <span className="block text-[10px] text-[#8a8f8b]">{c.unit}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => (
              <tr key={v.id} className="border-t border-[#eee]">
                <td className="sticky left-0 z-[1] bg-white px-[14px] py-[8px]">
                  <b className="block text-[13px] text-[#10231e]">{v.name}</b>
                  <span className="text-[11px] text-[#8a8f8b]">{v.seats} seats</span>
                </td>
                {cols.map((c) => {
                  const t = c.pkg ? null : v.tariffs[c.svc];
                  const off = !!t && !t.is_active;
                  const k = keyOf(v, c);
                  const changed = k in edits && edits[k].trim() !== orig(v, c);
                  const disabled = !!c.aux && !t;
                  return (
                    <td key={c.id} className="px-[10px] py-[6px] text-right">
                      <input
                        type="number" min="0" inputMode="decimal" placeholder="—" disabled={disabled}
                        aria-label={`${v.name}, ${c.group} ${c.label}`}
                        title={disabled ? "Enter the price per km first" : off ? "A price is saved but switched off, so customers don’t see it. Switch it on under Advanced." : ""}
                        value={valueOf(v, c)} onChange={(e) => setCell(v, c, e.target.value)}
                        className={`w-[120px] text-right border px-[10px] py-[10px] text-[14px] outline-none focus:border-[#10231e] disabled:bg-[#f3f3f1] disabled:cursor-not-allowed ${changed ? "border-[#c9a469] bg-[#fdf6e6]" : off ? "border-[#e8c98a] bg-[#fff9ec]" : "border-[#d8d5cc] bg-white"}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-[#67716c] mt-[10px] mb-0 leading-[1.7]">
        <b>Empty box</b> = no price set, so the customer is told a quotation will follow. &nbsp;·&nbsp;
        <span className="inline-block w-[10px] h-[10px] bg-[#fdf6e6] border border-[#c9a469] align-middle mr-[5px]" />Gold = changed, not saved yet &nbsp;·&nbsp;
        <span className="inline-block w-[10px] h-[10px] bg-[#fff9ec] border border-[#e8c98a] align-middle mr-[5px]" />Amber = price saved but switched off, so customers can’t see it.
      </p>
      {changes.length > 0 && (
        <div className="sticky bottom-0 z-[3] mt-[14px] bg-[#10231e] text-white px-[18px] py-[12px] flex items-center justify-between gap-[12px] flex-wrap shadow-[0_-4px_16px_rgba(0,0,0,.12)]">
          <span className="text-[13px]">{changes.length} unsaved change{changes.length > 1 ? "s" : ""}</span>
          <div className="flex gap-[8px]">
            <button type="button" className="inline-flex items-center gap-[7px] bg-transparent border border-white/40 text-white px-[14px] py-[9px] text-[12px] cursor-pointer" onClick={() => setEdits({})} disabled={busy}><X size={13} /> Discard</button>
            <button type="button" className="inline-flex items-center gap-[7px] bg-[#c69a59] border border-[#c69a59] text-[#10231e] px-[16px] py-[9px] text-[13px] font-semibold cursor-pointer disabled:opacity-60" onClick={save} disabled={busy}><Save size={14} /> {busy ? "Saving…" : "Save changes"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
