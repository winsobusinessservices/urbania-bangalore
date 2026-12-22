CREATE TABLE admin_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('super_admin','manager','staff') NOT NULL DEFAULT 'staff',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE site_settings (
  `key` VARCHAR(100) PRIMARY KEY,
  value TEXT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code ENUM('airport','corporate','wedding','outstation') NOT NULL UNIQUE,
  title VARCHAR(150) NOT NULL,
  description TEXT,
  image_url VARCHAR(500),
  form_options JSON NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE vehicles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(170) NOT NULL UNIQUE,
  seats INT NOT NULL,
  has_ac TINYINT(1) NOT NULL DEFAULT 1,
  has_recliner TINYINT(1) NOT NULL DEFAULT 0,
  has_charging TINYINT(1) NOT NULL DEFAULT 0,
  luggage_capacity VARCHAR(100),
  features JSON NULL,
  description TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vehicle_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  url VARCHAR(500) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

-- Per-vehicle rates. service_code NULL = default for all services.
CREATE TABLE vehicle_pricing (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  service_code ENUM('airport','corporate','wedding','outstation','local') NULL,
  per_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  min_km_per_day INT NOT NULL DEFAULT 250,
  driver_allowance_per_day DECIMAL(10,2) NOT NULL DEFAULT 0,
  night_allowance DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  waiting_charge_per_hour DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_hour_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  base_fare DECIMAL(10,2) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_vehicle_service (vehicle_id, service_code),
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

CREATE TABLE vehicle_availability (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason ENUM('maintenance','blocked','other') NOT NULL DEFAULT 'blocked',
  note VARCHAR(255),
  created_by INT NULL,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

-- Global rules (GST %, special-date surcharges, toll estimate etc.)
CREATE TABLE pricing_rules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  rule_key VARCHAR(100) NOT NULL,
  label VARCHAR(150) NOT NULL,
  value_type ENUM('percent','amount','json') NOT NULL DEFAULT 'amount',
  value DECIMAL(12,2) NULL,
  config JSON NULL,
  service_code VARCHAR(20) NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_rule (rule_key, service_code, start_date)
);

CREATE TABLE local_packages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  hours INT NOT NULL,
  included_km INT NOT NULL,
  extra_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_hour_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  service_area VARCHAR(255),
  is_active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE local_package_prices (
  local_package_id INT NOT NULL,
  vehicle_id INT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (local_package_id, vehicle_id),
  FOREIGN KEY (local_package_id) REFERENCES local_packages(id) ON DELETE CASCADE,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

CREATE TABLE destinations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(170) NOT NULL UNIQUE,
  state VARCHAR(100),
  country VARCHAR(100) NOT NULL DEFAULT 'India',
  short_description VARCHAR(500),
  description MEDIUMTEXT,
  cover_image VARCHAR(500),
  starting_location VARCHAR(150) DEFAULT 'Bangalore',
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  distance_km INT NULL,
  travel_time VARCHAR(60),
  recommended_duration VARCHAR(60),
  best_season VARCHAR(120),
  seo_title VARCHAR(200),
  seo_description VARCHAR(400),
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE destination_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  destination_id INT NOT NULL,
  url VARCHAR(500) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE CASCADE
);

CREATE TABLE places_to_visit (
  id INT AUTO_INCREMENT PRIMARY KEY,
  destination_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  photos JSON NULL,
  maps_url VARCHAR(500),
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  address VARCHAR(300),
  opening_time VARCHAR(20),
  closing_time VARCHAR(20),
  visit_duration_minutes INT NULL,
  entry_fee_info VARCHAR(255),
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE CASCADE
);

CREATE TABLE tour_packages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  destination_id INT NOT NULL,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL UNIQUE,
  description TEXT,
  cover_image VARCHAR(500),
  gallery JSON NULL,
  duration_days INT NOT NULL,
  duration_nights INT NOT NULL DEFAULT 0,
  starting_location VARCHAR(150) NOT NULL DEFAULT 'Bangalore',
  final_drop_location VARCHAR(150) NULL,
  estimated_km INT NULL,
  estimated_travel_time VARCHAR(60),
  inclusions JSON NULL,
  exclusions JSON NULL,
  valid_from DATE NULL,
  valid_to DATE NULL,
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE CASCADE
);

CREATE TABLE tour_package_vehicles (
  package_id INT NOT NULL,
  vehicle_id INT NOT NULL,
  price DECIMAL(10,2) NULL COMMENT 'fixed package price; NULL = compute from rates',
  PRIMARY KEY (package_id, vehicle_id),
  FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);

CREATE TABLE tour_package_days (
  id INT AUTO_INCREMENT PRIMARY KEY,
  package_id INT NOT NULL,
  day_number INT NOT NULL,
  title VARCHAR(200),
  description TEXT,
  overnight_location VARCHAR(150),
  UNIQUE KEY uq_day (package_id, day_number),
  FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE
);

CREATE TABLE tour_package_stops (
  id INT AUTO_INCREMENT PRIMARY KEY,
  day_id INT NOT NULL,
  place_id INT NULL,
  label VARCHAR(200) NULL,
  stop_order INT NOT NULL DEFAULT 0,
  FOREIGN KEY (day_id) REFERENCES tour_package_days(id) ON DELETE CASCADE,
  FOREIGN KEY (place_id) REFERENCES places_to_visit(id) ON DELETE SET NULL
);

CREATE TABLE bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reference VARCHAR(30) NOT NULL UNIQUE,
  access_token CHAR(32) NOT NULL COMMENT 'needed to view booking publicly',
  service_code ENUM('airport','corporate','wedding','outstation','local','custom_tour','package') NOT NULL,
  trip_type ENUM('one_way','round_trip','multi_stop','local') NOT NULL DEFAULT 'one_way',
  package_id INT NULL,
  local_package_id INT NULL,
  start_date DATE NOT NULL,
  start_time TIME NULL,
  return_date DATE NULL,
  passengers INT NOT NULL,
  luggage VARCHAR(255),
  customer_name VARCHAR(150) NOT NULL,
  customer_mobile VARCHAR(20) NOT NULL,
  customer_email VARCHAR(190) NOT NULL,
  special_requirements TEXT,
  service_details JSON NULL COMMENT 'service-specific fields (flight no, GST, decoration...)',
  total_km DECIMAL(10,1) NULL,
  total_amount DECIMAL(12,2) NULL,
  status ENUM('new','pending_confirmation','quote_sent','confirmed','rejected','cancelled','completed') NOT NULL DEFAULT 'new',
  admin_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_status (status),
  INDEX idx_start (start_date),
  FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE SET NULL,
  FOREIGN KEY (local_package_id) REFERENCES local_packages(id) ON DELETE SET NULL
);

