# System Design Document: Healthcare Appointment & Follow-Up Manager

## 1. Architectural Foundation & Invariants
The Healthcare Appointment & Follow-Up Manager is architected as a modular monolith in TypeScript using Express, PostgreSQL (Prisma ORM), React, and Redis/BullMQ. The foundational invariant of the system is that the **PostgreSQL relational database is the sole source of truth**. External services—including the OpenAI API, Nodemailer SMTP servers, and Google Calendar—operate purely as downstream side effects decoupled from core database transactions.

---

## 2. Double-Booking Prevention
The platform guarantees slot exclusivity under high-concurrency race conditions through a defense-in-depth model across the transaction and database layers:

1. **Database Constraint**: A PostgreSQL partial unique index is enforced on active appointments:
   ```sql
   CREATE UNIQUE INDEX unique_active_doctor_slot 
   ON "Appointment" ("doctorId", "appointmentDate", "startTime") 
   WHERE status IN ('HELD', 'BOOKED');
   ```
2. **Pessimistic Row-Level Locking**: When a patient attempts to book or hold a slot, the operation runs inside an interactive database transaction that executes:
   ```sql
   SELECT * FROM "Appointment"
   WHERE "doctorId" = $1 AND "appointmentDate" = $2 AND "startTime" = $3
     AND "status" IN ('HELD', 'BOOKED')
   FOR UPDATE;
   ```
3. **Conflict Resolution**: If a competing transaction has already secured a lock or committed a booking, the current transaction is aborted. Any database uniqueness violation (Postgres error `23505` / Prisma `P2002`) is caught and cleanly translated into an `HTTP 409 Conflict` response with error code `DOUBLE_BOOKING_CONFLICT`. Under simulated concurrent requests, exactly one succeeds and all other requests receive a deterministic 409 error.

---

## 3. Slot Hold Mechanism
To provide a smooth patient experience during symptom entry without inducing long transaction hold-ups:
- When a patient selects an available slot, the system creates a temporary `HELD` record with a 10-minute time-to-live (`holdExpiresAt = NOW() + 10m`) attributed to the patient's ID.
- During this window, other patients cannot hold or book the slot.
- If the hold expires before symptom submission is completed, the slot engine treats the hold as inactive, and subsequent booking transactions mark the expired record as `EXPIRED` while issuing the new booking.
- Crucially, no database connection or transaction remains open while the user fills out the frontend symptom form.

---

## 4. Doctor Leave Conflict Handling
When an administrator designates a physician as on leave for a specific date:
- An atomic database transaction records the `DoctorLeave` entry and queries all existing active (`BOOKED`, `HELD`) appointments for that physician on that date.
- The transaction transitions all affected appointments to `status = CANCELLED` with `cancellationReason = 'Doctor on scheduled leave'` and `cancelledByRole = 'ADMIN'`.
- Immediately following transaction commit, asynchronous BullMQ jobs are dispatched to:
  1. Queue polite cancellation emails to affected patients containing a direct one-click reschedule link.
  2. Queue `CALENDAR_DELETE` jobs to remove the event from both patient and doctor Google Calendars.
  3. Cancel any pending reminder timers scheduled in Redis.

---

## 5. Notification Failure Handling & Resilience
Email delivery and scheduled reminders are decoupled from HTTP request cycles via BullMQ workers:
- Every notification request writes an initial `Notification` record in PostgreSQL with status `PENDING`.
- BullMQ workers process the queue with an exponential backoff retry strategy (3 attempts with intervals of 10s, 30s, 90s).
- On fatal failure (e.g., SMTP server unreachable or invalid recipient address), the notification status is set to `FAILED` with the full error trace logged in `Notification.lastError`.
- Critical appointments remain 100% valid in the database regardless of notification status. Administrators can view and re-dispatch failed notifications from the administration dashboard.

---

## 6. AI Resilience & External Integrations
- **AI Pre/Post-Visit Summaries**: OpenAI API requests are strictly typed and validated via Zod schemas. If the AI service times out, experiences rate limiting, or produces invalid output, `PreVisitSummary.status` is set to `FAILED`. Doctor and patient views gracefully fall back to displaying the raw, unedited patient symptoms or physician clinical notes. The consultation workflow is never blocked.
- **Google Calendar Sync**: User OAuth tokens are encrypted at rest with AES-256-GCM. Calendar sync failures are logged to `CalendarEvent.lastError` and retried asynchronously without affecting appointment validity.
