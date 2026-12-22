-- "Last updated" for the pricing dashboard
ALTER TABLE vehicle_pricing ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE local_packages  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE pricing_rules   ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- Extra km / extra hour charge for ONE vehicle in the local rental packages.
-- Wins over the package's own extra rates (which stay as the default for vehicles without a row).
CREATE TABLE local_vehicle_extras (
  vehicle_id INT NOT NULL PRIMARY KEY,
  extra_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_hour_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

-- Who changed which price, and when (the values they saved are kept as a JSON copy).
CREATE TABLE pricing_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NULL,
  admin_name VARCHAR(150) NULL,
  method VARCHAR(8) NOT NULL,
  path VARCHAR(255) NOT NULL,
  summary VARCHAR(255) NOT NULL,
  body JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_created (created_at)
);
