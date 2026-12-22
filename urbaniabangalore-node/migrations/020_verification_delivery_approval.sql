-- Payments: entered by staff, then VERIFIED (money actually received). Only verified payments count as paid.
ALTER TABLE payments
  ADD COLUMN verified_at TIMESTAMP NULL AFTER recorded_by,
  ADD COLUMN verified_by INT NULL AFTER verified_at,
  ADD COLUMN verification_note VARCHAR(255) NULL AFTER verified_by;

-- Invoice delivery: "message prepared" (a WhatsApp/email message was generated) is NOT "sent". Sent = an admin confirmed it was delivered.
ALTER TABLE invoices
  ADD COLUMN message_prepared_at TIMESTAMP NULL AFTER sent_at,
  ADD COLUMN sent_by INT NULL AFTER message_prepared_at,
  ADD COLUMN sent_via VARCHAR(20) NULL AFTER sent_by;
-- until now "sent_at" only recorded that the Send button had been pressed (a message was prepared)
UPDATE invoices SET message_prepared_at = sent_at, sent_at = NULL WHERE sent_at IS NOT NULL;

-- Customer approval of extra charges: separate from the admin's confirmation.
ALTER TABLE invoices
  ADD COLUMN customer_approved_at TIMESTAMP NULL AFTER extras_confirmed_at,
  ADD COLUMN customer_approval_method VARCHAR(20) NULL AFTER customer_approved_at,
  ADD COLUMN customer_approval_note VARCHAR(255) NULL AFTER customer_approval_method,
  ADD COLUMN customer_approval_recorded_by INT NULL AFTER customer_approval_note;
