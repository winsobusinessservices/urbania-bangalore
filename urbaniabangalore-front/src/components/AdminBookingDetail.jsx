import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Lock, MessageCircle, MoreHorizontal, Phone, Plus, Trash2 } from "lucide-react";
import { api, apiError, apiUrl } from "../lib/api";
import { useUser } from "../context/UserContext";
import { StatusBadge } from "./BookingCard";
import { RouteMap } from "./RouteMap";
import { MessageOutbox } from "./MessageOutbox";
import { ContractCalculator } from "./CorporateContractCalc";
import { SERVICE_LABELS, fdate, fdt, inr, mins } from "../lib/bookingStatus";
import { Dialog, ENGINE_TEXT, Row, Section, Toast, btnGold, btnLight, btnPrimary, friendly, inputCls, waLink } from "./adminBookingUi";
import { BookingSummary, InvoiceSection, PaymentSection, linkCls } from "./BookingMoney";
import { CompleteTripDialog } from "./CompleteTripDialog";
import { InvoicePreviewDialog } from "./InvoicePreviewDialog";
import { DriverMessageDialog } from "./DriverMessageDialog";

const MAX_PRICE = 2000000;
const todayStr = () => new Date().toISOString().slice(0, 10);
const QUICK_CHARGES = ["Toll charges", "Parking charges", "Night halt charge", "Discount"];

