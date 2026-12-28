// One SELECT used by the dashboard and the bookings list so both show the same card data.
export const CARD_SQL = `SELECT b.id,b.reference,b.customer_name,b.customer_mobile,b.service_code,b.start_date,b.start_time,b.return_date,b.passengers,b.status,
  b.total_amount,b.custom_quote,b.customer_accepted_at,b.route_approximate,b.created_at,
  (SELECT i.total FROM invoices i WHERE i.booking_id=b.id AND i.status<>'cancelled' ORDER BY i.id DESC LIMIT 1) invoice_total,
  (SELECT i.status FROM invoices i WHERE i.booking_id=b.id AND i.status<>'cancelled' ORDER BY i.id DESC LIMIT 1) invoice_status,
  (SELECT location_name FROM booking_stops s WHERE s.booking_id=b.id ORDER BY stop_order LIMIT 1) pickup,
  (SELECT location_name FROM booking_stops s WHERE s.booking_id=b.id ORDER BY stop_order LIMIT 1 OFFSET 1) destination,
  (SELECT GROUP_CONCAT(v.name SEPARATOR ', ') FROM booking_vehicles bv JOIN vehicles v ON v.id=bv.vehicle_id WHERE bv.booking_id=b.id) vehicles
  FROM bookings b`;
