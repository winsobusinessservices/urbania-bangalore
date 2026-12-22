import { useCallback, useEffect, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { api } from "../lib/api";

const errMsg = (e) =>
  e.response?.data?.errors?.map((x) => `${x.field}: ${x.message}`).join(", ") || e.response?.data?.message || e.message;
const inputCls = "w-full border border-[#d8d5cc] bg-white px-[10px] py-[10px] text-[14px] text-right outline-none focus:border-[#10231e]";
const btnDark = "inline-flex items-center gap-[7px] bg-[#10231e] border border-[#10231e] text-white px-[14px] py-[9px] text-[12px] font-medium cursor-pointer disabled:opacity-50";
const btnDanger = "inline-flex items-center gap-[7px] bg-[#fdf0f0] border-0 text-[#b94c45] px-[12px] py-[9px] text-[12px] cursor-pointer disabled:opacity-50";

/* ---- Hourly rental: what a vehicle charges for going over the package ---- */
function ExtraRow({ v, notify, onSaved }) {
  const [km, setKm] = useState(v.extra ? String(Number(v.extra.extra_km_rate) || "") : "");
  const [hr, setHr] = useState(v.extra ? String(Number(v.extra.extra_hour_rate) || "") : "");
  const [busy, setBusy] = useState(false);
  const dirty = km !== (v.extra ? String(Number(v.extra.extra_km_rate) || "") : "") || hr !== (v.extra ? String(Number(v.extra.extra_hour_rate) || "") : "");
  const save = async () => {
    if ([km, hr].some((x) => x !== "" && !(Number(x) >= 0))) return notify("Enter a valid amount (0 or more).", "error");
    if (!(Number(km) > 0) && !(Number(hr) > 0)) return notify("Enter a price for each extra km or each extra hour, or use Remove.", "error");
    setBusy(true);
    try {
      await api.put(`/api/admin/pricing/local-extras/${v.id}`, { extra_km_rate: Number(km || 0), extra_hour_rate: Number(hr || 0) });
      notify(`${v.name}: extra charges saved`);
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm(`Remove ${v.name}’s own extra charges? It will use the package’s default extra charges again.`)) return;
    try {
      await api.delete(`/api/admin/pricing/local-extras/${v.id}`);
      notify(`${v.name}: back to the package default`);
      await onSaved();
    } catch (e) {
      notify(errMsg(e), "error");
    }
  };
  return (
    <tr className="border-t border-[#eee]">
      <td className="py-[8px] pr-[12px]"><b className="block text-[13px] text-[#10231e]">{v.name}</b><span className="text-[11px] text-[#8a8f8b]">{v.extra ? "Own charges" : "Uses the package default"}</span></td>
      <td className="px-[8px] py-[8px] w-[150px]"><input type="number" min="0" className={inputCls} value={km} onChange={(e) => setKm(e.target.value)} placeholder="e.g. 25" aria-label={`${v.name}: price for each extra km`} /></td>
      <td className="px-[8px] py-[8px] w-[150px]"><input type="number" min="0" className={inputCls} value={hr} onChange={(e) => setHr(e.target.value)} placeholder="e.g. 200" aria-label={`${v.name}: price for each extra hour`} /></td>
      <td className="py-[8px] pl-[8px] whitespace-nowrap">
        <button type="button" className={btnDark} disabled={busy || !dirty} onClick={save}><Save size={13} /> Save</button>{" "}
        {v.extra && <button type="button" className={btnDanger} onClick={remove}><Trash2 size={13} /> Remove</button>}
      </td>
    </tr>
  );
}

export function LocalExtras({ notify }) {
  const [vs, setVs] = useState(null);
  const load = useCallback(async () => {
    try {
      setVs((await api.get("/api/admin/pricing/local-extras")).data.data);
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (!vs) return <p className="text-[13px] text-[#67716c]">Loading…</p>;
  return (
    <>
      <p className="text-[12px] text-[#67716c] leading-[1.6] mt-0 mb-[12px] max-w-[760px]">
        If a customer drives more km or uses more hours than their package, they pay these prices for the extra. Leave a vehicle alone to use the package’s own extra charges. Example: Innova ₹25 for each extra km and ₹200 for each extra hour.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse min-w-[560px]">
          <thead><tr className="text-left text-[11px] text-[#67716c]"><th className="py-[6px] font-normal">Vehicle</th><th className="px-[8px] font-normal text-right">Each extra km (₹)</th><th className="px-[8px] font-normal text-right">Each extra hour (₹)</th><th /></tr></thead>
          <tbody>{vs.map((v) => <ExtraRow key={`${v.id}-${v.extra?.extra_km_rate}-${v.extra?.extra_hour_rate}`} v={v} notify={notify} onSaved={load} />)}</tbody>
        </table>
      </div>
    </>
  );
}

/* ---- Trips out of the city: charge for the empty drive back on one-way trips (off by default) ---- */
export function OnewayReturnPanel({ notify }) {
  const [rule, setRule] = useState(undefined);
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = (await api.get("/api/admin/pricing/rules")).data.data.find((x) => x.rule_key === "oneway_return_charge") ?? null;
      setRule(r);
      setV(r && Number(r.value) > 0 ? String(Number(r.value)) : "");
    } catch (e) {
      notify(errMsg(e), "error");
    }
  }, [notify]);
  useEffect(() => {
    load();
  }, [load]);
  if (rule === undefined) return null;
  const save = async () => {
    const n = Number(v || 0);
    if (!(n >= 0 && n <= 100)) return notify("Enter a number between 0 and 100.", "error");
    setBusy(true);
    try {
      if (rule) await api.put(`/api/admin/pricing/rules/${rule.id}`, { value: n, is_active: n > 0 ? 1 : 0 });
      else await api.post("/api/admin/pricing/rules", { rule_key: "oneway_return_charge", label: "One-way return charge", value_type: "percent", value: n, service_code: "outstation", is_active: n > 0 ? 1 : 0 });
      notify(n > 0 ? "Return trip charge saved" : "Return trip charge switched off");
      await load();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="max-w-[560px]">
      <p className="text-[12px] text-[#67716c] leading-[1.6] mt-0 mb-[12px]">
        A one-way customer normally pays only for the km they travel. If you also want to charge for the driver’s empty drive back, enter a percentage of the one-way distance. For example, <b>50</b> means half the one-way km are charged again. It appears as its own line in the price. Enter 0 for no charge (this is how it is now).
      </p>
      <label className="block text-[12px] text-[#10231e]">Return trip charge (% of the one-way distance)
        <input type="number" min="0" max="100" className={`${inputCls} mt-[6px] max-w-[200px] !text-left`} value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. 50" />
      </label>
      <div className="mt-[14px]"><button type="button" className={btnDark} disabled={busy} onClick={save}><Save size={13} /> {busy ? "Saving…" : "Save"}</button></div>
    </div>
  );
}

/* ---- Who changed which price ---- */
const when = (s) => (s ? new Date(String(s).replace(" ", "T")).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
export function ChangeHistory() {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    api.get("/api/admin/pricing/history").then((r) => setRows(r.data.data)).catch(() => setRows([]));
  }, []);
  if (!rows) return <p className="text-[13px] text-[#67716c]">Loading…</p>;
  if (!rows.length) return <p className="text-[13px] text-[#67716c] m-0">No price changes have been recorded yet. From now on, every saved change appears here.</p>;
  return (
    <ul className="list-none m-0 p-0">
      {rows.map((r) => (
        <li key={r.id} className="flex justify-between gap-[14px] py-[9px] border-b border-[#f1eee6] text-[13px]">
          <span className="text-[#10231e]">{r.summary}<span className="text-[#8a8f8b]"> · {r.admin_name || "an admin"}</span></span>
          <span className="text-[#8a8f8b] whitespace-nowrap text-[12px]">{when(r.created_at)}</span>
        </li>
      ))}
    </ul>
  );
}