CREATE TABLE booking_stops (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  stop_order INT NOT NULL,
  kind ENUM('pickup','stop','overnight','drop') NOT NULL DEFAULT 'stop',
  location_name VARCHAR(255) NOT NULL,
  place_id VARCHAR(255) NULL COMMENT 'google place id',
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  leg_km DECIMAL(10,1) NULL,
  leg_minutes INT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

CREATE TABLE booking_vehicles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  vehicle_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_confirmed TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'only confirmed rows block availability',
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  INDEX idx_vehicle_dates (vehicle_id, start_date, end_date)
);

CREATE TABLE booking_fare_breakdown (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  source ENUM('estimate','quotation') NOT NULL DEFAULT 'estimate',
  breakdown JSON NOT NULL,
  total DECIMAL(12,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

CREATE TABLE booking_status_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  from_status VARCHAR(30) NULL,
  to_status VARCHAR(30) NOT NULL,
  note VARCHAR(500),
  changed_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

CREATE TABLE quotations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  quote_number VARCHAR(30) NOT NULL UNIQUE,
  breakdown JSON NOT NULL,
  total DECIMAL(12,2) NOT NULL,
  valid_until DATE NULL,
  terms TEXT,
  status ENUM('draft','sent','accepted','expired') NOT NULL DEFAULT 'draft',
  sent_at DATETIME NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NULL,
  channel ENUM('email','whatsapp') NOT NULL,
  recipient VARCHAR(190) NOT NULL,
  audience ENUM('customer','admin') NOT NULL,
  event VARCHAR(60) NOT NULL,
  payload JSON NULL,
  status ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending',
  error VARCHAR(500) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
