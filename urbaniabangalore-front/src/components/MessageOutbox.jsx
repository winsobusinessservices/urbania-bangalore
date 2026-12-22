import { useCallback, useEffect, useState } from "react";
import { Check, MessageCircle } from "lucide-react";
import { api, apiError } from "../lib/api";
import { fdt } from "../lib/bookingStatus";
import { btnLight, Section } from "./adminBookingUi";

const EVENT_LABEL = {
  booking_created: "Request received",
  checking_availability: "We are checking availability",
  quotation_shared: "Your price",
  customer_accepted: "Thanks for accepting",
  booking_confirmed: "Booking confirmed + invoice",
  booking_rejected: "Request declined",
  booking_cancelled: "Booking cancelled",
  trip_completed: "Thank you + invoice",
  trip_reminder: "Trip reminder",
  invoice_sent: "Invoice",
  additional_charges: "Extra charges to approve",
  payment_received: "Payment received",
};

/**
 * The WhatsApp messages for one booking. While WhatsApp is not connected to the server,
 * each message waits here with a button that opens WhatsApp with the text already written.
 */
export function MessageOutbox({ bookingId, version, toast }) {
  const [items, setItems] = useState(null);
  const [open, setOpen] = useState(null);
  const [show, setShow] = useState(false); // collapsed by default; the title still shows how many are waiting

  const load = useCallback(async () => {
    try {
      const r = await api.get("/api/admin/notifications", { params: { booking_id: bookingId, channel: "whatsapp", audience: "customer" } });
      setItems(r.data.data);
    } catch {
      setItems([]);
    }
  }, [bookingId]);
  useEffect(() => {
    load();
  }, [load, version]);

  if (!items?.length) return null;
  const pending = items.filter((m) => m.status === "pending");
  const expanded = show;
  const markSent = async (m) => {
    try {
      await api.patch(`/api/admin/notifications/${m.id}/sent`);
      toast("Marked as sent");
      load();
    } catch (e) {
      toast(apiError(e), "error");
    }
  };

  return (
    <Section
      title={pending.length ? `Communication history · ${pending.length} to send` : "Communication history"}
      right={<button type="button" className="bg-transparent border-0 p-0 text-[12.5px] text-[#2a56b8] cursor-pointer hover:underline" onClick={() => setShow(!expanded)}>{expanded ? "Hide" : `Show (${items.length})`}</button>}
      className={pending.length ? "!border-[#25a366] !bg-[#f1faf5]" : ""}
    >
      {expanded && pending.length > 0 && <p className="text-[12px] text-[#33403b] mt-0 mb-[10px]">The customer is kept informed on WhatsApp. Tap <b>Send on WhatsApp</b>, check the message and press send in WhatsApp. Then tap <b>Mark as sent</b>.</p>}
      {expanded && items.map((m) => (
        <div key={m.id} className="border-t first:border-0 border-[#e3e8e4] py-[10px]">
          <div className="flex items-center justify-between gap-[8px] flex-wrap">
            <div className="text-[13px]">
              <b>{EVENT_LABEL[m.event] || m.event}</b>
              <span className="text-[11px] text-[#67716c] ml-[8px]">{fdt(m.created_at)}</span>
            </div>
            {m.status === "pending" ? (
              <div className="flex gap-[8px] flex-wrap">
                {m.link && (
                  <a className="inline-flex items-center gap-[6px] no-underline bg-[#209e5e] text-white px-[14px] py-[9px] text-[12px] font-semibold" target="_blank" rel="noreferrer" href={m.link}><MessageCircle size={14} /> Send on WhatsApp</a>
                )}
                <button className={`${btnLight} !py-[8px] !px-[12px] !text-[12px]`} onClick={() => markSent(m)}><Check size={13} /> Mark as sent</button>
              </div>
            ) : m.status === "sent" ? (
              <span className="text-[11px] px-[8px] py-[3px] bg-[#e1f3e8] text-[#23704a]">Sent</span>
            ) : (
              <span className="text-[11px] px-[8px] py-[3px] bg-[#fbe6e4] text-[#b0382f]" title={m.error || ""}>Failed</span>
            )}
          </div>
          <button className="bg-transparent border-0 p-0 mt-[4px] text-[11px] text-[#2a56b8] cursor-pointer underline" onClick={() => setOpen(open === m.id ? null : m.id)}>{open === m.id ? "Hide message" : "Read message"}</button>
          {open === m.id && <pre className="whitespace-pre-wrap font-[inherit] text-[12px] bg-white border border-[#e7e3d9] p-[10px] mt-[6px] mb-0">{m.text}</pre>}
        </div>
      ))}
    </Section>
  );
}
