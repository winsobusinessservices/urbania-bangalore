import { ArrowRight, CalendarDays, Car, Users } from "lucide-react";
import { STATUS_INFO, SERVICE_LABELS, fdate, inr, nextActionLabel, short, waitingNote } from "../lib/bookingStatus";

export function StatusBadge({ status }) {
  const s = STATUS_INFO[status] || { label: status, color: "bg-[#eee] text-[#555]" };
  return <span className={`inline-block px-[10px] py-[4px] text-[11px] font-medium ${s.color}`}>{s.label}</span>;
}

/** One booking as a simple card: who, where, when, which vehicle, how much, and the next step. */
export function BookingCard({ b, onOpen }) {
  const note = waitingNote(b);
  const urgent = b.status === "new" || (b.status === "quote_sent" && b.customer_accepted_at);
  return (
    <div className={`bg-white border p-[16px] flex flex-col gap-[10px] ${urgent ? "border-[#c9a469] shadow-[0_0_0_1px_#c9a469]" : "border-[#e7e3d9]"}`}>
      <div className="flex items-start justify-between gap-[8px]">
        <div>
          <b className="text-[13px]">{b.reference}</b>
          <div className="text-[12px] text-[#67716c]">{SERVICE_LABELS[b.service_code] || b.service_code}</div>
        </div>
        <div className="flex flex-col items-end gap-[4px]">
          <StatusBadge status={b.status} />
          {note && <span className="text-[11px] text-[#67716c]">{note}</span>}
        </div>
      </div>
      <div>
        <div className="text-[15px] font-medium text-[#10231e]">{b.customer_name}</div>
        <div className="text-[13px] text-[#10231e] mt-[2px]">
          {short(b.pickup) || "—"} <ArrowRight size={12} className="inline text-[#b48648] mx-[2px]" /> {short(b.destination) || "—"}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-[14px] gap-y-[4px] text-[12px] text-[#67716c]">
        <span className="flex items-center gap-[5px]"><CalendarDays size={13} /> {fdate(b.start_date)}{b.start_time ? `, ${String(b.start_time).slice(0, 5)}` : ""}</span>
        <span className="flex items-center gap-[5px]"><Users size={13} /> {b.passengers} passengers</span>
        {b.vehicles && <span className="flex items-center gap-[5px]"><Car size={13} /> {b.vehicles}</span>}
      </div>
      <div className="flex items-center justify-between gap-[10px] pt-[10px] border-t border-[#f0ede4] mt-auto">
        <div>
          <div className="text-[11px] text-[#67716c]">{b.invoice_status === "final" ? "Final amount" : b.invoice_total != null ? "Booking amount" : "Estimated fare"}</div>
          <b className="text-[15px]">{b.invoice_total != null ? inr(b.invoice_total) : b.custom_quote || b.total_amount == null ? <span className="text-[#9a6a14] text-[13px]">Price needed</span> : inr(b.total_amount)}</b>
        </div>
        <button onClick={() => onOpen(b.id)} className={`px-[16px] py-[10px] text-[13px] font-medium cursor-pointer border ${urgent ? "bg-[#10231e] text-white border-[#10231e]" : "bg-white text-[#10231e] border-[#d8d5cc]"}`}>
          {nextActionLabel(b)}
        </button>
      </div>
    </div>
  );
}
