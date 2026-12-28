// Invoice creation (inside the confirm transaction) and PDF rendering.
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const LOGO = fileURLToPath(new URL('../../assets/logo.png', import.meta.url));

const fmt = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`; // default PDF fonts have no rupee sign
const dmy = (d) => (d ? new Date((d instanceof Date ? d.toISOString() : String(d)).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
// the built-in PDF fonts have no rupee sign or long dashes
const pt = (t) => String(t ?? '').replace(/₹/g, 'Rs. ').replace(/[–—]/g, '-');
const jparse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

/** Creates the invoice for a booking if it does not have one yet. `c` is a transaction connection. Returns the invoice row. */
export async function createInvoice(c, booking, adminId) {
  const [[existing]] = await c.query('SELECT * FROM invoices WHERE booking_id=?', [booking.id]);
  if (existing) return existing;
  const [[qt]] = await c.query("SELECT * FROM quotations WHERE booking_id=? AND status IN ('sent','accepted') ORDER BY id DESC LIMIT 1", [booking.id]);
  if (!qt) throw Object.assign(new Error('No quotation to invoice'), { status: 400 });
  const br = jparse(qt.breakdown);
  const [settings] = await c.query('SELECT `key`,value FROM site_settings');
  const s = Object.fromEntries(settings.map((x) => [x.key, x.value]));
  const [stops] = await c.query('SELECT location_name FROM booking_stops WHERE booking_id=? ORDER BY stop_order', [booking.id]);
  const [vehicles] = await c.query('SELECT v.name FROM booking_vehicles bv JOIN vehicles v ON v.id=bv.vehicle_id WHERE bv.booking_id=?', [booking.id]);
  const details = jparse(booking.service_details) || {};
  const snapshot = {
    business: { name: s.site_name || 'Urbania Bangalore', address: s.address || '', phone: s.phone || '', email: s.email || '', gstin: s.gstin || '', cancellation_policy: s.cancellation_policy || '' },
    customer: { name: booking.customer_name, mobile: booking.customer_mobile, email: booking.customer_email, company: details.company_name || '', gstin: details.gst_number || '' },
    trip: { reference: booking.reference, service: booking.service_code, start_date: booking.start_date, return_date: booking.return_date, passengers: booking.passengers,
      route: stops.map((x) => x.location_name), vehicles: vehicles.map((v) => v.name) },
    lines: br.lines || [], quote_number: qt.quote_number, terms: qt.terms || '',
  };
  const [r] = await c.query('INSERT INTO invoices (booking_id,invoice_number,quotation_id,base_subtotal,subtotal,gst_percent,gst,total,original_subtotal,original_gst,original_total,snapshot,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [booking.id, `TMP-${booking.id}`, qt.id, br.subtotal ?? qt.total, br.subtotal ?? qt.total, br.gst_percent ?? 0, br.gst ?? 0, qt.total, br.subtotal ?? qt.total, br.gst ?? 0, qt.total, JSON.stringify(snapshot), adminId ?? null]);
  const number = `INV-${new Date().getFullYear()}-${String(r.insertId).padStart(5, '0')}`;
  await c.query('UPDATE invoices SET invoice_number=? WHERE id=?', [number, r.insertId]);
  await c.query("UPDATE quotations SET status='accepted' WHERE id=?", [qt.id]);
  const [[row]] = await c.query('SELECT * FROM invoices WHERE id=?', [r.insertId]);
  return row;
}

/** Streams the invoice as a PDF into `out` (an HTTP response). */
const PAY_TEXT = { unpaid: 'PAYMENT PENDING', pending_verification: 'PAYMENT PENDING', partly_paid: 'PARTLY PAID', paid: 'PAID', overpaid: 'PAID' };
const METHOD = { upi: 'UPI', cash: 'Cash', bank_transfer: 'Bank transfer', card: 'Card', cheque: 'Cheque', other: 'Other' };

/** Streams the invoice as an A4 PDF into `out`.
 *  which = 'original': the invoice issued when the booking was confirmed (the accepted price only, never any extras).
 *  which = 'final': the final trip invoice (original price + admin-confirmed extra charges), available once the trip is completed.
 *  pay = { payments, paid, balance, payment_status }: verified payments received so far (optional). Internal notes, costs and margins are never printed. */
export function renderInvoicePdf(inv, out, which = 'original', pay = null) {
  const finalDoc = which === 'final';
  const s = jparse(inv.snapshot);
  const amt = finalDoc ? { subtotal: inv.subtotal, gst: inv.gst, total: inv.total } : { subtotal: inv.original_subtotal ?? inv.base_subtotal ?? inv.subtotal, gst: inv.original_gst ?? inv.gst, total: inv.original_total ?? inv.total };
  const number = finalDoc && inv.final_invoice_number ? inv.final_invoice_number : inv.invoice_number;
  const isTax = !!s.business.gstin && Number(amt.gst) > 0;
  const GOLD = '#b48648', INK = '#10231e', GREY = '#666';

  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `${finalDoc ? 'Final invoice' : 'Invoice'} ${number}`, Author: s.business.name } });
  doc.pipe(out);
  const W = doc.page.width - 100;
  const line = (y, color = '#e4e0d4') => doc.moveTo(50, y).lineTo(50 + W, y).lineWidth(0.7).strokeColor(color).stroke();

  // header: logo + business on the left, document title on the right
  let hy = 46;
  try { if (fs.existsSync(LOGO)) { doc.image(LOGO, 50, hy, { height: 42 }); hy += 50; } } catch { /* a missing logo must never stop an invoice */ }
  if (hy === 46) { doc.fillColor(INK).fontSize(18).font('Helvetica-Bold').text(s.business.name, 50, hy); hy = doc.y + 2; }
  doc.fontSize(8.5).font('Helvetica').fillColor(GREY);
  [s.business.address, [s.business.phone, s.business.email].filter(Boolean).join('  |  '), s.business.gstin ? `GSTIN: ${s.business.gstin}` : ''].filter(Boolean).forEach((l) => { doc.text(l, 50, hy, { width: 290 }); hy = doc.y + 1; });
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(19).text(finalDoc ? (isTax ? 'FINAL TAX INVOICE' : 'FINAL INVOICE') : isTax ? 'TAX INVOICE' : 'INVOICE', 330, 46, { width: W - 280, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(GREY)
    .text(`Invoice no: ${number}`, 330, 74, { width: W - 280, align: 'right' })
    .text(`Date: ${dmy(finalDoc && inv.finalized_at ? inv.finalized_at : inv.issued_at)}`, { width: W - 280, align: 'right' })
    .text(`Booking ref: ${s.trip.reference}`, { width: W - 280, align: 'right' });
  if (pay) doc.font('Helvetica-Bold').fontSize(9).fillColor(pay.payment_status === 'paid' || pay.payment_status === 'overpaid' ? '#23704a' : GOLD).text(PAY_TEXT[pay.payment_status] || 'PAYMENT PENDING', 330, doc.y + 4, { width: W - 280, align: 'right' });

  let y = Math.max(hy, doc.y) + 14;
  line(y); y += 14;
  // billed to / journey
  doc.fillColor('#999').fontSize(8).font('Helvetica-Bold').text('BILLED TO', 50, y).text('JOURNEY', 320, y);
  y += 13;
  doc.fillColor(INK).fontSize(10.5).font('Helvetica-Bold').text(s.customer.company || s.customer.name, 50, y, { width: 240 });
  doc.font('Helvetica').fontSize(9).fillColor('#444');
  if (s.customer.company) doc.text(`Attn: ${s.customer.name}`, 50, doc.y, { width: 240 });
  doc.text(s.customer.mobile || '', 50, doc.y, { width: 240 }).text(s.customer.email || '', 50, doc.y, { width: 240 });
  if (s.customer.gstin) doc.text(`GSTIN: ${s.customer.gstin}`, 50, doc.y, { width: 240 });
  const leftEnd = doc.y;
  doc.fillColor('#444').fontSize(9).font('Helvetica').text(pt(s.trip.route.join('  >  ')), 320, y, { width: W - 270 });
  doc.text(`Date: ${dmy(s.trip.start_date)}${s.trip.return_date && String(s.trip.return_date).slice(0, 10) !== String(s.trip.start_date).slice(0, 10) ? ` to ${dmy(s.trip.return_date)}` : ''}`, 320, doc.y, { width: W - 270 });
  doc.text(`Vehicle: ${s.trip.vehicles.join(', ')}  |  Passengers: ${s.trip.passengers}`, 320, doc.y, { width: W - 270 });
  y = Math.max(leftEnd, doc.y) + 18;

  // charges table
  const head = (label, color = INK) => { doc.rect(50, y, W, 20).fill(color); doc.fillColor('#fff').font('Helvetica-Bold').fontSize(8.5).text(label, 58, y + 6).text('AMOUNT', 50, y + 6, { width: W - 8, align: 'right' }); y += 24; };
  const rows = (list) => { doc.font('Helvetica').fillColor(INK).fontSize(9.5); for (const l of list) { if (y > 690) { doc.addPage(); y = 60; } doc.text(pt(l.label), 58, y, { width: W - 150 }).text(fmt(l.amount), 50, y, { width: W - 8, align: 'right' }); y = Math.max(doc.y, y + 13) + 5; line(y - 2, '#f0ede4'); } };
  head('ORIGINAL BOOKING CHARGES');
  rows(s.lines);
  const extras = finalDoc && inv.extras_status === 'confirmed' ? jparse(inv.adjustments) || [] : []; // pending extras are never printed
  if (extras.length) { y += 6; head('ADDITIONAL CHARGES (confirmed after the trip)', GOLD); rows(extras); }

  // totals
  y += 6;
  const total = (label, val, bold, color = INK) => { if (y > 730) { doc.addPage(); y = 60; } doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 9.5).fillColor(color).text(label, 300, y, { width: 150 }).text(val, 50, y, { width: W - 8, align: 'right' }); y = doc.y + (bold ? 6 : 3); };
  if (extras.length) total('Original booking price', fmt(inv.original_total ?? inv.total));
  if (extras.length) total('Additional charges', fmt(extras.reduce((t, l) => t + Number(l.amount), 0)));
  total('Subtotal', fmt(amt.subtotal));
  if (Number(amt.gst) > 0) total(`GST (${Number(inv.gst_percent)}%)`, fmt(amt.gst));
  line(y, INK); y += 6;
  total(finalDoc ? 'Final total' : 'Total', fmt(amt.total), true);
  // payments received (verified only) and the balance
  if (pay) {
    const got = (pay.payments || []).filter((p) => !p.voided_at && p.verified_at);
    if (got.length) { y += 6; doc.font('Helvetica-Bold').fontSize(8.5).fillColor(GREY).text('PAYMENTS RECEIVED', 300, y); y = doc.y + 3; for (const p of got) total(`${dmy(p.paid_on)} · ${METHOD[p.method] || p.method}${p.kind === 'refund' ? ' (refund)' : ''}`, `${p.kind === 'refund' ? '-' : ''}${fmt(p.amount)}`, false, '#23704a'); }
    const due = finalDoc ? Number(amt.total) - Number(pay.paid) : Number(amt.total) - Number(pay.paid);
    line(y, '#d8d5cc'); y += 5;
    total('Amount paid', fmt(pay.paid)); total('Balance due', fmt(Math.max(due, 0)), true, due > 0 ? '#9a4a10' : '#23704a');
  }

  // terms
  y += 14;
  doc.font('Helvetica').fontSize(8.5).fillColor(GREY);
  const notes = [s.terms && `Terms: ${pt(s.terms)}`, finalDoc ? `Quotation ${s.quote_number}. Extra charges were confirmed by us after the trip.` : `Quotation ${s.quote_number}. Payment as agreed in your quotation.`, s.business.cancellation_policy && `Cancellation: ${pt(s.business.cancellation_policy)}`].filter(Boolean);
  for (const n of notes) { if (y > 740) { doc.addPage(); y = 60; } doc.text(n, 50, y, { width: W }); y = doc.y + 5; }
  doc.page.margins.bottom = 0; // the footer sits inside the bottom margin; without this PDFKit would start a new page
  doc.fontSize(8).fillColor('#999').text(`Thank you for travelling with ${s.business.name}. This is a computer-generated invoice and needs no signature.`, 50, 790, { width: W, align: 'center', lineBreak: false });
  doc.end();
}
