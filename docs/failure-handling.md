# Healthcare Appointment & Follow-Up Manager: Failure Handling & Resilience

## 1. Failure Modes & Recovery Strategies

The platform is designed around the core principle that external service disruptions must **never** corrupt database state, crash the server, or prevent patients and doctors from completing core clinical workflows.

```
+-------------------+--------------------------------+----------------------------------------------------+
| External Service  | Failure Scenario               | Resilience & Recovery Behavior                     |
+-------------------+--------------------------------+----------------------------------------------------+
| OpenAI API        | - Out of quota / Rate limit    | - Booking / consultation completes normally.       |
|                   | - Network timeout              | - Summary status recorded as `FAILED`.             |
|                   | - Invalid JSON format          | - Doctor views raw patient symptoms in UI.         |
|                   |                                | - Retry endpoint available.                        |
+-------------------+--------------------------------+----------------------------------------------------+
| Email (SMTP)      | - SMTP down / Bad credentials  | - Email task queued in BullMQ.                     |
|                   | - Recipient mail server reject | - BullMQ retries 3x with exponential backoff.      |
|                   |                                | - Notification audit log marked `FAILED` with err. |
|                   |                                | - Booking remains 100% confirmed in DB.            |
+-------------------+--------------------------------+----------------------------------------------------+
| Google Calendar   | - OAuth token expired/revoked  | - Handled asynchronously in `calendar-queue`.      |
|                   | - Google API 500 error         | - Auto-token refresh attempted using refresh_token.|
|                   | - Network unreachable          | - Failure logged in `CalendarEvent.lastError`.     |
|                   |                                | - Core appointment is unaffected.                  |
+-------------------+--------------------------------+----------------------------------------------------+
| Redis / BullMQ    | - Redis temporarily offline    | - Server falls back to synchronous in-memory queue |
|                   |                                |   or direct async dispatch without throwing.       |
+-------------------+--------------------------------+----------------------------------------------------+
```

---

## 2. LLM Graceful Degradation Details

### Pre-Visit Flow Under Failure
1. Patient submits symptoms and confirms appointment.
2. System attempts OpenAI pre-visit generation.
3. If OpenAI throws or times out:
   - `PreVisitSummary` is created with `status = 'FAILED'`, `errorMessage = error.message`.
   - `SymptomSubmission` preserves original unaltered symptoms text.
4. When Doctor opens consultation dashboard:
   - UI detects `status === 'FAILED'`.
   - UI renders a clear informational alert: *"AI pre-visit summary unavailable. Original patient symptoms are displayed below."*
   - Consultation workflow proceeds without impediment.

### Post-Visit Flow Under Failure
1. Doctor submits authoritative clinical notes and medication prescriptions.
2. System attempts OpenAI patient-friendly transformation.
3. If OpenAI fails:
   - `VisitNote` and `Prescription` tables retain 100% of the physician's authoritative entries.
   - `PostVisitSummary` records `status = 'FAILED'`.
   - Patient portal renders the exact physician clinical notes and structured medication schedule table directly from the database records.

---

## 3. Notification Reliability & Dead-Letter Auditing

Every email notification or reminder creates a record in the `Notification` table:
```
+-------------------------------------------------------------------------+
|                              NOTIFICATION                               |
| - id: "notif-uuid"                                                      |
| - type: "BOOKING_CONFIRMATION"                                          |
| - recipient: "patient@example.com"                                      |
| - status: "PENDING" -> "SENT" (on success) or "FAILED" (after 3 retries)|
| - attempts: 3                                                           |
| - lastError: "ETIMEDOUT: Connection refused to smtp.provider.com:587"  |
| - scheduledAt: 2026-09-01T10:00:00Z                                     |
| - sentAt: null                                                          |
+-------------------------------------------------------------------------+
```
Admins can inspect failed notifications via `/api/admin/notifications/failed` and trigger bulk re-dispatch once SMTP connectivity is restored.
