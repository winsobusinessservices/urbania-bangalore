import { Router } from 'express';
import { query } from '../config/db.js';
import { wrap, ok, json } from '../utils/http.js';
import { sendTestAlerts } from '../utils/notify.js';

const r = Router();
// Outbox for staff: each row has the message text and a click-to-send WhatsApp link.
r.get('/', wrap(async (req, res) => {
  const w = ['1=1'], p = [];
  if (req.query.status) { w.push('n.status=?'); p.push(req.query.status); }
  if (req.query.booking_id) { w.push('n.booking_id=?'); p.push(Number(req.query.booking_id)); }
  if (req.query.channel) { w.push('n.channel=?'); p.push(req.query.channel); }
  if (req.query.audience) { w.push('n.audience=?'); p.push(req.query.audience); }
  const rows = await query(`SELECT n.id,n.booking_id,b.reference,n.audience,n.recipient,n.event,n.payload,n.status,n.error,n.created_at
    FROM notifications n LEFT JOIN bookings b ON b.id=n.booking_id WHERE ${w.join(' AND ')} ORDER BY n.id DESC LIMIT 200`, p);
  ok(res, rows.map(({ payload, ...x }) => ({ ...x, text: json(payload, {}).text, link: json(payload, {}).link })));
}));
r.patch('/:id/sent', wrap(async (req, res) => { await query("UPDATE notifications SET status='sent' WHERE id=?", [req.params.id]); ok(res, { status: 'sent' }); }));
r.post('/test', wrap(async (req, res) => ok(res, await sendTestAlerts())));
export default r;
