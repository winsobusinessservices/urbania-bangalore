-- Invoice stages: the ORIGINAL invoice (issued at confirmation) is never changed by later extra charges.
-- Extras start as 'pending'; only after an admin confirms them do they count, and the FINAL invoice is made when the trip is completed.
ALTER TABLE invoices
  ADD COLUMN original_subtotal DECIMAL(12,2) NULL AFTER total,
  ADD COLUMN original_gst DECIMAL(12,2) NULL AFTER original_subtotal,
  ADD COLUMN original_total DECIMAL(12,2) NULL AFTER original_gst,
  ADD COLUMN extras_status ENUM('none','pending','confirmed') NOT NULL DEFAULT 'none' AFTER adjustments,
  ADD COLUMN extras_confirmed_by INT NULL AFTER extras_status,
  ADD COLUMN extras_confirmed_at TIMESTAMP NULL AFTER extras_confirmed_by,
  ADD COLUMN final_invoice_number VARCHAR(40) NULL AFTER invoice_number;

UPDATE invoices SET original_subtotal = COALESCE(base_subtotal, subtotal),
  original_gst = ROUND(COALESCE(base_subtotal, subtotal) * gst_percent / 100, 2),
  original_total = ROUND(COALESCE(base_subtotal, subtotal) * (1 + gst_percent / 100), 2);

-- Extras that were already on an invoice: on a finished trip they stand as confirmed; on a trip still to be completed they go back to
-- 'pending' (kept, not lost) and the invoice returns to the amount the customer accepted.
UPDATE invoices i JOIN bookings b ON b.id = i.booking_id SET i.extras_status = 'confirmed', i.extras_confirmed_at = NOW()
  WHERE b.status = 'completed' AND i.adjustments IS NOT NULL AND JSON_LENGTH(i.adjustments) > 0;
UPDATE invoices i JOIN bookings b ON b.id = i.booking_id SET i.extras_status = 'pending', i.subtotal = i.original_subtotal, i.gst = i.original_gst, i.total = i.original_total
  WHERE b.status <> 'completed' AND i.adjustments IS NOT NULL AND JSON_LENGTH(i.adjustments) > 0;
UPDATE invoices SET final_invoice_number = CONCAT(invoice_number, '-F') WHERE status = 'final';
