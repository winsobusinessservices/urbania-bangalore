-- Payments recorded against a booking's invoice, plus invoice status / sent / finalised markers.
ALTER TABLE invoices
  ADD COLUMN status ENUM('issued','final','cancelled') NOT NULL DEFAULT 'issued' AFTER total,
  ADD COLUMN sent_at TIMESTAMP NULL,
  ADD COLUMN finalized_at TIMESTAMP NULL,
  ADD COLUMN updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP;
UPDATE invoices i JOIN bookings b ON b.id=i.booking_id SET i.status='final', i.finalized_at=NOW() WHERE b.status='completed';

CREATE TABLE payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  invoice_id INT NOT NULL,
  kind ENUM('advance','payment','refund') NOT NULL DEFAULT 'payment',
  amount DECIMAL(12,2) NOT NULL,
  method ENUM('cash','upi','bank_transfer','card','cheque','other') NOT NULL DEFAULT 'upi',
  paid_on DATE NOT NULL,
  reference VARCHAR(100) NULL,
  note VARCHAR(255) NULL,
  recorded_by INT NULL,
  voided_at TIMESTAMP NULL,
  void_reason VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (booking_id), INDEX (invoice_id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);
