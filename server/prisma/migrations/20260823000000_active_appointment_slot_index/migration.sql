-- PostgreSQL partial uniqueness protects active holds and bookings.
-- Cancelled, completed, and expired records remain available for audit history.
CREATE UNIQUE INDEX IF NOT EXISTS "unique_active_doctor_slot"
ON "Appointment" ("doctorId", "appointmentDate", "startTime")
WHERE "status" IN ('HELD', 'BOOKED');