/* ------------------------------------------------------------ progress bar */
function Stepper({ steps, current }) {
  return (
    <ol className="list-none p-0 m-0 mb-[16px] grid grid-cols-4 gap-[6px]">
      {steps.map((s, i) => {
        const state = s.done ? "done" : i === current ? "current" : "todo";
        return (
          <li key={s.key} className="min-w-0">
            <div className={`h-[4px] mb-[8px] ${state === "todo" ? "bg-[#e3dfd3]" : state === "done" ? "bg-[#2e7d57]" : "bg-[#c9a469]"}`} />
            <div className="flex items-center gap-[7px]">
              <span className={`w-[20px] h-[20px] rounded-full grid place-items-center text-[10px] font-semibold shrink-0 ${state === "done" ? "bg-[#2e7d57] text-white" : state === "current" ? "bg-[#10231e] text-white" : "bg-[#e3dfd3] text-[#67716c]"}`}>
                {state === "done" ? <Check size={12} /> : i + 1}
              </span>
              <span className={`text-[12px] leading-[1.25] ${state === "todo" ? "text-[#8a948f]" : "text-[#10231e] font-medium"}`}>{s.label}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* One workflow step: shows a tick when finished, a lock while it is not your turn yet */
function Step({ n, title, state, summary, children }) {
  return (
    <div className={`border mb-[12px] ${state === "current" ? "border-[#c9a469] bg-white" : "border-[#e7e3d9] bg-white"} ${state === "locked" ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-[10px] px-[18px] py-[14px]">
        <span className={`w-[24px] h-[24px] rounded-full grid place-items-center text-[11px] font-semibold shrink-0 ${state === "done" ? "bg-[#2e7d57] text-white" : state === "current" ? "bg-[#10231e] text-white" : "bg-[#e3dfd3] text-[#67716c]"}`}>
          {state === "done" ? <Check size={13} /> : state === "locked" ? <Lock size={11} /> : n}
        </span>
        <h3 className="!text-[14px] m-0 flex-1">{title}</h3>
        {state === "done" && summary && <span className="text-[12px] text-[#23704a]">{summary}</span>}
        {state === "locked" && <span className="text-[12px] text-[#67716c]">Complete the step above first</span>}
      </div>
      {state === "current" && <div className="px-[18px] pb-[18px]">{children}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------- page */
export function AdminBookingDetail() {
  const { id } = useParams();
  const { user } = useUser();
  const canManage = ["manager", "super_admin"].includes(user?.adminRole);

  const [b, setB] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const busyRef = useRef(false); // blocks a second click before React has re-rendered
  const [toast, setToast] = useState(null);
  const [allVehicles, setAllVehicles] = useState([]);
  const [pickV, setPickV] = useState(false);
  const [vsel, setVsel] = useState([]);
  const [notes, setNotes] = useState("");
  const [menu, setMenu] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 240 });
  const menuBtn = useRef(null);
  // Open the menu right under the More button, but never let it leave the screen (phone or desktop).
  const toggleMenu = () => {
    if (menu) return setMenu(false);
    const r = menuBtn.current?.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(240, vw - 24);
    if (r) setMenuPos({ top: r.bottom + 4, left: Math.max(12, Math.min(r.right - width, vw - width - 12)), width });
    setMenu(true);
  };
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(false);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => { window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true); };
  }, [menu]);
  const [dlg, setDlg] = useState(null); // { type, reason }
  const [q, setQ] = useState(null); // price being prepared
  const [previewing, setPreviewing] = useState(false);
  const [msgVersion, setMsgVersion] = useState(0);
  const [priceOpen, setPriceOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  const [driverOpen, setDriverOpen] = useState(false);

  const showToast = useCallback((msg, kind) => setToast({ msg, kind, k: Date.now() }), []);

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/api/admin/bookings/${id}`);
      setB(r.data.data);
      setNotes(r.data.data.admin_notes || "");
      setVsel(r.data.data.vehicles.map((v) => v.vehicle_id));
      setErr("");
    } catch (e) {
      setErr(apiError(e));
    }
  }, [id]);
  useEffect(() => {
    setB(null);
    setQ(null);
    setPreviewing(false);
    load();
  }, [load]);
  useEffect(() => {
    api.get("/api/vehicles").then((r) => setAllVehicles(r.data.data || [])).catch(() => {});
  }, []);

  const navigate = useNavigate();
  /** Deletes the booking for good, then goes back to the list. Not run through run(): there is nothing left to reload. */
  const deleteBooking = async (reason) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy("delete");
    try {
      await api.delete("/api/admin/bookings/" + id, { data: { reason } });
      navigate("/admin/bookings", { replace: true });
    } catch (e) {
      showToast(apiError(e), "error");
      setDlg(null);
    } finally {
      busyRef.current = false;
      setBusy("");
    }
  };

  /** Runs one action. Ignores clicks while another action is still running (no duplicate submissions). */
  // Actions that tell the customer something. One click does both: the email goes out by itself, and WhatsApp
  // opens with the same message already written, so the admin only presses Send there.
  const WA_KEYS = ["send", "avail", "confirmed", "rejected", "cancelled", "complete"];
  const pendingWa = async () => {
    const r = await api.get("/api/admin/notifications", { params: { booking_id: id, channel: "whatsapp", audience: "customer" } });
    return (r.data.data || []).filter((m) => m.status === "pending");
  };

  const run = async (key, fn, okMsg) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(key);
    let waWin = null;
    let seen = 0;
    if (WA_KEYS.includes(key)) {
      try { waWin = window.open("", "_blank"); } catch { waWin = null; } // opened now, while the click still counts, filled in below
      try { seen = Math.max(0, ...(await pendingWa()).map((m) => m.id)); } catch { seen = 0; }
    }
    try {
      await fn();
      if (waWin) {
        try {
          const fresh = (await pendingWa()).filter((m) => m.id > seen && m.link).sort((a, b) => b.id - a.id)[0];
          if (fresh) {
            waWin.location.href = fresh.link;
            api.patch("/api/admin/notifications/" + fresh.id + "/sent").catch(() => {}); // opened for the admin to send: no second "to send" reminder
            okMsg = (okMsg || "Done") + ". WhatsApp is open: press Send.";
          } else waWin.close();
        } catch { try { waWin.close(); } catch { /* already closed */ } }
        waWin = null;
      }
      showToast(okMsg);
      await load();
      setMsgVersion((v) => v + 1);
      return true;
    } catch (e) {
      if (waWin) { try { waWin.close(); } catch { /* already closed */ } }
      showToast(apiError(e), "error");
      await load();
      return false;
    } finally {
      busyRef.current = false;
      setBusy("");
    }
  };
  const setStatus = (status, okMsg, note) => run(status, () => api.patch(`/api/admin/bookings/${id}/status`, { status, note: note || undefined }), okMsg);

  /* ---- derived state ---- */
  const status = b?.status;
  const availOk = !!b?.availability_confirmed_at;
  const accepted = !!b?.customer_accepted_at;
  const sentStates = ["quote_sent", "confirmed", "completed"];
  const terminalBad = ["rejected", "cancelled"].includes(status);
  const allFree = b ? b.vehicles.every((v) => v.available || v.is_confirmed) : true;
  const fares = b?.fares || [];
  const fb = [...fares].reverse()[0]?.breakdown;
  const quotes = b?.quotations || [];
  const sentQuote = quotes.find((x) => x.status === "sent" || x.status === "accepted");
  const stops = b?.stops || [];
  const d = b?.service_details || {};
  const totalMin = stops.reduce((s, x) => s + (x.leg_minutes || 0), 0);
  const reason = useMemo(() => (b && terminalBad ? [...b.history].reverse().find((h) => h.to_status === status && h.note)?.note : ""), [b, terminalBad, status]);
  const revising = status === "quote_sent" && q !== null; // preparing a new price after one was sent

  const stepsList = b && [
    { key: "vehicle", label: "Check the vehicle", done: availOk || sentStates.includes(status) },
    { key: "price", label: "Set the price", done: sentStates.includes(status) },
    { key: "send", label: "Send quotation", done: sentStates.includes(status) },
    { key: "confirm", label: "Confirm booking", done: ["confirmed", "completed"].includes(status) },
  ];
  const currentIdx = stepsList ? (stepsList.findIndex((s) => !s.done) === -1 ? 3 : stepsList.findIndex((s) => !s.done)) : 0;
  const pricePhase = status === "pending_confirmation" && availOk; // price + send steps are active
  const stepState = (i) => {
    if (stepsList[i].done && !(revising && (i === 1 || i === 2))) return "done";
    if (status === "new") return i === 0 ? "current" : "locked";
    if (status === "pending_confirmation") {
      if (!availOk) return i === 0 ? "current" : "locked";
      if (i === 0) return "done";
      if (i === 1) return previewing ? "done" : "current";
      if (i === 2) return previewing ? "current" : "locked";
      return "locked";
    }
    return "locked";
  };

  /* ---- price editor ---- */
  const startPrice = (fromSent) => {
    const lines = [];
    const src = fromSent ? sentQuote?.breakdown : fb;
    if (src?.lines) for (const l of src.lines) lines.push({ label: l.label, amount: l.amount });
    else for (const v of src?.vehicles || []) for (const l of v.lines) if (l.amount) lines.push({ label: fb.vehicles.length > 1 ? `${v.vehicle}: ${friendly(l)}` : friendly(l), amount: l.amount });
    setQ({
      lines: lines.length ? lines : [{ label: "Vehicle charge", amount: "" }],
      gst: fromSent ? (sentQuote?.breakdown?.gst_percent ?? 0) : (fb?.gstPercent ?? fb?.vehicles?.[0]?.gstPercent ?? 0),
      valid: "",
      terms: sentQuote?.terms || "Tolls, parking, state entry fees and sightseeing tickets are extra unless written above.",
    });
    setPreviewing(false);
  };
  useEffect(() => {
    if (b && pricePhase && q === null) startPrice(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.id, pricePhase]);

  const qSub = q ? q.lines.reduce((s, l) => s + (Number(l.amount) || 0), 0) : 0;
  const qGst = q ? +((qSub * (Number(q.gst) || 0)) / 100).toFixed(2) : 0;
  const qTotal = +(qSub + qGst).toFixed(2);
  const suggestedTotal = fb?.total ?? null;
  const priceProblem = !q ? "" :
    q.lines.some((l) => (Number(l.amount) || 0) !== 0 && !l.label.trim()) ? "Write what each amount is for." :
    !(qTotal > 0) ? "The total must be more than ₹0." :
    qTotal > MAX_PRICE ? `The total cannot be more than ${inr(MAX_PRICE)}.` :
    Number(q.gst) < 0 || Number(q.gst) > 40 ? "GST must be between 0 and 40." :
    q.valid && q.valid < todayStr() ? "The “valid until” date cannot be in the past." : "";

  const sendQuote = async () => {
    const ok = await run("send", () => api.post(`/api/admin/bookings/${id}/quotations`, {
      lines: q.lines.filter((l) => l.label.trim() && (Number(l.amount) || 0) !== 0).map((l) => ({ label: l.label.trim(), amount: Number(l.amount) })),
      gst_percent: Number(q.gst) || 0, valid_until: q.valid || undefined, terms: q.terms || undefined, send: true,
    }), "Quotation sent to the customer");
    if (ok) {
      setDlg(null);
      setQ(null);
      setPreviewing(false);
    } else setDlg(null);
  };

  const quoteUrl = b ? `${window.location.origin}/quote/${b.reference}?token=${b.access_token}` : "";
  const quoteText = (qt) => `Hello ${b.customer_name}, your Urbania Bangalore price for ${b.reference} is ${inr(qt.total)} (valid until ${fdate(qt.valid_until)}). To accept, open: ${quoteUrl}`;
  const hello = b ? `Hello ${b.customer_name}, this is Urbania Bangalore about your request ${b.reference}.` : "";

  if (err && !b) return <div><Link to="/admin/bookings" className="text-[13px] text-[#2a56b8]">← All bookings</Link><p className="text-[#b94c45] text-[13px] mt-[12px]">{err}</p></div>;
  if (!b) return <p className="text-[13px] text-[#67716c]">Loading…</p>;

  const pickerInStep = ["new", "pending_confirmation"].includes(status) && !availOk;
  const canReject = ["new", "pending_confirmation", "quote_sent"].includes(status);
  const canCancel = ["quote_sent", "confirmed"].includes(status);

  const inv = b.invoice;
  const pdfUrl = inv ? apiUrl("/api/bookings/" + b.reference + "/invoice.pdf?token=" + b.access_token + (inv.status === "final" ? "" : "&doc=original")) : "";
  const hasUnverified = !!inv?.payments?.some((p) => !p.voided_at && !p.verified_at);
  const goPayments = () => document.getElementById("payments")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const histRows = (() => {
    const seen = new Set();
    return [...b.history].reverse().filter((h) => {
      const k = [h.to_status, h.note || "", h.changed_by_name || "", String(h.created_at).slice(0, 16)].join("|");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  })();
  const confirmAvail = () => run("avail", () => api.post("/api/admin/bookings/" + id + "/confirm-availability"), "Vehicle availability confirmed");

  /* the ONE thing the admin should do next: shown inside the step it belongs to */
  let primary = null;
  if (status === "new") primary = { label: "Check Availability", run: () => setStatus("pending_confirmation", "Now checking availability") };
  else if (status === "pending_confirmation" && !availOk) primary = { label: "Confirm Vehicle Availability", disabled: !allFree, run: confirmAvail };
  else if (status === "pending_confirmation" && canManage) primary = previewing
    ? { label: "Send Price", disabled: !!priceProblem || !q, run: () => setDlg({ type: "send" }) }
    : { label: "Review Price", disabled: !!priceProblem || !q, run: () => setPreviewing(true) };
  else if (status === "quote_sent" && canManage) {
    if (revising) primary = availOk ? { label: "Send New Price", disabled: !!priceProblem, run: () => setDlg({ type: "send" }) } : { label: "Confirm Vehicle Availability", disabled: !allFree, run: confirmAvail };
    else if (accepted) primary = { label: "Confirm Booking", disabled: !allFree, run: () => setDlg({ type: "confirm" }) };
    else primary = { label: "Record Customer's Yes", run: () => setDlg({ type: "accepted" }) };
  } else if (status === "confirmed" && canManage) primary = { label: "Complete Trip", run: () => setDlg({ type: "complete" }) };
  else if (status === "completed" && inv && canManage) {
    if (hasUnverified) primary = { label: "Verify Payment", run: goPayments };
    else if (!inv.sent_at) primary = { label: "Preview & Send Invoice", run: () => setInvOpen(true) };
    else if (Number(inv.balance) > 0.005) primary = { label: "Record Payment", run: () => { setPayOpen(true); goPayments(); } };
  }

  const primaryBtn = primary ? (
    <button type="button" className={btnGold} disabled={!!busy || !!primary.disabled} onClick={primary.run}>{busy ? "Please wait…" : primary.label}</button>
  ) : null;

  /* ---- the vehicle block used in step 1 and the side panel ---- */
  const vehicleList = (
    <>
      {b.vehicles.map((v) => (
        <div key={v.id} className="flex items-center justify-between gap-[10px] py-[5px]">
          <span className="text-[13px]"><b>{v.name}</b> <span className="text-[#67716c]">· {v.seats} seats</span></span>
          <span className={`text-[11px] px-[8px] py-[3px] whitespace-nowrap ${v.available || v.is_confirmed ? "bg-[#e1f3e8] text-[#23704a]" : "bg-[#fbe6e4] text-[#b0382f]"}`}>
            {v.is_confirmed ? "Reserved for this trip" : v.available ? "Free on these dates" : "Not free"}
          </span>
        </div>
      ))}
    </>
  );
  const vehiclePicker = (
    <div className="mt-[10px]">
      <p className="text-[12px] text-[#67716c] mt-0 mb-[8px]">Choose the vehicle(s) for this trip. We check they are free when you save.</p>
      <div className="grid grid-cols-1 gap-[6px]">
        {allVehicles.map((v) => (
          <label key={v.id} className="flex items-center gap-[8px] text-[13px] border border-[#ece9e0] px-[10px] py-[8px] cursor-pointer">
            <input type="checkbox" className="accent-[#10231e]" checked={vsel.includes(v.id)} onChange={() => setVsel((s) => (s.includes(v.id) ? s.filter((x) => x !== v.id) : [...s, v.id]))} />
            {v.name} <span className="text-[#67716c]">({v.seats} seats)</span>
          </label>
        ))}
      </div>
      <div className="flex gap-[8px] mt-[10px]">
        <button className={`${btnPrimary} !py-[9px] !text-[12px]`} disabled={!vsel.length || !!busy} onClick={() => run("veh", async () => { await api.put(`/api/admin/bookings/${id}/vehicles`, { vehicle_ids: vsel }); setPickV(false); }, "Vehicle changed. Please confirm availability again.")}>Save vehicle</button>
        <button className={`${btnLight} !py-[9px] !text-[12px]`} onClick={() => { setPickV(false); setVsel(b.vehicles.map((v) => v.vehicle_id)); }}>Cancel</button>
      </div>
      <p className="text-[11px] text-[#67716c] mt-[8px] mb-0">The price does not change by itself. Set a new price after changing the vehicle.</p>
    </div>
  );

  return (
    <div className="max-w-[1120px]">
      <Link to="/admin/bookings" className="inline-flex items-center gap-[6px] text-[13px] text-[#2a56b8] no-underline mb-[10px]"><ArrowLeft size={14} /> All bookings</Link>

      {/* header: who, what, and the ONE thing to do next */}
      <div className="sticky top-0 z-30 bg-white border border-[#e7e3d9] px-[18px] py-[14px] mb-[14px] flex items-center justify-between gap-[14px] flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-[10px] flex-wrap">
            <h1 className="!text-[20px] m-0">{b.reference}</h1>
            <StatusBadge status={status} />
          </div>
          <p className="text-[12.5px] text-[#4f5a55] m-0 mt-[4px]">
            <b>{b.customer_name}</b> · {SERVICE_LABELS[b.service_code] || b.service_code} · {fdate(b.start_date)}{b.start_time ? ", " + String(b.start_time).slice(0, 5) : ""} · {b.vehicles.map((v) => v.name).join(", ") || "No vehicle chosen"}
          </p>
        </div>
        <div className="flex items-center gap-[12px]">
          {(canReject || canCancel || b.invoice || canManage) && (
            <div className="relative">
              <button type="button" ref={menuBtn} className={btnLight + " !py-[9px]"} onClick={toggleMenu} aria-haspopup="menu" aria-expanded={menu} aria-label="More actions"><MoreHorizontal size={16} /> More</button>
              {menu && createPortal(
                <>
                  <div className="fixed inset-0 z-[120]" onClick={() => setMenu(false)} />
                  <div role="menu" style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width }} className="fixed z-[121] bg-white border border-[#d8d5cc] shadow-lg">
                    {b.invoice && (
                      <a role="menuitem" className="block px-[14px] py-[11px] text-[13px] text-[#10231e] no-underline hover:bg-[#f4f2ec]" href={pdfUrl} target="_blank" rel="noreferrer" onClick={() => setMenu(false)}>Download invoice PDF</a>
                    )}
                    {canReject && (
                      <button role="menuitem" className="w-full text-left bg-transparent border-0 px-[14px] py-[11px] text-[13px] text-[#b0382f] cursor-pointer hover:bg-[#fbe6e4]" onClick={() => { setMenu(false); setDlg({ type: "reject", reason: "" }); }}>Reject this request…</button>
                    )}
                    {canCancel && (
                      <button role="menuitem" className="w-full text-left bg-transparent border-0 px-[14px] py-[11px] text-[13px] text-[#b0382f] cursor-pointer hover:bg-[#fbe6e4]" onClick={() => { setMenu(false); setDlg({ type: "cancel", reason: "" }); }}>Cancel this booking…</button>
                    )}
                    {canManage && (
                      <button role="menuitem" className="w-full text-left bg-transparent border-0 border-t border-[#ece9e0] px-[14px] py-[11px] text-[13px] text-[#b0382f] cursor-pointer hover:bg-[#fbe6e4]" onClick={() => { setMenu(false); setDlg({ type: "delete", reason: "" }); }}>Delete this booking…</button>
                    )}
                  </div>
                </>,
                document.body
              )}
            </div>
          )}
        </div>
      </div>

      <BookingSummary b={b} canManage={canManage} run={run} busy={busy} sentQuote={sentQuote} />

      <div className="grid grid-cols-[minmax(0,1fr)_340px] gap-[18px] max-lg:grid-cols-1">
        {/* ============================ left: what to do ============================ */}
        <div>
          <MessageOutbox bookingId={b.id} version={msgVersion} toast={showToast} />

          {!terminalBad && status !== "completed" && <Stepper steps={stepsList} current={currentIdx} />}

          {terminalBad && (
            <div className="bg-[#fbf0ef] border border-[#efc9c5] p-[18px] mb-[14px]">
              <b className="block text-[14px] text-[#b0382f] mb-[4px]">{status === "rejected" ? "This request was rejected" : "This booking was cancelled"}</b>
              <p className="m-0 text-[13px]">{reason ? <>Reason: {reason}</> : "No reason was written."}</p>
              <p className="m-0 mt-[6px] text-[12px] text-[#67716c]">Nothing more can be done on this booking. The vehicle has been released.</p>
            </div>
          )}

          {status === "confirmed" && (
            <div className="bg-[#e9f5ee] border border-[#bfe0cc] px-[18px] py-[14px] mb-[14px]">
              <b className="text-[14px] text-[#23704a]">Booking confirmed.</b>
              <span className="text-[13px]"> The vehicle is reserved. After the journey, complete the trip to create the final invoice.</span>
              {primaryBtn && <div className="mt-[12px]">{primaryBtn}</div>}
              {canManage && (
                <div className="mt-[12px] pt-[10px] border-t border-[#bfe0cc] text-[13px]">
                  <button type="button" className={linkCls} onClick={() => setDriverOpen(true)}>{b.driver_message_at ? "Send trip details to the driver again" : "Send trip details to the driver"}</button>
                  {b.driver_message_at && <span className="text-[12px] text-[#4f5a55] ml-[10px]">Driver: {b.driver_name} · prepared {fdt(b.driver_message_at)}</span>}
                </div>
              )}
            </div>
          )}
          {status === "completed" && (
            <div className="bg-[#e8f4f5] border border-[#bfdde0] px-[18px] py-[14px] mb-[14px]">
              <b className="text-[14px] text-[#1d6b73]">Trip completed.</b>
              <span className="text-[13px]"> The trip was on {fdate(b.start_date)}. Check the invoice and payments below.</span>
              {primaryBtn && <div className="mt-[12px]">{primaryBtn}</div>}
            </div>
          )}
          {b.invoice && ["confirmed", "completed"].includes(status) && (
            <>
              <InvoiceSection b={b} canManage={canManage} onOpen={() => setInvOpen(true)} showButton />
              <div id="payments">
                <PaymentSection b={b} canManage={canManage} run={run} busy={busy} open={payOpen} setOpen={setPayOpen} />
              </div>
            </>
          )}

          {/* ---- NEW / CHECKING: steps 1-3 ---- */}
          {["new", "pending_confirmation"].includes(status) && (
            <>
              <Step n={1} title="Step 1 · Check the vehicle is free" state={stepState(0)} summary={`Confirmed ${fdt(b.availability_confirmed_at)}`}>
                <p className="text-[13px] m-0 mb-[10px]">
                  {b.passengers} passengers · {fdate(b.start_date)}{b.return_date ? ` to ${fdate(b.return_date)}` : ""}
                </p>
                {vehicleList}
                {!allFree && (
                  <p className="text-[12px] text-[#b0382f] bg-[#fbf0ef] p-[10px] mt-[10px] mb-0">A selected vehicle is not free on these dates. Choose another vehicle, or reject the request from “More actions”.</p>
                )}
                {canManage && !pickV && (
                  <div className="mt-[12px]"><button type="button" className={linkCls} onClick={() => setPickV(true)}>{allFree ? "Change vehicle" : "Choose another vehicle"}</button></div>
                )}
                {pickV && canManage && pickerInStep && vehiclePicker}
                {(status === "new" || !availOk) && primaryBtn && (
                  <div className="mt-[14px]">
                    {primaryBtn}
                    <p className="text-[12px] text-[#67716c] mt-[8px] mb-0">{status === "new" ? "The customer is not told anything yet." : "Press this when the vehicle is free on these dates."}</p>
                  </div>
                )}
              </Step>

              <Step n={2} title="Step 2 · Set the trip price" state={stepState(1)} summary={q ? `Price ${inr(qTotal)}` : ""}>
                {q && (
                  <>
                    {b.customer_offer != null && (
                      <div className="border border-[#e8d5a8] bg-[#fdf6e6] p-[14px] mb-[14px]">
                        <b className="block text-[13px] text-[#10231e] mb-[10px]">The customer has suggested a price</b>
                        <div className="grid grid-cols-3 gap-[10px] max-sm:grid-cols-1 text-[12px]">
                          <div><span className="block text-[#67716c]">Our price list says</span><b className="text-[16px] text-[#10231e]">{suggestedTotal != null && !b.custom_quote ? inr(suggestedTotal) : "No automatic price"}</b></div>
                          <div><span className="block text-[#67716c]">Customer would like to pay</span><b className="text-[16px] text-[#10231e]">{inr(b.customer_offer)}</b></div>
                          <div><span className="block text-[#67716c]">Difference</span>{suggestedTotal != null && !b.custom_quote ? <b className={`text-[16px] ${Number(b.customer_offer) < suggestedTotal ? "text-[#b94c45]" : "text-[#23704a]"}`}>{Number(b.customer_offer) < suggestedTotal ? "−" : "+"}{inr(Math.abs(suggestedTotal - Number(b.customer_offer)))}</b> : <b className="text-[16px]">—</b>}</div>
                        </div>
                        <p className="text-[12px] text-[#67716c] mt-[10px] mb-[10px] leading-[1.6]">Call the customer, agree a price together, then enter the agreed amount below. The customer’s price is not used unless you choose it.</p>
                        <div className="flex gap-[8px] flex-wrap">
                          <a className={`${btnLight} no-underline !py-[8px] !text-[12px]`} href={`tel:${b.customer_mobile}`}><Phone size={13} /> Call {b.customer_name}</a>
                          <a className={`${btnLight} no-underline !py-[8px] !text-[12px]`} target="_blank" rel="noreferrer" href={waLink(b.customer_mobile, `Hi ${b.customer_name}, this is Urbania Bangalore about your request ${b.reference}.`)}><MessageCircle size={13} /> WhatsApp</a>
                          {canManage && <button className={`${btnLight} !py-[8px] !text-[12px]`} onClick={() => setQ({ ...q, lines: [{ label: "Trip price (as agreed with you)", amount: String(Number(b.customer_offer)) }], gst: 0 })}>Use the customer’s price</button>}
                          {canManage && fb && <button className={`${btnLight} !py-[8px] !text-[12px]`} onClick={() => startPrice(false)}>Use our price list</button>}
                        </div>
                      </div>
                    )}
                    <p className="text-[12px] text-[#67716c] mt-0 mb-[10px]">
                      {b.custom_quote || suggestedTotal == null ? "There is no automatic price for this trip, so please enter the amount." : <>Suggested price from the price list: <b className="text-[#10231e]">{inr(suggestedTotal)}</b>.{canManage ? " You can change any amount." : ""}</>}
                    </p>
                    {canManage && b.service_code === "corporate" && d.booking_mode === "monthly" && (
                      <ContractCalculator
                        initial={{ vehicle_id: b.vehicles?.[0]?.vehicle_id, vehicles: d.vehicles_required || b.vehicles?.length || 1, working_days: d.working_days, months: d.contract_months, daily_km: b.total_km != null ? Math.round(Number(b.total_km) * 2 * 10) / 10 : undefined }}
                        onUse={(lines) => setQ({ ...q, lines: lines.map((l) => ({ label: l.label, amount: String(l.amount) })) })}
                      />
                    )}
                    {q.lines.map((l, i) => (
                      <div key={i} className="flex gap-[8px] mb-[6px]">
                        <input className={inputCls} placeholder="What is this charge for?" value={l.label} disabled={!canManage} onChange={(e) => setQ({ ...q, lines: q.lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                        <input className={`${inputCls} !w-[120px]`} type="number" inputMode="decimal" placeholder="₹" value={l.amount} disabled={!canManage} onChange={(e) => setQ({ ...q, lines: q.lines.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)) })} />
                        {canManage && <button className="border-0 bg-transparent text-[#b94c45] cursor-pointer" onClick={() => setQ({ ...q, lines: q.lines.filter((_, j) => j !== i) })} aria-label="Remove this charge"><Trash2 size={16} /></button>}
                      </div>
                    ))}
                    {canManage && (
                      <div className="flex gap-[6px] flex-wrap mt-[8px]">
                        <button className={`${btnLight} !py-[7px] !px-[11px] !text-[12px]`} onClick={() => setQ({ ...q, lines: [...q.lines, { label: "", amount: "" }] })}><Plus size={12} /> Add a charge</button>
                        {QUICK_CHARGES.map((c) => (
                          <button key={c} className={`${btnLight} !py-[7px] !px-[11px] !text-[12px]`} onClick={() => setQ({ ...q, lines: [...q.lines, { label: c, amount: "" }] })}>{c}</button>
                        ))}
                        {fb && <button className="bg-transparent border-0 text-[12px] text-[#2a56b8] cursor-pointer underline" onClick={() => startPrice(false)}>Reset to suggested price</button>}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-[12px] mt-[14px] max-sm:grid-cols-1">
                      <label className="text-[12px] text-[#67716c]">GST % (leave 0 if you are not charging GST)<input className={`${inputCls} mt-[4px]`} type="number" min="0" max="40" step="0.01" placeholder="e.g. 5" disabled={!canManage} value={q.gst} onChange={(e) => setQ({ ...q, gst: e.target.value })} /></label>
                      <label className="text-[12px] text-[#67716c]">Price valid until (empty = 7 days)<input className={`${inputCls} mt-[4px]`} type="date" min={todayStr()} disabled={!canManage} value={q.valid} onChange={(e) => setQ({ ...q, valid: e.target.value })} /></label>
                    </div>
                    <label className="block text-[12px] text-[#67716c] mt-[12px]">Notes the customer will see<textarea className={`${inputCls} mt-[4px]`} rows={2} maxLength={3000} placeholder="e.g. Tolls and parking are extra. Driver night halt included." disabled={!canManage} value={q.terms} onChange={(e) => setQ({ ...q, terms: e.target.value })} /></label>
                    <div className="flex justify-between items-end text-[13px] mt-[14px] pt-[12px] border-t border-[#eee]">
                      <span className="text-[#67716c]">Amount {inr(qSub)} + GST {inr(qGst)}</span>
                      <span className="text-right"><span className="block text-[11px] text-[#67716c]">Final price</span><b className="text-[20px]">{inr(qTotal)}</b></span>
                    </div>
                    {priceProblem && canManage && <p className="text-[12px] text-[#b94c45] mt-[8px] mb-0">{priceProblem}</p>}
                    {!canManage && <p className="text-[12px] text-[#9a6a14] bg-[#fdf1dc] p-[10px] mt-[12px] mb-0">Only a manager can change or send prices. Ask a manager to open this booking.</p>}
                    {canManage && primaryBtn && <div className="mt-[14px]">{primaryBtn}</div>}
                  </>
                )}
              </Step>

              <Step n={3} title="Step 3 · Send the quotation" state={stepState(2)}>
                {q && (
                  <>
                    <div className="border border-[#e7e3d9] bg-[#fbfaf7] p-[14px]">
                      <p className="text-[11px] tracking-[1px] text-[#67716c] m-0 mb-[8px]">QUOTATION PREVIEW</p>
                      <p className="text-[13px] m-0 mb-[2px]"><b>{b.customer_name}</b> · {b.customer_mobile}</p>
                      <p className="text-[12px] text-[#67716c] m-0 mb-[10px]">
                        {stops[0]?.location_name}{stops.length > 1 ? ` → ${stops.at(-1).location_name}` : ""} · {fdate(b.start_date)}{b.return_date ? ` to ${fdate(b.return_date)}` : ""} · {b.passengers} passengers · {b.vehicles.map((v) => v.name).join(", ")}
                      </p>
                      {q.lines.filter((l) => l.label.trim() && (Number(l.amount) || 0) !== 0).map((l, i) => (
                        <div key={i} className="flex justify-between text-[13px] py-[3px]"><span>{l.label}</span><span>{inr(Number(l.amount))}</span></div>
                      ))}
                      {qGst > 0 && <div className="flex justify-between text-[13px] py-[3px]"><span>GST ({q.gst}%)</span><span>{inr(qGst)}</span></div>}
                      <div className="flex justify-between items-end border-t border-[#e7e3d9] mt-[8px] pt-[8px]"><b className="text-[14px]">Total</b><b className="text-[20px]">{inr(qTotal)}</b></div>
                      <p className="text-[12px] text-[#67716c] m-0 mt-[8px]">Valid until {q.valid ? fdate(q.valid) : "7 days from today"}.</p>
                    </div>
                    <div className="mt-[14px]">
                      <div className="flex items-center gap-[18px] flex-wrap">
                        {primaryBtn}
                        <button type="button" className={linkCls} disabled={!!busy} onClick={() => setPreviewing(false)}>← Back to the price</button>
                      </div>
                    </div>
                  </>
                )}
              </Step>

              <Step n={4} title="Step 4 · Confirm the booking" state="locked" />
            </>
          )}

          {/* ---- PRICE SENT ---- */}
          {status === "quote_sent" && (
            <>
              <div className="bg-white border border-[#c9a469] p-[18px] mb-[14px]">
                <b className="block text-[11px] tracking-[1px] text-[#9a7a3e] mb-[8px]">QUOTATION STATUS</b>
                {sentQuote && (
                  <p className="text-[14px] m-0 mb-[4px]">Price sent: <b>{inr(sentQuote.total)}</b> <span className="text-[12px] text-[#67716c]">· {sentQuote.quote_number} · valid until {fdate(sentQuote.valid_until)}</span></p>
                )}
                <p className={`text-[14px] m-0 mb-[14px] ${accepted ? "text-[#23704a] font-medium" : "text-[#67716c]"}`}>
                  {accepted ? `Customer accepted the price on ${fdt(b.customer_accepted_at)}.` : "Waiting for the customer to accept. They have a link to accept online."}
                </p>
                {!revising && primaryBtn && <div className="mb-[14px]">{primaryBtn}</div>}
                <div className="flex gap-[18px] flex-wrap items-center">
                  {!accepted && sentQuote && (
                    <a className={linkCls} target="_blank" rel="noreferrer" href={waLink(b.customer_mobile, quoteText(sentQuote))}><MessageCircle size={13} /> Send the price again on WhatsApp</a>
                  )}
                  {canManage && !revising && <button type="button" className={linkCls} disabled={!!busy} onClick={() => startPrice(true)}>Change the price</button>}
                </div>
                {accepted && !allFree && <p className="text-[12px] text-[#b0382f] mt-[12px] mb-0">A selected vehicle is no longer free on these dates. Change the vehicle before confirming.</p>}
                {!canManage && <p className="text-[12px] text-[#67716c] mt-[12px] mb-0">Only a manager can confirm bookings.</p>}
              </div>
              {revising && (
                <Section title="New price" right={<button type="button" className={linkCls} onClick={() => setQ(null)}>Cancel</button>}>
                  <p className="text-[12px] text-[#67716c] mt-0">Changing the price sends a fresh quotation. The customer must accept it again.</p>
                  {availOk ? (
                    <>
                      {q.lines.map((l, i) => (
                        <div key={i} className="flex gap-[8px] mb-[6px]">
                          <input className={inputCls} placeholder="What is this charge for?" value={l.label} onChange={(e) => setQ({ ...q, lines: q.lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                          <input className={inputCls + " !w-[120px]"} type="number" placeholder="₹" value={l.amount} onChange={(e) => setQ({ ...q, lines: q.lines.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)) })} />
                          <button className="border-0 bg-transparent text-[#b94c45] cursor-pointer" onClick={() => setQ({ ...q, lines: q.lines.filter((_, j) => j !== i) })} aria-label="Remove this charge"><Trash2 size={16} /></button>
                        </div>
                      ))}
                      <button type="button" className={linkCls} onClick={() => setQ({ ...q, lines: [...q.lines, { label: "", amount: "" }] })}><Plus size={12} /> Add a charge</button>
                      <div className="flex justify-between items-end text-[13px] mt-[14px] pt-[12px] border-t border-[#eee]"><span className="text-[#67716c]">Amount {inr(qSub)} + GST {inr(qGst)}</span><b className="text-[20px]">{inr(qTotal)}</b></div>
                      {priceProblem && <p className="text-[12px] text-[#b94c45] mt-[8px] mb-0">{priceProblem}</p>}
                      {primaryBtn && <div className="mt-[14px]">{primaryBtn}</div>}
                    </>
                  ) : (
                    <>
                      <p className="text-[12.5px] text-[#9a6a14] bg-[#fdf1dc] p-[10px] mt-0 mb-[12px]">The vehicle availability was reset. Confirm it again first.</p>
                      {primaryBtn}
                    </>
                  )}
                </Section>
              )}
            </>
          )}


          {stops.length > 1 && (
            <Section title="Route">
              <RouteMap stops={stops.map((s) => ({ name: s.location_name, lat: s.latitude, lng: s.longitude }))} polyline={b.route_polyline} height={240} hint />
              <div className="flex gap-[22px] flex-wrap my-[12px]">
                {b.total_km != null && <div><span className="block text-[11px] text-[#67716c]">Total distance</span><b className="text-[16px]">{b.total_km} km</b></div>}
                {totalMin > 0 && <div><span className="block text-[11px] text-[#67716c]">Driving time</span><b className="text-[16px]">{mins(totalMin)}</b></div>}
              </div>
              {b.route_approximate ? <p className="text-[12px] text-[#9a6a14] bg-[#fdf1dc] p-[10px] mt-0">This distance is an estimate (a straight line plus an allowance). Check the real distance before you send the price.</p> : null}
              <ol className="list-none p-0 m-0">
                {stops.map((s, i) => (
                  <li key={s.id} className="flex gap-[10px] text-[13px] py-[4px]">
                    <span className="w-[20px] h-[20px] rounded-full bg-[#10231e] text-white text-[10px] grid place-items-center shrink-0 mt-[1px]">{String.fromCharCode(65 + (i % 26))}</span>
                    <span>{s.location_name}{s.leg_km != null && <span className="text-[11px] text-[#67716c] ml-[8px]">+{s.leg_km} km{s.leg_minutes ? `, ${mins(s.leg_minutes)}` : ""}</span>}</span>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {(!b.custom_quote || sentQuote) && (
            <Section
              title="Price details"
              right={<button type="button" className={linkCls} onClick={() => setPriceOpen(!priceOpen)}>{priceOpen ? "Hide" : "Show how it was worked out"}</button>}
            >
              {!priceOpen ? (
                <p className="text-[12.5px] text-[#67716c] m-0">{sentQuote ? "Latest price sent to the customer: " + inr(sentQuote.total) : "Automatic price from the price list."}</p>
              ) : (
                <>
                  <p className="text-[11px] text-[#67716c] mt-0 mb-[8px]">{sentQuote ? "Latest price sent to the customer" : "Automatic price worked out when the customer asked"}</p>
                  {sentQuote
                    ? (sentQuote.breakdown.lines || []).map((l, i) => <div key={i} className="flex justify-between text-[13px] py-[3px]"><span>{l.label}</span><span>{inr(l.amount)}</span></div>)
                    : (fb?.vehicles || []).map((v) => (
                      <div key={v.vehicle_id} className="mb-[6px]">
                        {fb.vehicles.length > 1 && <div className="text-[12px] font-medium">{v.vehicle}</div>}
                        {v.lines.filter((l) => l.amount).map((l, i) => <div key={i} className="flex justify-between text-[13px] py-[3px]"><span>{friendly(l)}</span><span>{inr(l.amount)}</span></div>)}
                      </div>
                    ))}
                  <div className="border-t border-[#eee] mt-[8px] pt-[8px] text-[13px]">
                    <div className="flex justify-between"><span>Amount</span><span>{inr((sentQuote?.breakdown || fb)?.subtotal)}</span></div>
                    <div className="flex justify-between"><span>GST</span><span>{(sentQuote?.breakdown || fb)?.gst ? inr((sentQuote?.breakdown || fb).gst) : "Not added"}</span></div>
                    <div className="flex justify-between font-semibold text-[14px] mt-[4px]"><span>Total</span><span>{inr(sentQuote?.total ?? fb?.total)}</span></div>
                  </div>
                  {!sentQuote && fb?.vehicles?.length > 0 && (
                    <div className="mt-[12px] bg-[#fbfaf7] border border-[#ece9e0] p-[12px] text-[12px] leading-[1.6]">
                      {fb.vehicles.map((v) => (
                        <div key={v.vehicle_id} className="mb-[8px]">
                          <p className="m-0 mb-[4px] text-[#67716c]">{ENGINE_TEXT[v.engine] || ENGINE_TEXT.outstation}</p>
                          {v.routeKm ? <div>Route distance: <b>{v.routeKm} km</b>{v.billableKm ? <> · Charged for: <b>{v.billableKm} km</b></> : null} · Days: <b>{v.billingDays}</b></div> : null}
                          {v.lines.filter((l) => l.amount).map((l, i) => <div key={i}>• {l.label}: {inr(l.amount)}</div>)}
                        </div>
                      ))}
                      <p className="m-0 text-[#67716c]">Tolls, parking and entry tickets are not included unless a line says so.</p>
                    </div>
                  )}
                </>
              )}
            </Section>
          )}

          {quotes.length > 0 && (
            <Section title="Quotations sent">
              {quotes.map((qt) => (
                <div key={qt.id} className="border-t first:border-0 border-[#eee] py-[8px] flex justify-between items-center gap-[10px] flex-wrap">
                  <div className="text-[13px]"><b>{qt.quote_number}</b> <span className="text-[11px] text-[#67716c]">· {qt.status} · valid until {fdate(qt.valid_until)}</span><div>{inr(qt.total)}</div></div>
                  {["sent", "accepted"].includes(qt.status) && ["quote_sent"].includes(status) && (
                    <a className={`${btnLight} no-underline !py-[8px] !text-[12px]`} target="_blank" rel="noreferrer" href={waLink(b.customer_mobile, quoteText(qt))}><MessageCircle size={14} /> Send on WhatsApp</a>
                  )}
                </div>
              ))}
            </Section>
          )}
        </div>

        {/* ============================ right: facts ============================ */}
        <div>
          <Section title="Customer">
            <p className="text-[15px] font-medium m-0 mb-[2px]">{b.customer_name}</p>
            <p className="text-[13px] m-0">{b.customer_mobile}</p>
            <p className="text-[13px] m-0 mb-[10px] break-all">{b.customer_email}</p>
            <div className="flex gap-[14px] text-[12px]">
              <a className="inline-flex items-center gap-[5px] text-[#1f7a4d] no-underline" target="_blank" rel="noreferrer" href={waLink(b.customer_mobile, sentQuote && status === "quote_sent" ? quoteText(sentQuote) : hello)}><MessageCircle size={13} /> WhatsApp</a>
              <a className="inline-flex items-center gap-[5px] text-[#2a56b8] no-underline" href={`tel:${b.customer_mobile}`}><Phone size={13} /> Call</a>
            </div>
          </Section>

          <Section title="Vehicle" right={canManage && !pickerInStep && ["pending_confirmation", "quote_sent"].includes(status) && !pickV ? <button className="bg-transparent border-0 text-[12px] text-[#2a56b8] cursor-pointer underline" onClick={() => setPickV(true)}>Change</button> : null}>
            {vehicleList}
            {pickV && !pickerInStep && canManage && vehiclePicker}
            {availOk && <p className="text-[11px] text-[#23704a] mt-[8px] mb-0">✓ Availability confirmed {fdt(b.availability_confirmed_at)}</p>}
          </Section>

          <Section title="Journey">
            <Row k="Service">{SERVICE_LABELS[b.service_code] || b.service_code}</Row>
            {stops[0] && <Row k="Pickup">{stops[0].location_name}</Row>}
            {stops.length > 1 && <Row k="Destination">{stops[1].location_name}</Row>}
            {stops.length > 3 && <Row k="Extra stops">{stops.slice(2, -1).map((s) => s.location_name).join(" → ")}</Row>}
            {stops.length > 2 && <Row k="Final drop">{stops.at(-1).location_name}</Row>}
            <Row k="Date &amp; time">{fdate(b.start_date)}{b.start_time ? `, ${String(b.start_time).slice(0, 5)}` : ""}</Row>
            {b.return_date && <Row k="Return date">{fdate(b.return_date)}</Row>}
            <Row k="Passengers">{b.passengers}</Row>
            {b.luggage && <Row k="Luggage">{b.luggage}</Row>}
            {b.special_requirements && <Row k="Special requests">{b.special_requirements}</Row>}
            {Object.entries(d).filter(([, v]) => v !== "" && v != null && !(Array.isArray(v) && !v.length) && v !== false).map(([k, v]) => (
              <Row key={k} k={k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}>{Array.isArray(v) ? v.join(", ") : v === true ? "Yes" : String(v)}</Row>
            ))}
          </Section>

          <Section
            title="Private notes"
            right={<button type="button" className={linkCls} onClick={() => setNotesOpen(!notesOpen)}>{notesOpen ? "Hide" : b.admin_notes ? "Show" : "Add a note"}</button>}
          >
            {notesOpen ? (
              <>
                <textarea className={inputCls} rows={3} value={notes} placeholder="Only your team can see these notes" onChange={(e) => setNotes(e.target.value)} maxLength={3000} />
                <button className={btnLight + " !py-[8px] !text-[12px] mt-[8px]"} disabled={!!busy || notes === (b.admin_notes || "")} onClick={() => run("notes", () => api.patch("/api/admin/bookings/" + id + "/notes", { admin_notes: notes }), "Notes saved")}>Save notes</button>
              </>
            ) : (
              <p className="text-[12.5px] text-[#67716c] m-0 line-clamp-2">{b.admin_notes || "Only your team can see notes."}</p>
            )}
          </Section>

          <Section
            title="Activity history"
            right={<button type="button" className={linkCls} onClick={() => setHistOpen(!histOpen)}>{histOpen ? "Hide" : "Show"}</button>}
          >
            {histOpen ? (
              <ul className="list-none p-0 m-0">
                {histRows.map((h) => (
                  <li key={h.id} className="text-[12px] py-[7px] border-t first:border-0 border-[#f0ede4]">
                    <StatusBadge status={h.to_status} /> <span className="text-[#67716c] ml-[6px]">{fdt(h.created_at)}{h.changed_by_name ? " · " + h.changed_by_name : ""}</span>
                    {h.note && <div className="mt-[3px]">{h.note}</div>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-[#67716c] m-0">{histRows.length} update{histRows.length === 1 ? "" : "s"}, latest {fdt(histRows[0]?.created_at)}</p>
            )}
          </Section>
        </div>
      </div>

      {/* ============================ confirmation popups ============================ */}
      {dlg?.type === "send" && (
        <Dialog title="Send this quotation?" confirmLabel="Yes, send quotation" busy={busy === "send"} onConfirm={sendQuote} onCancel={() => setDlg(null)}>
          <p className="m-0 mb-[8px]">You are sending <b>{inr(qTotal)}</b> to <b>{b.customer_name}</b> ({b.customer_mobile}).</p>
          <p className="m-0">They will get a link to accept the price online. The status will change to “Price Sent”. The vehicle is held for them until the price expires.</p>
        </Dialog>
      )}
      {dlg?.type === "confirm" && (
        <Dialog title="Confirm this booking?" confirmLabel="Yes, confirm booking" busy={busy === "confirmed"} onCancel={() => setDlg(null)}
          onConfirm={async () => { await setStatus("confirmed", "Booking confirmed"); setDlg(null); }}>
          <p className="m-0 mb-[8px]">The vehicle is reserved for {fdate(b.start_date)} and an <b>invoice</b> is created.</p>
          <p className="m-0">A WhatsApp message with the confirmation and the invoice link is prepared for {b.customer_name}. You send it from the “WhatsApp messages” box on this page.</p>
        </Dialog>
      )}
      {dlg?.type === "accepted" && (
        <Dialog title="Record the customer's “yes”?" confirmLabel="Yes, they accepted" busy={busy === "accepted"} onCancel={() => setDlg(null)}
          onConfirm={async () => { await run("accepted", () => api.post(`/api/admin/bookings/${id}/customer-accepted`), "Customer acceptance recorded"); setDlg(null); }}>
          <p className="m-0">Only do this if {b.customer_name} has clearly told you they accept the price (for example by phone or WhatsApp). This is saved in the history.</p>
        </Dialog>
      )}
      {dlg?.type === "complete" && (
        <CompleteTripDialog
          b={b}
          busy={busy === "complete"}
          onCancel={() => setDlg(null)}
          onConfirm={async (payload) => {
            if (await run("complete", () => api.post("/api/admin/bookings/" + id + "/complete-trip", payload), "Trip completed. The final invoice is ready.")) setDlg(null);
          }}
        />
      )}
      {driverOpen && <DriverMessageDialog b={b} onClose={() => setDriverOpen(false)} onPrepared={load} />}
      {invOpen && b.invoice && <InvoicePreviewDialog b={b} run={run} busy={busy} onClose={() => setInvOpen(false)} />}
      {(dlg?.type === "reject" || dlg?.type === "cancel") && (
        <Dialog
          danger
          title={dlg.type === "reject" ? "Reject this request?" : "Cancel this booking?"}
          confirmLabel={dlg.type === "reject" ? "Yes, reject request" : "Yes, cancel booking"}
          busy={busy === (dlg.type === "reject" ? "rejected" : "cancelled")}
          disabled={dlg.reason.trim().length < 3}
          onCancel={() => setDlg(null)}
          onConfirm={async () => {
            const okk = await setStatus(dlg.type === "reject" ? "rejected" : "cancelled", dlg.type === "reject" ? "Request rejected" : "Booking cancelled", dlg.reason.trim());
            if (okk) setDlg(null);
          }}
        >
          <p className="m-0 mb-[10px]">{b.customer_name} will be told on WhatsApp. The vehicle is released. This cannot be undone.</p>
          <label className="block text-[12px] text-[#67716c]">Why? (required — the customer will see this reason, and it is saved in the history)
            <textarea className={`${inputCls} mt-[4px]`} rows={3} maxLength={480} autoFocus value={dlg.reason} onChange={(e) => setDlg({ ...dlg, reason: e.target.value })} placeholder="For example: vehicle not available on these dates" />
          </label>
        </Dialog>
      )}

      {dlg?.type === "delete" && (
        <Dialog
          danger
          title="Delete this booking for good?"
          confirmLabel="Yes, delete booking"
          busy={busy === "delete"}
          disabled={dlg.reason.trim().length < 3}
          onCancel={() => setDlg(null)}
          onConfirm={() => deleteBooking(dlg.reason.trim())}
        >
          <p className="m-0 mb-[8px]"><b>{b.reference}</b> ({b.customer_name}) will be removed from the list. The customer is <b>not</b> told. This cannot be undone.</p>
          <p className="m-0 mb-[10px] text-[12px] text-[#67716c]">Use this only for test or duplicate requests. If a real customer is cancelling, use “Cancel this booking” instead, so the history is kept. A booking with payment entries, or with an invoice already sent, cannot be deleted.</p>
          <label className="block text-[12px] text-[#67716c]">Why are you deleting it? (required — saved in a private record)
            <textarea className={`${inputCls} mt-[4px]`} rows={2} maxLength={240} autoFocus value={dlg.reason} onChange={(e) => setDlg({ ...dlg, reason: e.target.value })} placeholder="For example: duplicate request, or test booking" />
          </label>
        </Dialog>
      )}

      {toast && <Toast key={toast.k} msg={toast.msg} kind={toast.kind} onDone={() => setToast(null)} />}
    </div>
  );
}
