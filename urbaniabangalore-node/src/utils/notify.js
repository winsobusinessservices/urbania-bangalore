// WhatsApp-first notifications. Email is OFF unless SMTP is configured.
//  - WHATSAPP_PROVIDER=manual (default): messages are queued with a click-to-send wa.me link for staff.
//  - WHATSAPP_PROVIDER=meta: sent automatically through the WhatsApp Cloud API (all messages).
//  - WHATSAPP_PROVIDER=callmebot: ADMIN alerts sent automatically through the free CallMeBot service
//    (needs CALLMEBOT_APIKEY; it can only message the number that registered). Customer messages stay click-to-send.
//  - ADMIN_NOTIFY_EMAIL: new-booking alerts are also emailed to this address (needs SMTP_*).
import nodemailer from 'nodemailer';
import { query, one } from '../config/db.js';
import { env } from '../config/env.js';

const provider = () => (process.env.WHATSAPP_PROVIDER || 'manual').toLowerCase();
// Mail settings may be written as SMTP_* or EMAIL_* (EMAIL_HOST, EMAIL_PORT, EMAIL_HOST_USER, EMAIL_HOST_PASSWORD). Port 465 means a secure (SSL) connection.
const mail = () => {
  const e = process.env;
  const port = Number(e.SMTP_PORT && e.SMTP_HOST ? e.SMTP_PORT : e.EMAIL_PORT || e.SMTP_PORT || 587);
  const user = e.SMTP_USER || e.EMAIL_HOST_USER || '';
  return { host: e.SMTP_HOST || e.EMAIL_HOST || '', port, secure: e.SMTP_SECURE ? e.SMTP_SECURE === 'true' : port === 465, user, pass: e.SMTP_PASS || e.EMAIL_HOST_PASSWORD || '',
    from: e.SMTP_FROM && /@/.test(e.SMTP_FROM) ? e.SMTP_FROM : user ? `Urbania Bangalore <${user}>` : '' };
};
const emailOn = () => !!mail().host;

export const waNumber = (raw) => {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 10) return '91' + d;
  return d.length >= 11 ? d : '';
};
export const waLink = (to, text) => (waNumber(to) ? `https://wa.me/${waNumber(to)}?text=${encodeURIComponent(text)}` : null);

