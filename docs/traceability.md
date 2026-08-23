# Requirement Traceability

Status values mean `PASS` is implemented and tested, `PARTIAL` is implemented only in part, and `PENDING` still requires provider or workflow work.

| Requirement | Implementation | API/model | Test/UI evidence | Status |
|---|---|---|---|---|
| Authentication and RBAC | `server/src/services/auth`, `middleware/authMiddleware.ts` | `/api/auth`, `User`, `Role` | `tests/integration/auth.test.ts`, login pages | PASS |
| Doctor search and schedules | `DoctorService`, `SlotEngine` | `/api/doctors`, `DoctorWorkingHour` | slots and doctor integration tests, patient search | PASS |
| Slot holds | `AppointmentService.holdSlot` | `/api/appointments/hold`, `Appointment.HELD` | appointment integration test, booking modal | PASS |
| Double-booking prevention | PostgreSQL partial unique index plus transaction locking | Appointment migration | concurrency test | PASS |
| Booking with symptoms | `AppointmentService.bookAppointment` | `/api/appointments`, `SymptomSubmission` | appointment integration test, booking modal | PASS |
| Cancellation and rescheduling | `AppointmentService` | appointment endpoints | appointment integration test, patient page | PASS |
| Doctor leave conflicts | transactional `DoctorService.addDoctorLeave` | admin leave API, `DoctorLeave`, `Appointment.CANCELLED` | duplicate leave test; affected-appointment scenario should be expanded | PARTIAL |
| Pre-visit AI | `AIService`, `VisitService` | `PreVisitSummary` | doctor consultation UI | PARTIAL: failure/retry tests pending |
| Post-visit AI | asynchronous `VisitService` workflow | `PostVisitSummary` | consultation and patient views | PARTIAL: failure/retry tests pending |
| Email notifications | Nodemailer adapter and notification worker | `Notification`, notification queue | provider adapter exists; transport tests pending | PARTIAL |
| Medication reminders | frequency parser and BullMQ scheduling | `Notification.MEDICATION_REMINDER` | parser tests pending | PARTIAL |
| Google Calendar | OAuth, encrypted tokens, calendar worker | `CalendarConnection`, `CalendarEvent` | mocked provider tests pending | PARTIAL |
| Role portals | patient, doctor, and basic admin pages | role-protected routes | client build and manual browser checks | PARTIAL |
| Security hardening | cookie auth, validation, rate limiting, health dependencies | auth middleware/config | auth tests | PARTIAL |
| Documentation/deployment | README, env example, architecture documents | setup scripts | build/test commands | PARTIAL: hosting deployment pending |
