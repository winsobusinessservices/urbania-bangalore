-- Extra charges added to an invoice after the trip (extra km, extra hours, tolls...). The original lines stay untouched.
ALTER TABLE invoices ADD COLUMN base_subtotal DECIMAL(12,2) NULL AFTER quotation_id, ADD COLUMN adjustments JSON NULL AFTER snapshot;
UPDATE invoices SET base_subtotal = subtotal WHERE base_subtotal IS NULL;
