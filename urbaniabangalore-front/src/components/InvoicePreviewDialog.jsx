import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api, apiUrl } from "../lib/api";
import { btnGold, btnLight, inputCls } from "./adminBookingUi";
import { linkCls } from "./BookingMoney";

const VIA = { whatsapp: "WhatsApp", email: "Email", in_person: "In person", other: "Other" };

/** Look at the invoice PDF, then send it. Preparing the message and confirming it was really sent are two honest steps. */
export function InvoicePreviewDialog({ b, run, busy, onClose }) {
  const inv = b.invoice;
  const [via, setVia] = useState("whatsapp");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  const final = inv.status === "final";
  const number = final && inv.final_invoice_number ? inv.final_invoice_number : inv.invoice_number;
  const pdf = apiUrl(`/api/bookings/${b.reference}/invoice.pdf?token=${b.access_token}${final ? "" : "&doc=original"}`);
  const prepared = !!inv.message_prepared_at, sent = !!inv.sent_at;

  // The PDF is fetched and shown from a local copy (blob). Showing the backend's own address inside this page is blocked by
  // the browser's framing rules when the backend lives on another address, and a blob always works. It also refreshes
  // after a payment is saved, so the balance on the PDF is current.
  const [blobUrl, setBlobUrl] = useState("");
  const [pdfErr, setPdfErr] = useState("");
  const stamp = (inv.payments || []).map((p) => p.id + ":" + (p.verified_at || "") + (p.voided_at || "")).join(",") + "|" + (inv.sent_at || "") + "|" + inv.total;
  useEffect(() => {
    let dead = false, made = "";
    setPdfErr("");
    api.get(pdf, { responseType: "blob" })
      .then((r) => { if (dead) return; made = URL.createObjectURL(new Blob([r.data], { type: "application/pdf" })); setBlobUrl(made); })
      .catch(() => { if (!dead) setPdfErr("The invoice could not be loaded. Please close this window and try again."); });
    return () => { dead = true; if (made) URL.revokeObjectURL(made); };
  }, [pdf, stamp]);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-[12px] sm:p-[16px]">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Invoice preview" className="relative bg-white w-full max-w-[860px] max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-[20px] py-[14px] border-b border-[#ece9e0]">
          <h3 className="!text-[16px] m-0">{final ? "Final invoice" : "Invoice"} {number}</h3>
          <button type="button" className={linkCls} onClick={onClose}>Close</button>
        </div>
        <div className="relative flex-1 min-h-[420px] bg-[#f4f2ec]">
          {!loaded && !pdfErr && <div className="absolute inset-0 grid place-items-center text-[13px] text-[#67716c]"><Loader2 size={18} className="animate-spin" /></div>}
          {pdfErr && <p className="absolute inset-0 grid place-items-center text-[13px] text-[#b94c45] m-0 p-[20px] text-center">{pdfErr}</p>}
          {blobUrl && <iframe title="Invoice PDF" src={blobUrl} onLoad={() => setLoaded(true)} className="w-full h-[62vh] border-0" />}
        </div>
        <div className="px-[20px] py-[14px] border-t border-[#ece9e0] flex items-center gap-[12px] flex-wrap">
          {sent ? (
            <span className="text-[13px] text-[#23704a]">Already marked as sent via {VIA[inv.sent_via] || "—"}.</span>
          ) : !prepared ? (
            <>
              <button type="button" className={btnGold} disabled={!!busy} onClick={() => run("invoice-send", () => api.post(`/api/admin/bookings/${b.id}/invoice/send`), "Message prepared. Send it from Communication history, then come back and press “I have sent it”.")}>Prepare message for the customer</button>
              <span className="text-[12px] text-[#67716c]">Nothing is sent yet. The message waits in Communication history.</span>
            </>
          ) : (
            <>
              <select className={`${inputCls} !w-auto`} value={via} onChange={(e) => setVia(e.target.value)} aria-label="How did you send it?">{Object.entries(VIA).map(([k, v]) => <option key={k} value={k}>Sent by {v}</option>)}</select>
              <button type="button" className={btnGold} disabled={!!busy} onClick={async () => { if (await run("invoice-sent", () => api.post(`/api/admin/bookings/${b.id}/invoice/mark-sent`, { via }), "Marked as sent")) onClose(); }}>I have sent it</button>
              <span className="text-[12px] text-[#67716c]">Send the prepared message first, then confirm here.</span>
            </>
          )}
          <span className="flex-1" />
          <a className={linkCls} href={pdf} download={`${number}.pdf`}>Download PDF</a>
          <button type="button" className={btnLight} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
