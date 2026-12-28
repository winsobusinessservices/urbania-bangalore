-- Return time for round trips, so a same-day return and midnight crossings are priced by real duration.
ALTER TABLE bookings ADD COLUMN return_time TIME NULL AFTER return_date;
