import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/db.js';
import { validate } from '../middleware/validate.js';
import { wrap, ok } from '../utils/http.js';

/** Ids of the given (or all active) vehicles NOT blocked, confirmed-booked, or temporarily held (quote out) within [start,end]. */
export async function freeVehicleIds(start, end, { ids, excludeBookingId = 0, conn } = {}) {
  const run = conn ? async (s, p) => (await conn.query(s, p))[0] : query;
  const rows = await run(
    `SELECT v.id FROM vehicles v WHERE v.is_active=1 ${ids ? 'AND v.id IN (?)' : ''}
     AND NOT EXISTS (SELECT 1 FROM vehicle_availability a WHERE a.vehicle_id=v.id AND a.start_date<=? AND a.end_date>=?)
     AND NOT EXISTS (SELECT 1 FROM booking_vehicles bv WHERE bv.vehicle_id=v.id AND (bv.is_confirmed=1 OR bv.hold_until>NOW()) AND bv.booking_id<>?
                     AND bv.start_date<=? AND bv.end_date>=?)`,
    [...(ids ? [ids] : []), end, start, excludeBookingId, end, start]);
  return rows.map((r) => r.id);
}

const q = z.object({
  start_date: z.string().date(), end_date: z.string().date().optional(), passengers: z.coerce.number().int().min(1).max(60).default(1),
});
const r = Router();
r.get('/', validate(q, 'query'), wrap(async (req, res) => {
  const { start_date, passengers } = req.query;
  const end = req.query.end_date ?? start_date;
  const free = new Set(await freeVehicleIds(start_date, end));
  const vehicles = await query('SELECT id,name,seats,has_ac,has_recliner,has_charging FROM vehicles WHERE is_active=1 ORDER BY seats');
  ok(res, vehicles.map((v) => ({ ...v, available: free.has(v.id), suitable: v.seats >= passengers })));
}));
export default r;
