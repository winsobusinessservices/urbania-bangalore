-- 005: service-specific pricing, owner approval, customer acceptance, temporary vehicle holds, saved routes.

-- 1) vehicle_pricing: one row per vehicle AND service (no more "default for everything" rate)
ALTER TABLE vehicle_pricing
  ADD COLUMN pricing_type ENUM('FIXED','PER_KM','PACKAGE','CUSTOM_QUOTE') NOT NULL DEFAULT 'PER_KM' AFTER service_code,
  ADD COLUMN included_km INT NOT NULL DEFAULT 0 COMMENT 'km covered by the fixed fare (airport / transfer)' AFTER base_fare,
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN approved_at TIMESTAMP NULL COMMENT 'NULL = suggested but not approved by the owner, so never shown to customers';

-- old "default" rows (service_code NULL) become explicit outstation rows, unapproved until the owner reviews them
INSERT INTO vehicle_pricing (vehicle_id, service_code, pricing_type, per_km_rate, min_km_per_day, driver_allowance_per_day, night_allowance,
                             extra_km_rate, waiting_charge_per_hour, extra_hour_rate, base_fare, included_km, is_active, approved_at)
SELECT d.vehicle_id, 'outstation', 'PER_KM', d.per_km_rate, d.min_km_per_day, d.driver_allowance_per_day, d.night_allowance,
       d.extra_km_rate, d.waiting_charge_per_hour, d.extra_hour_rate, 0, 0, 1, NULL
FROM vehicle_pricing d
WHERE d.service_code IS NULL
  AND NOT EXISTS (SELECT 1 FROM vehicle_pricing o WHERE o.vehicle_id = d.vehicle_id AND o.service_code = 'outstation');
DELETE FROM vehicle_pricing WHERE service_code IS NULL;
-- rows that already had an explicit service stay as they were, but also need approval
UPDATE vehicle_pricing SET approved_at = NULL;
UPDATE vehicle_pricing SET pricing_type = 'FIXED'   WHERE service_code IN ('airport');
UPDATE vehicle_pricing SET pricing_type = 'PACKAGE' WHERE service_code = 'local';

-- 2) GST must not be assumed: switch the seeded 5% off until the owner confirms the rate with their accountant
UPDATE pricing_rules SET is_active = 0 WHERE rule_key = 'gst_percent';

-- 3) bookings: customer acceptance + the route that was priced
ALTER TABLE bookings
  ADD COLUMN customer_accepted_at TIMESTAMP NULL AFTER status,
  ADD COLUMN route_polyline MEDIUMTEXT NULL,
  ADD COLUMN route_approximate TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN custom_quote TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = no approved tariff, price to be set by admin';

-- 4) temporary reservation while a quotation is waiting for the customer
ALTER TABLE booking_vehicles
  ADD COLUMN hold_until DATETIME NULL COMMENT 'quote validity; vehicle counts as busy for other bookings until then';

-- 5) which services a vehicle may be used for (NULL = all)
ALTER TABLE vehicles ADD COLUMN allowed_services JSON NULL;
