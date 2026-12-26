-- Who drives a booking, and when the trip details were last prepared for them (WhatsApp, sent by hand).
ALTER TABLE bookings
  ADD COLUMN driver_name VARCHAR(100) NULL,
  ADD COLUMN driver_mobile VARCHAR(20) NULL,
  ADD COLUMN driver_message_at DATETIME NULL;
