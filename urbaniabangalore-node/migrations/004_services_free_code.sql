-- Services were limited to 4 fixed codes. Admin can now add their own website services
-- (booking forms still use the 4 core codes in bookings.service_code).
ALTER TABLE services MODIFY code VARCHAR(60) NOT NULL;