let warnedSite = false;
// Customer links (quotation, invoice) must use the real website address. In production a localhost address is a configuration mistake: say so loudly.
const site = () => {
  const u = (process.env.PUBLIC_SITE_URL || env.corsOrigins[0] || '').replace(/\/$/, '');
  if (!warnedSite && process.env.NODE_ENV === 'production' && (!u || /localhost|127\.0\.0\.1/.test(u))) {
    warnedSite = true;
    console.error('[config] PUBLIC_SITE_URL is missing or points to localhost. Customer links in WhatsApp and email will not work. Set it to https://urbaniabangalore.com');
  }
  return u;
};
const quoteLink = (b) => `${site()}/quote/${b.reference}?token=${b.access_token}`;
const inr = (n) => (n != null ? `₹${Number(n).toLocaleString('en-IN')}` : '');
// Where the backend answers /api. Same as the website when the website proxies /api; set PUBLIC_API_URL when the backend has its own address
// (for example https://admin.urbaniabangalore.com), otherwise invoice links in WhatsApp and email give a 404.
const api = () => (process.env.PUBLIC_API_URL || '').trim().replace(/\/$/, '') || site();
// doc: 'original' = the invoice issued at confirmation (accepted price only); 'final' = the final trip invoice (completed trips only)
const invoiceLink = (b, doc = 'original') => `${api()}/api/bookings/${b.reference}/invoice.pdf?token=${b.access_token}${doc === 'original' ? '&doc=original' : ''}`;
const when = (b) => `${b.start_date instanceof Date ? b.start_date.toISOString().slice(0, 10) : String(b.start_date).slice(0, 10)}${b.start_time ? ` at ${String(b.start_time).slice(0, 5)}` : ''}`;
const trip = (b, x) => [`Trip: ${x.route || 'as requested'}`, `Date: ${when(b)}${b.return_date ? ` to ${String(b.return_date instanceof Date ? b.return_date.toISOString() : b.return_date).slice(0, 10)}` : ''}`, `Passengers: ${b.passengers}`, x.vehicles && `Vehicle: ${x.vehicles}`].filter(Boolean).join('\n');
const sign = (x) => `\n\n– ${x.biz?.name || 'Urbania Bangalore'}${x.biz?.phone ? ` | ${x.biz.phone}` : ''}`;
const TEMPLATES = {
  booking_created: { customer: (b, x) => `Hi ${b.customer_name}, thank you for your request! 🙏\n\nReference: *${b.reference}*\n${trip(b, x)}\n${x.customQuote ? 'Price: we will prepare it for you.' : `Estimated fare: ${inr(x.total)} (final price in your quotation)`}\n\n*What happens next*\n1. We check the vehicle is free for your dates\n2. We send you the final price here on WhatsApp\n3. You accept it with one tap and we confirm your booking\n\nNothing is booked or charged yet.\nTrack your request: ${quoteLink(b)}${sign(x)}`,
    admin: (b, x) => `New request ${b.reference}: ${b.customer_name} (${b.customer_mobile}), ${b.service_code}, ${b.start_date}, ${b.passengers} pax${x.customQuote ? ', price needed' : `, est. ${inr(x.total)}`}${x.offer ? `. Customer would like to pay ${inr(x.offer)} - review both prices and call them` : ''}` },
  checking_availability: { customer: (b, x) => `Hi ${b.customer_name}, we are now checking vehicle availability for your trip *${b.reference}* on ${when(b)}.\n\nYou will get your final price here shortly. No action is needed from you.\nTrack: ${quoteLink(b)}${sign(x)}` },
  quotation_shared: { customer: (b, x) => `Hi ${b.customer_name}, your price is ready! ✅\n\nReference: *${b.reference}*\n${trip(b, x)}\n\n*Total: ${inr(x.total)}*${x.valid_until ? `\nValid until: ${x.valid_until}` : ''}\n\nTo accept, open this link and tap *Accept*:\n${quoteLink(b)}\n\nAfter you accept, we confirm your vehicle and send your booking confirmation and invoice on WhatsApp.${sign(x)}` },
  customer_accepted: { customer: (b, x) => `Hi ${b.customer_name}, thank you for accepting the price for *${b.reference}*.\n\nWe are now confirming your vehicle. You will get your booking confirmation and invoice here very soon.${sign(x)}`,
    admin: (b) => `Customer ${b.customer_name} accepted the price for ${b.reference}. Check the vehicle and confirm the booking.` },
  booking_confirmed: { customer: (b, x) => `Hi ${b.customer_name}, your booking is *CONFIRMED* ✅\n\nReference: *${b.reference}*\n${trip(b, x)}\n*Confirmed booking price: ${inr(x.invoice?.original_total ?? x.total)}*\n\nYour booking invoice${x.invoice ? ` (${x.invoice.invoice_number})` : ''}:\n${invoiceLink(b, 'original')}\n\nWe will share the driver and vehicle details before your trip, and send a reminder the day before.\nNeed to change something? Reply to this message.\n\nThank you for choosing ${x.biz?.name || 'Urbania Bangalore'}!${sign(x)}` },
  booking_rejected: { customer: (b, x) => `Hi ${b.customer_name}, sorry — we are unable to take your request *${b.reference}*.${x.reason ? `\nReason: ${x.reason}` : ''}\n\nPlease message us and we will happily help with other dates or vehicles.${sign(x)}` },
  booking_cancelled: { customer: (b, x) => `Hi ${b.customer_name}, your booking *${b.reference}* has been cancelled.${x.reason ? `\nReason: ${x.reason}` : ''}\n\nIf this is unexpected, or you would like to rebook, just reply to this message.${sign(x)}`,
    admin: (b) => `Booking ${b.reference} (${b.customer_name}) was cancelled.` },
  trip_completed: { customer: (b, x) => `Hi ${b.customer_name}, thank you for travelling with us! 🙏\n\nYour trip *${b.reference}* is complete${x.invoice ? `. Your final invoice${x.invoice.total ? ` (${inr(x.invoice.total)}${Number(x.invoice.total) !== Number(x.invoice.original_total) ? `: booking price ${inr(x.invoice.original_total)} plus the extra charges you approved` : ''})` : ''} is here: ${invoiceLink(b, 'final')}` : '.'}\n\nWe hope you had a comfortable journey. If you liked the service, please tell your friends and family — and we would love to drive you again.${sign(x)}` },
  invoice_sent: { customer: (b, x) => {
      const i = x.invoice || {}, final = !!x.final, hasExtras = i.extras_status === 'confirmed' && Number(i.total) !== Number(i.original_total);
      return `Hi ${b.customer_name}, here is your ${final ? 'FINAL invoice' : 'booking invoice'} ${final && i.final_invoice_number ? i.final_invoice_number : i.invoice_number ?? ''} for *${b.reference}*.\n\n` +
        `Booking price: ${inr(i.original_total)}\n${hasExtras ? `Approved extra charges: ${inr(Number(i.total) - Number(i.original_total))}\n*Final total: ${inr(i.total)}*\n` : final ? '' : ''}` +
        `${x.paid > 0 ? `Paid so far: ${inr(x.paid)}\n` : ''}*Balance due: ${inr(x.balance)}*\n\nDownload it here: ${invoiceLink(b, final ? 'final' : 'original')}${sign(x)}`;
    } },
  additional_charges: { customer: (b, x) => `Hi ${b.customer_name}, your trip *${b.reference}* went beyond what was booked, so there are some extra charges:\n\n${(x.extras || []).map((l) => `• ${l.label}: ${inr(l.amount)}`).join('\n')}\n\nBooking price: ${inr(x.original)}\nExtra charges: ${inr(x.extraTotal)}\n*Revised total: ${inr(x.revised)}*\n\nPlease reply *OK* to approve these charges, or message us if something looks wrong. Your final invoice will be sent after the trip is completed.${sign(x)}` },
  payment_received: { customer: (b, x) => `Hi ${b.customer_name}, we have received your payment of *${inr(x.amount)}* for ${b.reference}. Thank you! 🙏\n${x.balance > 0 ? `Balance remaining: ${inr(x.balance)}` : 'Your invoice is now fully paid. ✅'}${sign(x)}` },
  trip_reminder: { customer: (b, x) => `Hi ${b.customer_name}, a reminder that your trip *${b.reference}* is tomorrow.\n\n${trip(b, x)}\n\nPlease be ready at the pickup point on time. Safe travels!${sign(x)}`,
    admin: (b) => `Upcoming trip tomorrow: ${b.reference} – ${b.customer_name} (${b.customer_mobile}), ${b.service_code}.` },
};

