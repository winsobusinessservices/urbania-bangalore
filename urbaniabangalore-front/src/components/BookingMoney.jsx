import { useState } from "react";
import { api } from "../lib/api";
import { fdate, fdt, inr } from "../lib/bookingStatus";
import { Section, btnGold, btnLight, btnPrimary, inputCls } from "./adminBookingUi";

const METHODS = { upi: "UPI", cash: "Cash", bank_transfer: "Bank transfer", card: "Card", other: "Other" };
const KINDS = { advance: "Advance (before the trip)", payment: "Payment", refund: "Refund to customer" };
const APPROVAL = { whatsapp: "WhatsApp", phone: "Phone call", email: "Email", in_person: "In person" };
const PAY_TEXT = {
  unpaid: ["Not paid yet", "text-[#8a5a12]"],
  pending_verification: ["Payment entered, waiting to be verified", "text-[#8a5a12]"],
  partly_paid: ["Partly paid", "text-[#2a56b8]"],
  paid: ["Paid in full", "text-[#23704a]"],
  overpaid: ["Paid more than the bill", "text-[#b94c45]"],
};
export const linkCls = "inline-flex items-center gap-[5px] border-0 bg-transparent p-0 text-[12.5px] text-[#2a56b8] cursor-pointer no-underline hover:underline";
const today = () => new Date().toLocaleDateString("en-CA");
const day = (v) => (v ? fdate(String(v).slice(0, 10)) : "—");

