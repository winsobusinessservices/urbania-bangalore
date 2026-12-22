import { Router } from 'express';
import { query } from '../config/db.js';
import { wrap, ok } from '../utils/http.js';
import { CARD_SQL } from '../utils/bookingCards.js';

const r = Router();
r.get('/', wrap(async (_q, res) => {
  const [c] = await query(`SELECT COUNT(*) total,
    COALESCE(SUM(status='new'),0) new_requests,
    COALESCE(SUM(status='pending_confirmation'),0) checking,
    COALESCE(SUM(status='quote_sent'),0) price_sent,
    COALESCE(SUM(status='quote_sent' AND customer_accepted_at IS NOT NULL),0) accepted_waiting,
    COALESCE(SUM(status='confirmed'),0) confirmed,
    COALESCE(SUM(status='completed'),0) completed,
    COALESCE(SUM(status='confirmed' AND start_date>=CURDATE()),0) upcoming,
    COALESCE(SUM(status IN ('new','pending_confirmation','quote_sent','confirmed') AND start_date=CURDATE()),0) today
    FROM bookings`);
  const [rev] = await query("SELECT COALESCE(SUM(total_amount),0) revenue FROM bookings WHERE status IN ('confirmed','completed')");
  const lists = {
    new_requests: await query(`${CARD_SQL} WHERE b.status IN ('new','pending_confirmation') ORDER BY b.id DESC LIMIT 8`),
    awaiting_customer: await query(`${CARD_SQL} WHERE b.status='quote_sent' ORDER BY (b.customer_accepted_at IS NOT NULL) DESC, b.id DESC LIMIT 8`),
    upcoming: await query(`${CARD_SQL} WHERE b.status='confirmed' AND b.start_date>=CURDATE() ORDER BY b.start_date, b.start_time LIMIT 8`),
    today: await query(`${CARD_SQL} WHERE b.status IN ('new','pending_confirmation','quote_sent','confirmed') AND b.start_date=CURDATE() ORDER BY b.start_time LIMIT 8`),
  };
  const [pend] = await query('SELECT COUNT(*) n FROM vehicle_pricing WHERE approved_at IS NULL AND service_code IS NOT NULL');
  ok(res, { counts: c, revenue: rev.revenue, lists, pending_prices: pend.n });
}));
export default r;
