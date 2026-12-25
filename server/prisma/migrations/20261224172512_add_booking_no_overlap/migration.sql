CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "bookings"
ADD CONSTRAINT "no_overlapping_active_room_bookings"
EXCLUDE USING gist (
  "room_id" WITH =,
  daterange("check_in", "check_out", '[)') WITH &&
)
WHERE ("status" IN ('HELD', 'CONFIRMED', 'CHECKED_IN'));

ALTER TABLE "bookings"
ADD CONSTRAINT "chk_booking_dates"
CHECK ("check_out" > "check_in");
