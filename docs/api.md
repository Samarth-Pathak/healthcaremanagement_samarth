# Healthcare Appointment & Follow-Up Manager: API Specification

## 1. Global Standards

### 1.1 Base URL
All endpoints are prefixed with `/api`.

### 1.2 Authentication
Protected routes require an HTTP-Only cookie `jwt` containing a signed JWT token.

### 1.3 Standard Response Format
**Success Response:**
```json
{
  "success": true,
  "data": { ... }
}
```

**Error Response:**
```json
{
  "success": false,
  "error": {
    "code": "SLOT_UNAVAILABLE",
    "message": "The selected appointment slot is no longer available."
  }
}
```

---

## 2. API Endpoints

### 2.1 Authentication & Profile (`/api/auth`)
- `POST /api/auth/register`: Register new user (Patient, Doctor, Admin).
  - Body: `{ email, password, role, name, phone, specialization, slotDurationMinutes }`
- `POST /api/auth/login`: Authenticate and receive HTTP-Only cookie.
  - Body: `{ email, password }`
- `POST /api/auth/logout`: Clear authentication cookie.
- `GET /api/auth/me`: Retrieve currently authenticated user context and profile.

### 2.2 Doctor Directory & Availability (`/api/doctors`, `/api/slots`)
- `GET /api/doctors`: Search/filter doctors by specialization or name.
  - Query: `?specialization=Cardiology&search=John`
- `GET /api/doctors/:id`: Retrieve doctor details, specialization, and working hours.
- `GET /api/doctors/:id/availability`: Retrieve calculated discrete slots for a given date.
  - Query: `?date=2026-09-01`
  - Response: `{ isDoctorOnLeave: boolean, slots: [{ startTime: "09:00", endTime: "09:30", available: true }] }`

### 2.3 Appointments (`/api/appointments`)
- `POST /api/appointments/hold`: Temporarily hold a slot (TTL = 10 mins).
  - Auth: `PATIENT`
  - Body: `{ doctorId, appointmentDate, startTime, endTime }`
  - Response: `{ holdId: string, holdExpiresAt: string }`
- `POST /api/appointments`: Confirm booking with symptoms.
  - Auth: `PATIENT`
  - Body: `{ doctorId, appointmentDate, startTime, endTime, symptoms, holdId? }`
  - Response: `{ appointment: { id, status: "BOOKED", ... } }`
- `GET /api/appointments`: List appointments for current patient, doctor, or all (admin).
  - Query: `?status=BOOKED&startDate=2026-09-01`
- `GET /api/appointments/:id`: Retrieve full details of an appointment including symptoms, pre-visit AI summary, clinical notes, and prescription.
- `POST /api/appointments/:id/cancel`: Cancel an appointment.
  - Body: `{ reason: string }`
- `POST /api/appointments/:id/reschedule`: Reschedule an existing appointment to a new date/slot.
  - Body: `{ newDate, newStartTime, newEndTime }`

### 2.4 Clinical Consultation & AI Summaries (`/api/visits`)
- `POST /api/appointments/:id/symptoms`: Submit or update symptoms for an appointment.
  - Body: `{ symptoms: string }`
- `GET /api/appointments/:id/previsit-summary`: Retrieve pre-visit AI urgency, chief complaint, and suggested questions.
- `POST /api/appointments/:id/visit-notes`: Doctor submits clinical consultation notes.
  - Auth: `DOCTOR`
  - Body: `{ clinicalNotes: string }`
- `POST /api/appointments/:id/prescription`: Doctor records prescription and medications.
  - Auth: `DOCTOR`
  - Body: `{ notes: string, medications: [{ name, dosage, frequency, durationDays, instructions }] }`
- `POST /api/appointments/:id/generate-summary`: Trigger AI generation of patient-friendly post-visit summary.
- `GET /api/appointments/:id/postvisit-summary`: Retrieve patient-friendly summary, medication schedule, and follow-up guidance.

### 2.5 Admin Operations (`/api/admin`)
- `POST /api/admin/doctors`: Admin creates a doctor profile and schedule.
- `PATCH /api/admin/doctors/:id`: Admin updates doctor settings, working hours, or slot duration.
- `POST /api/admin/doctors/:id/leave`: Admin marks doctor on leave for a specific date (triggers conflict cancellation).
  - Body: `{ leaveDate: "2026-09-05", reason: "Annual Conference" }`
  - Response: `{ leave: { ... }, affectedAppointmentsCancelled: number }`
- `DELETE /api/admin/doctors/:id/leave/:leaveId`: Remove a scheduled leave day.
- `GET /api/admin/conflicts`: View conflict logs and cancelled appointments.

### 2.6 Google Calendar Sync (`/api/calendar`)
- `GET /api/calendar/connect`: Initiate Google OAuth 2.0 authorization for the authenticated patient or doctor.
- `GET /api/calendar/callback`: Google OAuth 2.0 callback handler.
- `DELETE /api/calendar/disconnect`: Revoke and remove stored Google Calendar connection.

### 2.7 System Health (`/api/health`)
- `GET /api/health`: Check API status, PostgreSQL connection, and Redis status.
