-- A deleted booking disappears from the lists, but a short record is kept: who deleted it, when and why.
CREATE TABLE IF NOT EXISTS booking_deletions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  reference VARCHAR(40) NOT NULL,
  customer_name VARCHAR(120) NULL,
  customer_mobile VARCHAR(30) NULL,
  service_code VARCHAR(40) NULL,
  status VARCHAR(40) NULL,
  total DECIMAL(12,2) NULL,
  reason VARCHAR(255) NOT NULL,
  deleted_by INT NULL,
  deleted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (reference)
);
