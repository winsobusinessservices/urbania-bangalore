-- Airport: separate drop fare + free waiting time, on group fares and on vehicle-specific prices.
ALTER TABLE category_service_pricing ADD COLUMN drop_fare DECIMAL(10,2) NULL AFTER base_fare, ADD COLUMN free_waiting_minutes INT NULL AFTER waiting_charge_per_hour;
ALTER TABLE vehicle_pricing ADD COLUMN drop_fare DECIMAL(10,2) NULL AFTER base_fare, ADD COLUMN free_waiting_minutes INT NULL AFTER waiting_charge_per_hour;
-- Local rental: does the package clock start at the customer's pickup, or at our garage?
ALTER TABLE local_packages ADD COLUMN start_policy ENUM('pickup','garage') NOT NULL DEFAULT 'pickup' AFTER service_area;
-- Local rental: the real km / hours of the trip, entered by the admin when the trip ends (used to price extras).
ALTER TABLE bookings ADD COLUMN actual_km DECIMAL(8,1) NULL, ADD COLUMN actual_hours DECIMAL(5,1) NULL;
