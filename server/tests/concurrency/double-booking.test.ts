import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

describe('CRITICAL CONCURRENCY: Double-Booking Prevention', () => {
  let patientACookie: string[];
  let patientBCookie: string[];
  let doctorId: string;
  const testDate = '2026-11-02'; // A Monday
  const testSlot = { startTime: '09:00', endTime: '09:30' };

  beforeAll(async () => {
    // Fetch doctor from seed
    const doctor = await prisma.doctorProfile.findFirst({
      where: { name: 'Dr. Sarah Jenkins' },
    });
    doctorId = doctor!.id;

    // 3. Login Patient A
    const loginA = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient.john@example.com',
        password: 'Patient@123',
      });
    patientACookie = loginA.headers['set-cookie'];

    // 4. Login Patient B
    const loginB = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient.alice@example.com',
        password: 'Patient@123',
      });
    patientBCookie = loginB.headers['set-cookie'];

    // 5. Clean any existing appointments on test date
    await prisma.appointment.deleteMany({
      where: {
        doctorId,
        appointmentDate: new Date(`${testDate}T00:00:00.000Z`),
      },
    });
  });

  afterAll(async () => {
    await prisma.appointment.deleteMany({
      where: {
        doctorId,
        appointmentDate: new Date(`${testDate}T00:00:00.000Z`),
      },
    });
    await prisma.$disconnect();
  });

  it('SIMULTANEOUS RACE CONDITION: Exactly one booking succeeds and one receives HTTP 409 Conflict', async () => {
    const payloadA = {
      doctorId,
      appointmentDate: testDate,
      startTime: testSlot.startTime,
      endTime: testSlot.endTime,
      symptoms: 'Patient A severe chest tightness and fatigue for 3 days.',
    };

    const payloadB = {
      doctorId,
      appointmentDate: testDate,
      startTime: testSlot.startTime,
      endTime: testSlot.endTime,
      symptoms: 'Patient B elevated heart palpitations during exercise.',
    };

    // Fire both requests simultaneously via Promise.all
    const [responseA, responseB] = await Promise.all([
      request(app).post('/api/appointments').set('Cookie', patientACookie).send(payloadA),
      request(app).post('/api/appointments').set('Cookie', patientBCookie).send(payloadB),
    ]);

    const statuses = [responseA.status, responseB.status].sort();

    // Invariant: Exactly one 201 Created and exactly one 409 Conflict
    expect(statuses).toEqual([201, 409]);

    const successResponse = responseA.status === 201 ? responseA : responseB;
    const conflictResponse = responseA.status === 409 ? responseA : responseB;

    expect(successResponse.body.success).toBe(true);
    expect(successResponse.body.data.appointment.status).toBe('BOOKED');

    expect(conflictResponse.body.success).toBe(false);
    expect(conflictResponse.body.error.code).toMatch(/DOUBLE_BOOKING_CONFLICT|SLOT_UNAVAILABLE|SLOT_HELD/);

    // Database state assertion: Exactly 1 active appointment exists for that slot
    const dbAppointments = await prisma.appointment.findMany({
      where: {
        doctorId,
        appointmentDate: new Date(`${testDate}T00:00:00.000Z`),
        startTime: testSlot.startTime,
        status: { in: ['BOOKED', 'HELD'] },
      },
    });

    expect(dbAppointments).toHaveLength(1);
    expect(dbAppointments[0].status).toBe('BOOKED');
  });
});