// Email (only when SMTP_HOST is set). A row is stored either way, so admin can see what was or was not sent.
let transport;
async function sendEmail(to, subject, text) {
  const m = mail();
  // Timeouts: a slow or unreachable mail server must not keep a button (payment, confirm...) waiting for minutes.
  transport ??= nodemailer.createTransport({ host: m.host, port: m.port, secure: m.secure, auth: m.user ? { user: m.user, pass: m.pass } : undefined, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000 });
  await transport.sendMail({ from: m.from, to, subject, text });
}
async function queueEmail({ bookingId, recipient, event, text, audience = 'customer' }) {
  if (!recipient) return;
  const x = await query('INSERT INTO notifications (booking_id,channel,audience,recipient,event,payload,status) VALUES (?,?,?,?,?,?,?)', [bookingId, 'email', audience, recipient, event, JSON.stringify({ text }), 'pending']);
  try { await sendEmail(recipient, 'Urbania Bangalore – ' + event.replace(/_/g, ' '), text); await query("UPDATE notifications SET status='sent' WHERE id=?", [x.insertId]); }
  catch (e) { await query("UPDATE notifications SET status='failed',error=? WHERE id=?", [String(e.message).slice(0, 490), x.insertId]); }
}

async function sendMeta(to, text) {
  const id = process.env.WHATSAPP_PHONE_NUMBER_ID, token = process.env.WHATSAPP_TOKEN;
  if (!id || !token) throw new Error('WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_TOKEN not set');
  const r = await fetch(`https://graph.facebook.com/v20.0/${id}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: waNumber(to), type: 'text', text: { body: text } }),
  });
  if (!r.ok) throw new Error(`WhatsApp API ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function sendCallMeBot(to, text) {
  const key = process.env.CALLMEBOT_APIKEY;
  if (!key) throw new Error('CALLMEBOT_APIKEY not set');
  const r = await fetch(`https://api.callmebot.com/whatsapp.php?phone=${waNumber(to)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15000) });
  const body = await r.text();
  if (!r.ok || /error|apikey is invalid|not.*registered/i.test(body)) throw new Error(`CallMeBot: ${body.replace(/<[^>]+>/g, ' ').trim().slice(0, 200)}`);
}

async function queue({ bookingId, audience, recipient, event, text }) {
  const to = waNumber(recipient);
  if (!to) return null;
  const link = waLink(to, text);
  const x = await query('INSERT INTO notifications (booking_id,channel,audience,recipient,event,payload,status) VALUES (?,?,?,?,?,?,?)',
    [bookingId, 'whatsapp', audience, to, event, JSON.stringify({ text, link }), 'pending']);
  if (provider() === 'meta') {
    try { await sendMeta(to, text); await query("UPDATE notifications SET status='sent' WHERE id=?", [x.insertId]); }
    catch (e) { await query("UPDATE notifications SET status='failed',error=? WHERE id=?", [String(e.message).slice(0, 490), x.insertId]); }
  } else if (provider() === 'callmebot' && audience === 'admin') {
    try { await sendCallMeBot(to, text); await query("UPDATE notifications SET status='sent' WHERE id=?", [x.insertId]); }
    catch (e) { await query("UPDATE notifications SET status='failed',error=? WHERE id=?", [String(e.message).slice(0, 490), x.insertId]); }
  }
  return link;
}

/** Queue WhatsApp messages for a booking event. Never throws: a notification problem must not fail a booking. */
export async function notifyBooking(booking, event, extra = {}) {
  try {
    const t = TEMPLATES[event];
    if (!t) return;
    const stops = await query('SELECT location_name FROM booking_stops WHERE booking_id=? ORDER BY stop_order', [booking.id]);
    const veh = await query('SELECT v.name FROM booking_vehicles bv JOIN vehicles v ON v.id=bv.vehicle_id WHERE bv.booking_id=?', [booking.id]);
    const short = (s) => String(s).split(',')[0];
    extra = { route: stops.length ? [short(stops[0].location_name), ...(stops.length > 1 ? [short(stops.at(-1).location_name)] : [])].join(' → ') : '', vehicles: veh.map((v) => v.name).join(', '), ...extra };
    const setting = async (k) => (await one('SELECT value FROM site_settings WHERE `key`=?', [k]))?.value;
    extra.biz = { name: await setting('site_name'), phone: await setting('phone') };
    const adminPhone = process.env.ADMIN_WHATSAPP || (await setting('admin_notify_whatsapp')) || (await setting('whatsapp'));
    if (t.customer) await queue({ bookingId: booking.id, audience: 'customer', recipient: booking.customer_mobile, event, text: t.customer(booking, extra) });
    if (t.admin) await queue({ bookingId: booking.id, audience: 'admin', recipient: adminPhone, event, text: t.admin(booking, extra) });
    if (emailOn() && t.admin && process.env.ADMIN_NOTIFY_EMAIL) await queueEmail({ bookingId: booking.id, audience: 'admin', recipient: process.env.ADMIN_NOTIFY_EMAIL, event, text: t.admin(booking, extra) });
    if (emailOn() && t.customer) await queueEmail({ bookingId: booking.id, recipient: booking.customer_email, event, text: t.customer(booking, extra) });
  } catch (e) { console.error('notify failed', e.message); }
}

/** wa.me link the CUSTOMER can tap to message the business with their booking details (works with a normal WhatsApp). */
export async function customerChatLink(booking, total) {
  const biz = process.env.ADMIN_WHATSAPP || (await one("SELECT value FROM site_settings WHERE `key`='whatsapp'"))?.value;
  return waLink(biz, `Hi Urbania Bangalore, I just submitted booking ${booking.reference} (${booking.start_date}, ${booking.passengers} passengers, est. ${inr(total)}). Please confirm.`);
}

/** Sends a test alert on every configured channel and reports exactly what happened (used by the admin Test button). */
export async function sendTestAlerts() {
  const text = 'Test alert from Urbania Bangalore: if you can read this, new-booking alerts are working.';
  const out = { whatsapp: { mode: provider() }, email: { on: emailOn() } };
  const phone = process.env.ADMIN_WHATSAPP;
  out.whatsapp.to = waNumber(phone) || null;
  if (!out.whatsapp.to) out.whatsapp.result = 'ADMIN_WHATSAPP is not set';
  else if (provider() === 'meta') { try { await sendMeta(phone, text); out.whatsapp.result = 'sent'; } catch (e) { out.whatsapp.result = 'failed: ' + e.message; } }
  else if (provider() === 'callmebot') { try { await sendCallMeBot(phone, text); out.whatsapp.result = 'sent'; } catch (e) { out.whatsapp.result = 'failed: ' + e.message; } }
  else { out.whatsapp.result = 'not automatic (provider=manual)'; out.whatsapp.link = waLink(phone, text); }
  out.email.to = process.env.ADMIN_NOTIFY_EMAIL || null;
  if (!emailOn()) out.email.result = 'SMTP is not configured';
  else if (!out.email.to) out.email.result = 'ADMIN_NOTIFY_EMAIL is not set';
  else { try { await sendEmail(out.email.to, 'Urbania Bangalore – test alert', text); out.email.result = 'sent'; } catch (e) { out.email.result = 'failed: ' + e.message; } }
  return out;
}
