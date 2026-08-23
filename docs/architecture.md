# Healthcare Appointment & Follow-Up Manager: Architecture Document

## 1. System Overview
The **Healthcare Appointment & Follow-Up Manager** is a full-stack, modular monolith platform designed for healthcare appointment scheduling, patient symptom intake, AI-assisted clinical consultation summaries, automated medication reminders, and third-party calendar synchronizations.

## 2. Architecture Diagram

```
+-----------------------------------------------------------------------------------+
|                                  CLIENT LAYER                                     |
|                       React 18 + Vite + TypeScript + Tailwind                     |
|                                                                                   |
|    +-------------------+    +--------------------+    +----------------------+    |
|    |  Patient Portal   |    |   Doctor Portal    |    |     Admin Portal     |    |
|    | - Search & Slots  |    | - Schedule & Queue |    | - Doctor Management  |    |
|    | - Symptom Intake  |    | - Pre-visit AI     |    | - Working Hours      |    |
|    | - Appointments    |    | - Rx & Post-visit  |    | - Leave Management   |    |
|    | - Post-visit View |    | - Clinical Notes   |    | - Conflict Audit     |    |
|    +---------+---------+    +---------+----------+    +----------+-----------+    |
+--------------|------------------------|--------------------------|----------------+
               |                        |                          |
               +------------------------+--------------------------+
                                        | HTTPS / REST JSON
                                        v
+-----------------------------------------------------------------------------------+
|                                  SERVER LAYER                                     |
|                        Node.js + Express + TypeScript                             |
|                                                                                   |
|  +--------------------+  +---------------------+  +----------------------------+  |
|  | Authentication &   |  | Request Validation  |  | Centralized Error Handling |  |
|  | RBAC Middleware    |  | (Zod Schemas)       |  | & Structured Logging       |  |
|  +--------------------+  +---------------------+  +----------------------------+  |
|                                                                                   |
|  +--------------------+  +---------------------+  +----------------------------+  |
|  | Slot Generation &  |  | Concurrency-Safe    |  | Leave Management &         |  |
|  | Hold Engine        |  | Booking Engine      |  | Conflict Resolver          |  |
|  +--------------------+  +---------------------+  +----------------------------+  |
+-------------------+-------------------+--------------------+----------------------+
                    |                   |                    |
                    v                   v                    v
+------------------------+  +--------------------+  +-------------------------------+
|    DATABASE LAYER      |  |     AI LAYER       |  |       BACKGROUND LAYER        |
|  PostgreSQL 15+        |  |  OpenAI API Client |  |        Redis + BullMQ         |
|  Prisma ORM            |  |  - Pre-visit Urg.  |  |                               |
|  - Source of Truth     |  |  - 3 Questions     |  |  +-------------------------+  |
|  - Row-Level Locking   |  |  - Post-visit Sum. |  |  | Email Queue (Nodemailer)|  |
|  - Partial Unique Idx  |  |  - Strict Zod Valid|  |  +-------------------------+  |
|  - Atomic Transactions |  |  - Graceful Status |  |  | Reminder Queue (24h/Rx) |  |
+------------------------+  +--------------------+  |  +-------------------------+  |
                                                    |  | Calendar Queue (OAuth2) |  |
                                                    |  +-------------------------+  |
                                                    +-------------------------------+
```

## 3. Core Architectural Decisions

### 3.1 PostgreSQL as the Single Source of Truth
No external service (such as OpenAI, Nodemailer, or Google Calendar) is allowed to participate in or block the database transaction for booking or updating appointments. The database transaction is atomic and authoritative.

### 3.2 Concurrency Control & Double-Booking Prevention
The platform enforces a multi-layered concurrency prevention model:
1. **Application Layer**: Slot hold mechanism (`holdExpiresAt`) reserving slots for 10 minutes during patient symptom intake.
2. **Transaction Layer**: Explicit pessimistic locking (`SELECT ... FOR UPDATE`) inside Prisma/PostgreSQL transactions.
3. **Database Layer**: Partial unique index on active appointment slots:
   ```sql
   CREATE UNIQUE INDEX unique_active_doctor_slot 
   ON "Appointment" ("doctorId", "appointmentDate", "startTime") 
   WHERE status IN ('HELD', 'BOOKED');
   ```

### 3.3 Asynchronous Non-Blocking Side Effects
All email deliveries, appointment reminders, medication schedule notifications, and Google Calendar event sync operations are dispatched to BullMQ job queues backed by Redis with exponential backoff retry policies.

### 3.4 Defensive AI Pipeline
OpenAI LLM responses are treated as untrusted external data. Every LLM response is parsed and validated against rigid Zod schemas. If the LLM call times out, fails, or produces invalid output:
- The appointment booking or doctor note submission remains completely intact.
- The summary record status is set to `FAILED` with an error reason.
- The UI gracefully falls back to displaying raw patient symptoms or raw doctor notes.
