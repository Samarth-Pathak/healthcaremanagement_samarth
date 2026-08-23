# Healthcare Appointment & Follow-Up Manager: Database Schema Documentation

## 1. Entity-Relationship Model Overview

```
+-------------------+        1:1       +----------------------+
|       User        |----------------->|    PatientProfile    |
| - id (UUID PK)    |                  +----------------------+
| - email (Unique)  |                  
| - passwordHash    |        1:1       +----------------------+
| - role (Enum)     |----------------->|    DoctorProfile     |
+-------------------+                  +----------+-----------+
         | 1:N                                    | 1:N
         +--------------------------+             +--------------------> DoctorWorkingHour
         |                          |             +--------------------> DoctorLeave
         v                          v             | 1:N
+--------------------+   +--------------------+   v
|    Notification    |   | CalendarConnection |  +----------------------------------------+
+--------------------+   +--------------------+  |              Appointment               |
                                                 | - id (UUID PK)                         |
                                                 | - patientId, doctorId (FKs)            |
                                                 | - appointmentDate, startTime, endTime  |
                                                 | - status (HELD, BOOKED, CANCELLED, ...) |
                                                 | - holdExpiresAt, heldByPatientId       |
                                                 +---+----+----+---------------------+----+
                                                     |    |    |                     |
                                 +-------------------+    |    |                     |
                                 | 1:1                    | 1:1| 1:1                 | 1:1
                                 v                        v    v                     v
                       +--------------------+   +---------+ +---------------+ +------------------+
                       |  SymptomSubmission |   | PreVisit| |   VisitNote   | |  CalendarEvent   |
                       |  (Patient Input)   |   | Summary | | (Doctor Notes)| |  (Google API)    |
                       +--------------------+   +---------+ +-------+-------+ +------------------+
                                                                    | 1:1
                                                                    v
                                                            +---------------+
                                                            | Prescription  |
                                                            +-------+-------+
                                                                    | 1:N
                                                                    v
                                                            +---------------+
                                                            |  Medication   |
                                                            +---------------+
                                                                    | 1:1
                                                                    v
                                                            +-------------------+
                                                            | PostVisitSummary  |
                                                            +-------------------+
```

## 2. Table Specifications

### 2.1 User
Stores credentials and role identifiers.
- `id` (UUID, Primary Key)
- `email` (VarChar, Unique, Indexed)
- `passwordHash` (VarChar, bcrypt hashed)
- `role` (Enum: `PATIENT`, `DOCTOR`, `ADMIN`)
- `createdAt` (Timestamp)
- `updatedAt` (Timestamp)

### 2.2 PatientProfile
Patient demographic and contact information.
- `id` (UUID, Primary Key)
- `userId` (UUID, Foreign Key -> `User.id`, Unique)
- `name` (VarChar)
- `phone` (VarChar, Optional)
- `dateOfBirth` (Date, Optional)
- `gender` (VarChar, Optional)
- `createdAt`, `updatedAt`

### 2.3 DoctorProfile
Physician details, specialization, and default consultation duration.
- `id` (UUID, Primary Key)
- `userId` (UUID, Foreign Key -> `User.id`, Unique)
- `name` (VarChar)
- `specialization` (VarChar, Indexed)
- `bio` (Text, Optional)
- `slotDurationMinutes` (Integer, Default: 30)
- `createdAt`, `updatedAt`

### 2.4 DoctorWorkingHour
Regular weekly working schedules for a physician.
- `id` (UUID, Primary Key)
- `doctorId` (UUID, Foreign Key -> `DoctorProfile.id`)
- `dayOfWeek` (Integer: 0=Sun, 1=Mon, ..., 6=Sat)
- `startTime` (VarChar: "09:00")
- `endTime` (VarChar: "17:00")
- Unique Constraint: `[doctorId, dayOfWeek, startTime, endTime]`

### 2.5 DoctorLeave
Recorded physician leave dates.
- `id` (UUID, Primary Key)
- `doctorId` (UUID, Foreign Key -> `DoctorProfile.id`)
- `leaveDate` (Date)
- `reason` (Text, Optional)
- `createdAt` (Timestamp)
- Unique Constraint: `[doctorId, leaveDate]`

### 2.6 Appointment
Core scheduling record.
- `id` (UUID, Primary Key)
- `patientId` (UUID, Foreign Key -> `PatientProfile.id`)
- `doctorId` (UUID, Foreign Key -> `DoctorProfile.id`)
- `appointmentDate` (Date)
- `startTime` (VarChar: "09:00")
- `endTime` (VarChar: "09:30")
- `status` (Enum: `AVAILABLE`, `HELD`, `BOOKED`, `COMPLETED`, `CANCELLED`, `EXPIRED`)
- `holdExpiresAt` (Timestamp, Nullable)
- `heldByPatientId` (UUID, Nullable)
- `cancellationReason` (Text, Nullable)
- `cancelledByRole` (Enum: `PATIENT`, `DOCTOR`, `ADMIN`, Nullable)
- `rescheduledFromId` (UUID, Nullable)
- Indexes: `[doctorId, appointmentDate, status]`, `[patientId, appointmentDate]`

### 2.7 Partial Unique Index for Active Slot Invariant
```sql
CREATE UNIQUE INDEX unique_active_doctor_slot 
ON "Appointment" ("doctorId", "appointmentDate", "startTime") 
WHERE status IN ('HELD', 'BOOKED');
```

### 2.8 Clinical & AI Records
- **`SymptomSubmission`**: Raw input submitted by patient (`symptoms`, `submittedAt`).
- **`PreVisitSummary`**: LLM pre-visit analysis (`urgency`: LOW/MED/HIGH, `chiefComplaint`, `suggestedQuestions`: JSON array, `status`: PENDING/COMPLETED/FAILED, `errorMessage`).
- **`VisitNote`**: Authoritative clinical notes entered by the physician.
- **`Prescription`**: Authoritative medication order linked to appointment and patient.
- **`Medication`**: Individual drug entity (`name`, `dosage`, `frequency`: ONCE_DAILY, TWICE_DAILY, etc., `durationDays`, `instructions`).
- **`PostVisitSummary`**: AI-generated patient-friendly transformation of clinical notes (`summary`, `medicationSchedule`, `followUpSteps`, `status`).

### 2.9 Notification & Integration Records
- **`Notification`**: Audit log of queued and dispatched emails/reminders (`userId`, `type`, `channel`, `recipient`, `subject`, `body`, `status`, `attempts`, `lastError`, `scheduledAt`, `sentAt`).
- **`CalendarConnection`**: Encrypted OAuth 2.0 credentials (`userId`, `provider`, `accessToken`, `refreshToken`, `tokenExpiry`, `scope`).
- **`CalendarEvent`**: Sync mapping table (`appointmentId`, `userId`, `provider`, `externalEventId`, `status`, `lastError`).
