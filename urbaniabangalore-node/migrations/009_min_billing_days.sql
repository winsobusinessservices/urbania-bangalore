-- Minimum number of days charged for a vehicle (e.g. 2 for a vehicle that is never rented for a single day).
ALTER TABLE vehicle_pricing ADD COLUMN min_billing_days TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER min_km_per_day;
