-- Airport / corporate-transfer fares and local-rental package prices are now set once per pricing category
-- (Standard, Premium, Luxury) instead of once per vehicle. Existing per-vehicle rows stay in place and are
-- only used by a vehicle that has no pricing category.
CREATE TABLE IF NOT EXISTS category_service_pricing (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  service_code ENUM('airport','corporate') NOT NULL,
  base_fare DECIMAL(10,2) NOT NULL DEFAULT 0,
  included_km INT NOT NULL DEFAULT 0,
  extra_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  waiting_charge_per_hour DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  approved_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cat_service (category_id, service_code),
  FOREIGN KEY (category_id) REFERENCES pricing_categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS local_package_category_prices (
  local_package_id INT NOT NULL,
  category_id INT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (local_package_id, category_id),
  FOREIGN KEY (local_package_id) REFERENCES local_packages(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES pricing_categories(id) ON DELETE CASCADE
);
