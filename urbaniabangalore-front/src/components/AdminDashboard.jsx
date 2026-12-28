import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useUser } from "../context/UserContext";
import { BookingCard } from "./BookingCard";

// Each tile jumps to the matching list of bookings.
const TILES = [
  ["new_requests", "New requests", "Need your attention", "new", "text-[#2a56b8]"],
  ["price_sent", "Price sent", "Waiting for the customer", "quote_sent", "text-[#6a3fb0]"],
  ["confirmed", "Confirmed", "Booked trips", "confirmed", "text-[#23704a]"],
  ["upcoming", "Upcoming trips", "Confirmed, not yet done", "confirmed", "text-[#23704a]"],
  ["today", "Today's trips", "Starting today", "", "text-[#9a6a14]"],
  ["completed", "Trips completed", "All finished trips", "completed", "text-[#1d6b73]"],
];

function Section({ title, hint, items, onOpen, empty }) {
  return (
    <div className="mb-[28px]">
      <h2 className="text-[16px] mb-[2px]">{title}</h2>
      <p className="text-[12px] text-[#67716c] mt-0 mb-[12px]">{hint}</p>
      {items.length ? (
        <div className="grid grid-cols-3 gap-[14px] max-xl:grid-cols-2 max-md:grid-cols-1">
          {items.map((b) => <BookingCard key={b.id} b={b} onOpen={onOpen} />)}
        </div>
      ) : (
        <div className="bg-white border border-dashed border-[#d8d5cc] p-[18px] text-[13px] text-[#67716c]">{empty}</div>
      )}
    </div>
  );
}

export function AdminDashboard() {
  const nav = useNavigate();
  const { user } = useUser();
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get("/api/admin/dashboard").then((r) => setD(r.data.data)).catch((e) => setErr(apiError(e)));
  }, []);

  const open = (id) => nav(`/admin/bookings/${id}`);
  if (err) return <p className="text-[#b94c45] text-[13px]">{err}</p>;
  if (!d) return <p className="text-[#67716c] text-[13px]">Loading…</p>;
  const c = d.counts;

  return (
    <section>
      <div className="mb-[22px]">
        <h1 className="text-[24px] mb-[5px]">Welcome, {user?.name || "Admin"}</h1>
        <p className="m-0 text-[#67716c] text-[13px]">
          {c.new_requests > 0 ? `You have ${c.new_requests} new request${c.new_requests > 1 ? "s" : ""} waiting for a reply.` : "No new requests right now."}
        </p>
      </div>

      {d.pending_prices > 0 && (
        <Link to="/admin/pricing" className="no-underline flex items-start gap-[10px] bg-[#fdf1dc] border border-[#f0d9a8] text-[#6b4a0b] p-[14px] mb-[22px] text-[13px] leading-[1.5]">
          <AlertTriangle size={17} className="shrink-0 mt-[1px]" />
          <span><b>{d.pending_prices} suggested price{d.pending_prices > 1 ? "s are" : " is"} waiting for your approval.</b> Customers will be told “price in your quotation” until you approve them. Open Pricing →</span>
        </Link>
      )}

      <div className="grid grid-cols-6 gap-[12px] mb-[30px] max-xl:grid-cols-3 max-sm:grid-cols-2">
        {TILES.map(([key, title, sub, status, color]) => (
          <button key={key} onClick={() => nav(status ? `/admin/bookings?status=${status}` : "/admin/bookings")} className="text-left bg-white border border-[#e7e3d9] p-[16px] cursor-pointer hover:border-[#c9a469]">
            <b className={`block text-[28px] font-semibold ${color}`}>{c[key] ?? 0}</b>
            <span className="block text-[13px] text-[#10231e] font-medium mt-[2px]">{title}</span>
            <span className="block text-[11px] text-[#67716c] mt-[2px]">{sub}</span>
          </button>
        ))}
      </div>

      <Section title="New requests" hint="Customers asking for a price. Reply to these first." items={d.lists.new_requests} onOpen={open} empty="No new requests. You are all caught up." />
      <Section title="Waiting for the customer" hint="You sent a price. Customers who accepted are shown first — confirm those." items={d.lists.awaiting_customer} onOpen={open} empty="No prices are waiting for a reply." />
      <Section title="Today's trips" hint="Trips that start today." items={d.lists.today} onOpen={open} empty="No trips today." />
      <Section title="Upcoming trips" hint="Confirmed trips, soonest first." items={d.lists.upcoming} onOpen={open} empty="No upcoming confirmed trips." />
    </section>
  );
}
