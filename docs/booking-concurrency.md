# Healthcare Appointment & Follow-Up Manager: Double-Booking Prevention & Concurrency Control

## 1. The Race Condition Problem

In a naive booking implementation:
```
Patient A: SELECT slot (Status: Available) ---> Wait / Fill Form ---> INSERT Appointment
Patient B: SELECT slot (Status: Available) ---> Wait / Fill Form ---> INSERT Appointment
```
If two requests execute concurrently, both see the slot as available and both insert appointments, creating an invalid double-booking state.

---

## 2. Multi-Layered Concurrency Strategy

Our platform implements a multi-layered defense to guarantee consistency:

```
                                  INCOMING BOOKING REQUESTS
                                              |
                                              v
+-------------------------------------------------------------------------------------------+
| LAYER 1: SLOT HOLD MECHANISM (TTL: 10 minutes)                                            |
| - Patient reserves slot temporarily while entering symptoms.                              |
| - If another user attempts to hold the same slot while active, rejected with HTTP 409.    |
| - If hold expires, slot is automatically freed for subsequent requests.                   |
+---------------------------------------------+---------------------------------------------+
                                              |
                                              v
+-------------------------------------------------------------------------------------------+
| LAYER 2: TRANSACTIONAL ISOLATION & PESSIMISTIC LOCKING                                    |
| - Execution occurs inside an atomic Prisma/PostgreSQL interactive transaction.            |
| - Acquires row-level exclusive lock:                                                      |
|   SELECT * FROM "Appointment" WHERE doctorId = ... AND appointmentDate = ...              |
|   AND startTime = ... AND status IN ('HELD', 'BOOKED') FOR UPDATE;                        |
+---------------------------------------------+---------------------------------------------+
                                              |
                                              v
+-------------------------------------------------------------------------------------------+
| LAYER 3: DATABASE PARTIAL UNIQUE INDEX (HARD GUARANTEE)                                   |
| CREATE UNIQUE INDEX unique_active_doctor_slot                                             |
| ON "Appointment" ("doctorId", "appointmentDate", "startTime")                             |
| WHERE status IN ('HELD', 'BOOKED');                                                       |
|                                                                                           |
| Under any race condition, only 1 transaction commits; all competing concurrent            |
| transactions are aborted by PostgreSQL with code 23505 / Prisma P2002.                     |
+---------------------------------------------+---------------------------------------------+
                                              |
                                              v
+-------------------------------------------------------------------------------------------+
| LAYER 4: CLEAN ERROR TRANSLATION                                                          |
| Prisma P2002 or explicit conflict -> Transformed into HTTP 409 Conflict:                  |
| { "success": false, "error": { "code": "DOUBLE_BOOKING_CONFLICT", "message": "..." } }   |
+-------------------------------------------------------------------------------------------+
```

---

## 3. Transaction Logic Detail

```typescript
export async function bookAppointmentTransaction(params: BookingParams) {
  return await prisma.$transaction(async (tx) => {
    // 1. Check if doctor is on leave on the requested date
    const onLeave = await tx.doctorLeave.findFirst({
      where: { doctorId: params.doctorId, leaveDate: params.appointmentDate }
    });
    if (onLeave) {
      throw new ConflictError("DOCTOR_ON_LEAVE", "Doctor is on leave on this date.");
    }

    // 2. Query existing active appointments/holds with row lock
    const existing = await tx.$queryRaw<Appointment[]>`
      SELECT * FROM "Appointment"
      WHERE "doctorId" = ${params.doctorId}
        AND "appointmentDate" = ${params.appointmentDate}::date
        AND "startTime" = ${params.startTime}
        AND "status" IN ('HELD', 'BOOKED')
      FOR UPDATE
    `;

    if (existing.length > 0) {
      const active = existing[0];
      if (active.status === 'BOOKED') {
        throw new ConflictError("SLOT_UNAVAILABLE", "This slot has already been booked.");
      }
      
      const isExpired = active.holdExpiresAt && new Date(active.holdExpiresAt) <= new Date();
      const isSamePatient = active.heldByPatientId === params.patientId;

      if (!isExpired && !isSamePatient) {
        throw new ConflictError("SLOT_HELD", "This slot is temporarily held by another patient.");
      }

      if (isExpired) {
        // Mark old hold as expired
        await tx.appointment.update({
          where: { id: active.id },
          data: { status: 'EXPIRED' }
        });
      } else if (isSamePatient) {
        // Promote held appointment to BOOKED
        const updated = await tx.appointment.update({
          where: { id: active.id },
          data: {
            status: 'BOOKED',
            holdExpiresAt: null,
            heldByPatientId: null,
          }
        });
        return updated;
      }
    }

    // 3. Create fresh BOOKED appointment
    return await tx.appointment.create({
      data: {
        patientId: params.patientId,
        doctorId: params.doctorId,
        appointmentDate: params.appointmentDate,
        startTime: params.startTime,
        endTime: params.endTime,
        status: 'BOOKED',
      }
    });
  });
}
```

---

## 4. Concurrency Verification
Automated test in `tests/concurrency/double-booking.test.ts` executes `Promise.all([bookRequest(A), bookRequest(B)])` for the exact same slot and asserts:
- Exactly 1 request receives HTTP 201 Created.
- Exactly 1 request receives HTTP 409 Conflict.
- Database contains exactly 1 active appointment record for that slot.
