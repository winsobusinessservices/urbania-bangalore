-- Shared per-km pricing: vehicles belong to a pricing category; change a category once and every vehicle in it follows.
CREATE TABLE pricing_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  per_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  min_km_per_day INT NOT NULL DEFAULT 300,
  driver_allowance_per_day DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0,       -- 0 = same as per_km_rate
  night_allowance DECIMAL(10,2) NOT NULL DEFAULT 0,     -- optional charge for each night away
  min_billing_days TINYINT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  approved_at DATETIME NULL,
  display_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
ALTER TABLE vehicles ADD COLUMN pricing_category_id INT NULL, ADD INDEX idx_vehicle_pricing_category (pricing_category_id),
  ADD CONSTRAINT fk_vehicle_pricing_category FOREIGN KEY (pricing_category_id) REFERENCES pricing_categories(id) ON DELETE RESTRICT;

-- Starting values supplied by the owner (editable in Admin > Pricing). Driver allowance is a suggestion.
INSERT INTO pricing_categories (name,slug,description,per_km_rate,min_km_per_day,driver_allowance_per_day,approved_at,display_order) VALUES
 ('Standard Vehicles','standard','Innova Crysta and Tempo Traveller',25,300,500,NOW(),1),
 ('Premium Urbania','premium','Force Urbania',40,300,700,NOW(),2),
 ('Luxury Recliner','luxury','Urbania Recliner',45,300,700,NOW(),3);

UPDATE vehicles SET pricing_category_id=(SELECT id FROM pricing_categories WHERE slug='standard') WHERE pricing_category_id IS NULL AND (name LIKE 'Innova%' OR name LIKE 'Tempo Traveller%');
UPDATE vehicles SET pricing_category_id=(SELECT id FROM pricing_categories WHERE slug='luxury') WHERE pricing_category_id IS NULL AND name LIKE '%Recliner%';
UPDATE vehicles SET pricing_category_id=(SELECT id FROM pricing_categories WHERE slug='premium') WHERE pricing_category_id IS NULL AND name LIKE 'Force Urbania%';
