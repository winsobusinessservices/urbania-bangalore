// Trip reminders: once an hour, message customers (and admin) the day before a CONFIRMED trip. Sent at most once per booking.
import { query } from '../config/db.js';
import { notifyBooking } from './notify.js';

export async function sendDueReminders() {
  const rows = await query(`SELECT b.* FROM bookings b WHERE b.status='confirmed' AND b.start_date=DATE_ADD(CURDATE(), INTERVAL 1 DAY)
    AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.booking_id=b.id AND n.event='trip_reminder')`);
  for (const b of rows) await notifyBooking(b, 'trip_reminder');
  return rows.length;
}
export function startReminders() {
  const run = () => sendDueReminders().catch((e) => console.error('reminders failed', e.message));
  setTimeout(run, 30_000);
  return setInterval(run, 60 * 60 * 1000).unref();
}
