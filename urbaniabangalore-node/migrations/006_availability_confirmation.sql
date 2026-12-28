-- Admin must confirm the vehicle is free before a price can be sent (enforced in the API).
ALTER TABLE bookings ADD COLUMN availability_confirmed_at DATETIME NULL AFTER customer_accepted_at;
