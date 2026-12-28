-- MySQL unique keys ignore rows containing NULL, so "default" (service_code NULL) rows could be duplicated
-- and an admin rate change was silently ignored. Remove duplicates (keep the newest) and enforce uniqueness
-- through a generated non-NULL key.

DELETE a FROM vehicle_pricing a
  JOIN vehicle_pricing b ON a.vehicle_id = b.vehicle_id AND a.service_code <=> b.service_code AND a.id < b.id;

-- add the new key first: the foreign key on vehicle_id needs an index at all times
ALTER TABLE vehicle_pricing
  ADD COLUMN service_key VARCHAR(20) GENERATED ALWAYS AS (COALESCE(service_code, 'all')) STORED,
  ADD UNIQUE KEY uq_vehicle_service_key (vehicle_id, service_key);
ALTER TABLE vehicle_pricing DROP INDEX uq_vehicle_service;

-- seed re-runs duplicated global rules the same way
DELETE a FROM pricing_rules a
  JOIN pricing_rules b ON a.rule_key = b.rule_key AND a.service_code <=> b.service_code AND a.start_date <=> b.start_date AND a.id > b.id;
