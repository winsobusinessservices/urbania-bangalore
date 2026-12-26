import { useState } from "react";
import { api, apiError } from "../lib/api";
import { Dialog, inputCls } from "./adminBookingUi";

/** Send the trip details (customer, time, pickup, Google Maps links) to the driver on WhatsApp before the trip. */
export function DriverMessageDialog({ b, onClose, onPrepared }) {
  const [name, setName] = useState(b.driver_name || "");
  const [mobile, setMobile] = useState(b.driver_mobile ? String(b.driver_mobile).replace(/^91(?=\d{10}$)/, "") : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState(null); // { text, link } once prepared

  const prepare = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await api.post("/api/admin/bookings/" + b.id + "/driver-message", { driver_name: name.trim(), driver_mobile: mobile.trim() });
      setMsg(r.data.data);
      onPrepared?.();
    } catch (e) {
      setErr(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  if (msg) {
    return (
      <Dialog title="Send to the driver" width={560} confirmLabel="Open WhatsApp" cancelLabel="Close" onCancel={onClose}
        onConfirm={() => { window.open(msg.link, "_blank", "noopener"); }}>
        <p className="m-0 mb-[8px]">This message is ready for <b>{name}</b>. Press “Open WhatsApp”, check the message and press send.</p>
        <pre className="whitespace-pre-wrap font-[inherit] text-[12px] bg-[#f7f5ef] border border-[#e7e3d9] p-[12px] m-0 max-h-[300px] overflow-auto">{msg.text}</pre>
        <p className="text-[12px] text-[#67716c] mt-[10px] mb-0">The map links open Google Maps on the driver’s phone.</p>
      </Dialog>
    );
  }
  return (
    <Dialog title="Send trip details to the driver" confirmLabel="Prepare message" busy={busy} disabled={name.trim().length < 2 || mobile.replace(/\D/g, "").length < 10} onCancel={onClose} onConfirm={prepare}>
      <p className="m-0 mb-[12px]">The driver gets the customer’s name and phone, the date and time, the pickup and drop, and Google Maps links.</p>
      <label className="block text-[12px] font-semibold mb-[10px]">Driver name
        <input className={inputCls + " mt-[4px]"} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ramesh" />
      </label>
      <label className="block text-[12px] font-semibold">Driver’s WhatsApp number
        <input className={inputCls + " mt-[4px]"} inputMode="tel" value={mobile} maxLength={20} onChange={(e) => setMobile(e.target.value)} placeholder="e.g. 98765 43210" />
      </label>
      {err && <p className="text-[12px] text-[#b94c45] mt-[10px] mb-0">{err}</p>}
    </Dialog>
  );
}
