import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

describe('Appointment Booking & Lifecycle Integration Tests', () => {
  let patientCookie: string[];
  let doctorId: string;
  const testDate = '2026-11-09'; // A Monday
  let testAppointmentId: string;

  beforeAll(async () => {
    const doctor = await prisma.doctorProfile.findFirst({
      where: { name: 'Dr. Sarah Jenkins' },
    });
    doctorId = doctor!.id;

    const login = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient.john@example.com',
        password: 'Patient@123',
      });
    patientCookie = login.headers['set-cookie'];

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

  it('should allow patient to temporarily hold an available slot', async () => {
    const res = await request(app)
      .post('/api/appointments/hold')
      .set('Cookie', patientCookie)
      .send({
        doctorId,
        appointmentDate: testDate,
        startTime: '10:00',
        endTime: '10:30',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.holdId).toBeDefined();
    expect(res.body.data.holdExpiresAt).toBeDefined();
  });

  it('should confirm booking from hold and attach symptoms', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Cookie', patientCookie)
      .send({
        doctorId,
        appointmentDate: testDate,
        startTime: '10:00',
        endTime: '10:30',
        symptoms: 'Experiencing recurrent headaches and dizziness when standing up.',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.appointment.status).toBe('BOOKED');
    expect(res.body.data.appointment.symptoms.symptoms).toContain('recurrent headaches');
    expect(res.body.data.appointment.preVisitSummary.status).toBe('PENDING');

    testAppointmentId = res.body.data.appointment.id;
  });

  it('should reschedule an existing appointment to a new slot', async () => {
    const res = await request(app)
      .post(`/api/appointments/${testAppointmentId}/reschedule`)
      .set('Cookie', patientCookie)
      .send({
        newDate: testDate,
        newStartTime: '11:00',
        newEndTime: '11:30',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.appointment.startTime).toBe('11:00');
    expect(res.body.data.appointment.endTime).toBe('11:30');
  });

  it('should cancel an appointment with reason', async () => {
    const res = await request(app)
      .post(`/api/appointments/${testAppointmentId}/cancel`)
      .set('Cookie', patientCookie)
      .send({
        reason: 'Patient recovered and no longer requires consultation',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.appointment.status).toBe('CANCELLED');
    expect(res.body.data.appointment.cancellationReason).toContain('Patient recovered');
  });
});
