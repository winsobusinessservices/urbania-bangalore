import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, Search } from "lucide-react";
import { api, apiError } from "../lib/api";
import { BookingCard } from "./BookingCard";
import { btnLight, inputCls } from "./adminBookingUi";

const TABS = [
  ["", "All"],
  ["new", "New Request"],
  ["pending_confirmation", "Checking Availability"],
  ["quote_sent", "Price Sent"],
  ["confirmed", "Confirmed"],
  ["completed", "Trip Completed"],
  ["rejected,cancelled", "Rejected / Cancelled"],
];

/* ---------------------------------------------------------------------- list */
export function AdminBookings() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "";
  const legacyOpen = params.get("open"); // old links: /admin/bookings?open=ID
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (legacyOpen) nav(`/admin/bookings/${legacyOpen}`, { replace: true });
  }, [legacyOpen, nav]);
  const size = 12;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = { page, size };
      if (status) p.status = status;
      if (q.trim()) p.q = q.trim();
      setData((await api.get("/api/admin/bookings", { params: p })).data.data);
      setError("");
    } catch (e) {
      setError(apiError(e));
    } finally {
      setLoading(false);
    }
  }, [page, status, q]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const setTab = (v) => {
    setPage(1);
    const n = new URLSearchParams(params);
    if (v) n.set("status", v);
    else n.delete("status");
    n.delete("open");
    setParams(n);
  };
  const open = (id) => nav(`/admin/bookings/${id}`);
  const count = (v) => (v ? v.split(",").reduce((s, k) => s + (data?.counts?.[k] || 0), 0) : Object.values(data?.counts || {}).reduce((a, b) => a + b, 0));
  const pages = data ? Math.max(1, Math.ceil(data.total / size)) : 1;

  return (
    <div>
      <div className="mb-[18px]">
        <h1 className="text-[24px] mb-[5px]">Bookings</h1>
        <p className="m-0 text-[#67716c] text-[13px]">New requests are shown first. Open a booking and follow the steps on the page.</p>
      </div>

      <div className="flex gap-[8px] flex-wrap mb-[14px]">
        {TABS.map(([v, t]) => (
          <button key={v || "all"} onClick={() => setTab(v)} className={`px-[14px] py-[9px] text-[13px] border cursor-pointer ${status === v ? "bg-[#10231e] border-[#10231e] text-white" : "bg-white border-[#d8d5cc] text-[#10231e]"}`}>
            {t} {data && <span className={status === v ? "text-white/70" : "text-[#67716c]"}>({count(v)})</span>}
          </button>
        ))}
      </div>

      <div className="relative max-w-[420px] mb-[16px]">
        <Search size={15} className="absolute left-[12px] top-1/2 -translate-y-1/2 text-[#9aa39e]" />
        <input className={`${inputCls} !pl-[34px]`} placeholder="Find by booking no., name or mobile" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>

      {error && <p className="text-[#b94c45] text-[13px]">{error}</p>}
      {loading && !data && <p className="text-[13px] text-[#67716c] flex items-center gap-[8px]"><Loader2 size={14} className="animate-spin" /> Loading…</p>}
      {data && !data.items.length && (
        <div className="bg-white border border-dashed border-[#d8d5cc] p-[28px] text-center text-[13px] text-[#67716c]">
          {q || status ? "No bookings match this search." : "No booking requests yet. They will appear here when customers use the website."}
        </div>
      )}
      <div className="grid grid-cols-3 gap-[14px] max-xl:grid-cols-2 max-md:grid-cols-1">
        {data?.items.map((b) => <BookingCard key={b.id} b={b} onOpen={open} />)}
      </div>

      {data && data.total > size && (
        <div className="flex items-center justify-between mt-[16px] text-[13px] text-[#67716c]">
          <span>{data.total} bookings · page {page} of {pages}</span>
          <div className="flex gap-[8px]">
            <button className={`${btnLight} !py-[8px]`} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className={`${btnLight} !py-[8px]`} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}

    </div>
  );
}
