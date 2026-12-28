-- Optional per-vehicle wedding decoration prices (fall back to the general decoration rules when empty).
ALTER TABLE vehicle_pricing
  ADD COLUMN decoration_basic DECIMAL(10,2) NULL AFTER extra_trip_charge,
  ADD COLUMN decoration_premium DECIMAL(10,2) NULL AFTER decoration_basic;
