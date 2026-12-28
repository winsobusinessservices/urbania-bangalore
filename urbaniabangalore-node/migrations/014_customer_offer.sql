-- The price the customer has in mind (optional). It is only shown to the admin next to our estimate;
-- it never changes the estimate, the quotation or the invoice.
ALTER TABLE bookings ADD COLUMN customer_offer DECIMAL(12,2) NULL AFTER total_amount;