/** ONE money summary: what was agreed, what was added, the final bill, and what is really paid. */
export function BookingSummary({ b, canManage, run, busy, sentQuote }) {
  const inv = b.invoice;
  const [appr, setAppr] = useState({ open: false, method: "whatsapp", note: "" });

  if (!inv) {
    const amount = sentQuote?.total ?? b.total_amount;
    return (
      <div className="bg-white border border-[#e7e3d9] p-[18px] mb-[14px]">
        <div className="text-[11px] text-[#67716c] uppercase tracking-[.06em] mb-[4px]">{sentQuote ? "Price sent to the customer" : b.custom_quote ? "Price" : "Estimated price"}</div>
        <div className="text-[24px] font-bold text-[#10231e]">{b.custom_quote && !sentQuote ? "To be set by you" : inr(amount)}</div>
        <p className="text-[12px] text-[#67716c] m-0 mt-[4px]">{sentQuote ? "This becomes the booking price once the customer accepts and you confirm." : "Nothing has been agreed with the customer yet."}</p>
      </div>
    );
  }
  const final = inv.status === "final";
  const original = Number(inv.original_total ?? inv.total);
  const confirmedExtra = inv.extras_status === "confirmed" ? Number(inv.total) - original : 0;
  const lines = inv.extras_status === "confirmed" ? inv.adjustments || [] : [];
  const pendingLines = inv.extras_status === "pending" ? inv.adjustments || [] : [];
  const paid = Number(inv.paid), balance = Math.max(Number(inv.balance), 0);
  const [ps, psCls] = PAY_TEXT[inv.payment_status] || PAY_TEXT.unpaid;
  const needsApproval = inv.extras_status === "confirmed" && !inv.customer_approved_at;
  const approvalText = inv.customer_approved_at ? `Customer approved via ${APPROVAL[inv.customer_approval_method] || inv.customer_approval_method} on ${fdt(inv.customer_approved_at)}${inv.customer_approval_note ? `. ${inv.customer_approval_note}` : ""}` : "Customer approval not received yet";

  return (
    <div className="bg-white border border-[#e7e3d9] p-[18px] mb-[14px]">
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-[28px] max-md:grid-cols-1">
        <div>
          <div className="text-[11px] text-[#67716c] uppercase tracking-[.06em] mb-[8px]">Booking summary</div>
          <div className="flex justify-between gap-[10px] text-[14px] py-[4px]"><span>Original booking price <span className="text-[11.5px] text-[#67716c]">(accepted)</span></span><b>{inr(original)}</b></div>
          {lines.map((l, i) => <div key={i} className="flex justify-between gap-[10px] text-[14px] py-[4px]"><span>{l.label}</span><b>{Number(l.amount) < 0 ? "−" : ""}{inr(Math.abs(Number(l.amount)))}</b></div>)}
          {pendingLines.map((l, i) => <div key={i} className="flex justify-between gap-[10px] text-[13px] py-[4px] text-[#9a6a14]"><span>{l.label} <i>(not confirmed, not on the bill)</i></span><span>{inr(l.amount)}</span></div>)}
          <div className="flex justify-between gap-[10px] pt-[8px] mt-[6px] border-t border-[#ece9e0] text-[17px] font-bold text-[#10231e]"><span>{final ? "Final invoice amount" : confirmedExtra ? "Bill now" : "Invoice amount"}</span><span>{inr(inv.total)}</span></div>
          {inv.extras_status !== "none" && (
            <p className="text-[12px] text-[#67716c] m-0 mt-[10px] leading-[1.6]">
              Extra charges {inv.extras_status === "confirmed" ? `confirmed by ${inv.extras_confirmed_by_name || "admin"}${inv.extras_confirmed_at ? ` on ${fdt(inv.extras_confirmed_at)}` : ""}` : "are waiting for your confirmation"}.
              {inv.extras_status === "confirmed" && <> <span className={inv.customer_approved_at ? "text-[#23704a]" : "text-[#9a6a14]"}>{approvalText}.</span></>}
            </p>
          )}
          {canManage && needsApproval && !final && !appr.open && <button type="button" className={`${linkCls} mt-[6px]`} onClick={() => setAppr({ ...appr, open: true })}>The customer has approved: record it</button>}
          {canManage && needsApproval && final && !appr.open && <button type="button" className={`${linkCls} mt-[6px]`} onClick={() => setAppr({ ...appr, open: true })}>The customer has approved: record it</button>}
          {appr.open && (
            <div className="flex gap-[8px] items-end flex-wrap mt-[10px]">
              <label className="text-[12px] font-semibold">How did they approve?
                <select className={`${inputCls} mt-[4px] block`} value={appr.method} onChange={(e) => setAppr({ ...appr, method: e.target.value })}>{Object.entries(APPROVAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </label>
              <label className="text-[12px] font-semibold">Note (optional)
                <input className={`${inputCls} mt-[4px] block !w-[220px]`} value={appr.note} onChange={(e) => setAppr({ ...appr, note: e.target.value })} placeholder="e.g. Replied OK on WhatsApp" />
              </label>
              <button type="button" className={btnGold} disabled={!!busy} onClick={async () => { if (await run("approval", () => api.post(`/api/admin/bookings/${b.id}/extras/customer-approval`, { method: appr.method, note: appr.note || undefined }), "Customer approval recorded")) setAppr({ open: false, method: "whatsapp", note: "" }); }}>Save approval</button>
              <button type="button" className={linkCls} onClick={() => setAppr({ ...appr, open: false })}>Cancel</button>
            </div>
          )}
        </div>
        <div className="border-l border-[#ece9e0] pl-[28px] max-md:border-l-0 max-md:pl-0 max-md:border-t max-md:pt-[14px]">
          <div className="text-[11px] text-[#67716c] uppercase tracking-[.06em] mb-[8px]">Payment</div>
          <div className="flex justify-between gap-[10px] text-[14px] py-[4px]"><span>Amount paid <span className="text-[11.5px] text-[#67716c]">(verified)</span></span><b>{inr(paid)}</b></div>
          <div className="flex justify-between gap-[10px] pt-[8px] mt-[6px] border-t border-[#ece9e0] text-[17px] font-bold text-[#10231e]"><span>Balance due</span><span>{inr(balance)}</span></div>
          <p className={`text-[12.5px] font-semibold m-0 mt-[8px] ${psCls}`}>{ps}</p>
          {Number(inv.unverified) > 0 && <p className="text-[12px] text-[#9a6a14] m-0 mt-[2px]">{inr(inv.unverified)} entered, not verified yet</p>}
        </div>
      </div>
    </div>
  );
}

/** Payments: one button to record a payment, and the list of what was entered. Entered money only counts after it is verified. */
export function PaymentSection({ b, canManage, run, busy, open, setOpen }) {
  const inv = b.invoice;
  const [f, setF] = useState({ kind: "payment", amount: "", method: "upi", paid_on: today(), reference: "", note: "" });
  const [voidId, setVoidId] = useState(null);
  const [reason, setReason] = useState("");
  if (!inv) return null;
  const recordedLeft = Number(inv.total) - Number(inv.paid) - Number(inv.unverified);
  const first = Number(inv.paid) + Number(inv.unverified) === 0 && b.status === "confirmed";
  const start = (kind = first ? "advance" : "payment") => { setF({ kind, amount: kind === "refund" ? String(Number(inv.paid) || "") : String(recordedLeft > 0 ? +recordedLeft.toFixed(2) : ""), method: "upi", paid_on: today(), reference: "", note: "" }); setOpen(true); };
  const save = async () => {
    const amount = Number(f.amount);
    if (!(amount > 0)) return run("pay-err", async () => { throw new Error("Enter the amount received."); });
    if (f.method !== "cash" && !f.reference.trim()) return run("pay-err", async () => { throw new Error("Enter the transaction reference so the payment can be verified."); });
    const ok = await run("pay", () => api.post(`/api/admin/bookings/${b.id}/payments`, { kind: f.kind, amount, method: f.method, paid_on: f.paid_on, reference: f.reference.trim() || undefined, note: f.note || undefined }), "Payment entered. Verify it once you have checked the money arrived.");
    if (ok) setOpen(false);
  };
  const doVoid = async (p) => {
    if (reason.trim().length < 3) return run("void-err", async () => { throw new Error("Write a short reason."); });
    if (await run("void", () => api.delete(`/api/admin/bookings/${b.id}/payments/${p.id}`, { data: { reason: reason.trim() } }), "Entry cancelled")) { setVoidId(null); setReason(""); }
  };
  const canRecord = canManage && ["confirmed", "completed"].includes(b.status) && recordedLeft > 0 && !open;

  return (
    <Section title="Payments" right={canRecord ? <button type="button" className={btnGold} disabled={!!busy} onClick={() => start()}>Record Payment</button> : null}>
      {open && (
        <div className="border border-[#e7e3d9] bg-[#fbfaf7] p-[16px] mb-[14px]">
          <p className="text-[12px] text-[#67716c] mt-0 mb-[10px]">It counts as paid only after you verify that the money really arrived.</p>
          <div className="grid grid-cols-3 gap-[12px] max-sm:grid-cols-1">
            <label className="text-[12px] font-semibold">What is this?
              <select className={`${inputCls} mt-[4px]`} value={f.kind} onChange={(e) => start(e.target.value)}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            <label className="text-[12px] font-semibold">Amount (₹)
              <input className={`${inputCls} mt-[4px]`} type="number" min="1" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="e.g. 5000" />
            </label>
            <label className="text-[12px] font-semibold">How was it paid?
              <select className={`${inputCls} mt-[4px]`} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            <label className="text-[12px] font-semibold">Date received
              <input className={`${inputCls} mt-[4px]`} type="date" max={today()} value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} />
            </label>
            <label className="text-[12px] font-semibold">Transaction reference{f.method === "cash" ? " (optional)" : " (required)"}
              <input className={`${inputCls} mt-[4px]`} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder={f.method === "cash" ? "Optional, for example a receipt number" : "e.g. UPI transaction ID or bank UTR number"} />
            </label>
            <label className="text-[12px] font-semibold">Notes (optional)
              <input className={`${inputCls} mt-[4px]`} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Paid by the company" />
            </label>
          </div>
          <div className="flex gap-[14px] items-center mt-[14px]">
            <button type="button" className={btnPrimary} disabled={!!busy} onClick={save}>Save payment</button>
            <button type="button" className={linkCls} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
      {!inv.payments?.length ? <p className="text-[13px] text-[#67716c] m-0">No payment has been entered yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] border-collapse">
            <tbody>
              {inv.payments.map((p) => (
                <tr key={p.id} className={`border-t first:border-0 border-[#f0ede4] ${p.voided_at ? "text-[#9aa19d] line-through" : ""}`}>
                  <td className="py-[8px] pr-[10px] whitespace-nowrap">{day(p.paid_on)}</td>
                  <td className="pr-[10px]">{p.kind === "refund" ? "Refund" : p.kind === "advance" ? "Advance" : "Payment"} · {METHODS[p.method] || p.method}</td>
                  <td className="pr-[10px] text-right font-semibold whitespace-nowrap">{p.kind === "refund" ? "−" : ""}{inr(p.amount)}</td>
                  <td className="pl-[10px] text-[#67716c]">
                    {[p.reference && `Ref ${p.reference}`, p.note].filter(Boolean).join(" · ")}
                    {!p.voided_at && (p.verified_at ? <span className="block text-[#23704a]">Verified {day(p.verified_at)}</span> : <span className="block text-[#9a6a14]">Waiting for verification</span>)}
                    {p.voided_at && <span className="block">Cancelled: {p.void_reason}</span>}
                  </td>
                  <td className="text-right whitespace-nowrap pl-[10px]">
                    {canManage && !p.voided_at && !p.verified_at && <button type="button" className={`${linkCls} mr-[12px] !text-[#23704a] font-semibold`} disabled={!!busy} onClick={() => run("verify", () => api.post(`/api/admin/bookings/${b.id}/payments/${p.id}/verify`, {}), "Payment verified. The customer is told it was received.")}>Verify</button>}
                    {canManage && !p.voided_at && voidId !== p.id && <button type="button" className={`${linkCls} !text-[#b94c45]`} onClick={() => { setVoidId(p.id); setReason(""); }}>Cancel entry</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {voidId && (
            <div className="flex gap-[10px] items-center mt-[10px] flex-wrap">
              <input className={`${inputCls} max-w-[320px]`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this entry wrong? e.g. entered twice" />
              <button type="button" className={btnLight} disabled={!!busy} onClick={() => doVoid(inv.payments.find((x) => x.id === voidId))}>Cancel this entry</button>
              <button type="button" className={linkCls} onClick={() => setVoidId(null)}>Keep it</button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

/** The invoice in four lines, with one button that opens the preview. */
export function InvoiceSection({ b, canManage, onOpen, showButton }) {
  const inv = b.invoice;
  if (!inv) return null;
  const final = inv.status === "final";
  const number = final && inv.final_invoice_number ? inv.final_invoice_number : inv.invoice_number;
  const amount = final ? inv.total : inv.original_total ?? inv.total;
  const [ps, psCls] = PAY_TEXT[inv.payment_status] || PAY_TEXT.unpaid;
  const delivery = inv.sent_at ? `Sent via ${({ whatsapp: "WhatsApp", email: "Email", in_person: "in person", other: "other" })[inv.sent_via] || "—"} on ${day(inv.sent_at)}` : inv.message_prepared_at ? "Message prepared, not confirmed as sent" : "Not sent yet";
  return (
    <Section title="Invoice" right={canManage && showButton ? <button type="button" className={btnGold} onClick={onOpen}>Preview &amp; Send Invoice</button> : null}>
      <div className="grid grid-cols-4 gap-[14px] max-md:grid-cols-2 text-[13px]">
        <div><div className="text-[11px] text-[#67716c] uppercase tracking-[.06em]">Invoice number</div><b>{number}</b>{final && <span className="block text-[11.5px] text-[#67716c]">Final invoice</span>}</div>
        <div><div className="text-[11px] text-[#67716c] uppercase tracking-[.06em]">Invoice amount</div><b>{inr(amount)}</b></div>
        <div><div className="text-[11px] text-[#67716c] uppercase tracking-[.06em]">Delivery</div><b className={inv.sent_at ? "text-[#23704a]" : "text-[#8a5a12]"}>{delivery}</b></div>
        <div><div className="text-[11px] text-[#67716c] uppercase tracking-[.06em]">Payment</div><b className={psCls}>{ps}</b></div>
      </div>
    </Section>
  );
}
