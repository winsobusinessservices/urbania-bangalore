-- Airport destination zones: the road distance from KIA picks the zone, each zone has a fixed fare for each vehicle.
CREATE TABLE IF NOT EXISTS airport_zones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  max_km DECIMAL(6,1) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS airport_zone_fares (
  zone_id INT NOT NULL,
  vehicle_id INT NOT NULL,
  pickup_fare DECIMAL(10,2) NOT NULL,
  drop_fare DECIMAL(10,2) NULL,
  PRIMARY KEY (zone_id, vehicle_id),
  FOREIGN KEY (zone_id) REFERENCES airport_zones(id) ON DELETE CASCADE,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

-- Wedding / event pricing: a daily fare per vehicle, with the hours and trips it covers.
ALTER TABLE vehicle_pricing
  ADD COLUMN included_hours INT NULL AFTER included_km,
  ADD COLUMN included_trips INT NULL AFTER included_hours,
  ADD COLUMN extra_trip_charge DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER extra_hour_rate;

-- Corporate monthly contracts: the costs the admin's calculator uses for each vehicle.
CREATE TABLE IF NOT EXISTS corporate_cost_config (
  vehicle_id INT PRIMARY KEY,
  per_km_cost DECIMAL(8,2) NOT NULL DEFAULT 0,
  driver_monthly DECIMAL(10,2) NOT NULL DEFAULT 0,
  other_monthly DECIMAL(10,2) NOT NULL DEFAULT 0,
  overtime_per_hour DECIMAL(8,2) NOT NULL DEFAULT 0,
  extra_km_rate DECIMAL(8,2) NOT NULL DEFAULT 0,
  margin_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
