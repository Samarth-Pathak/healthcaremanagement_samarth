import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

describe('Doctor & Admin Schedule Integration Tests', () => {
  let adminCookie: string[];
  let patientCookie: string[];
  let testDoctorId: string;

  beforeAll(async () => {
    // Login as Admin (from seed)
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'admin@healthmonitor.com',
        password: 'Admin@123',
      });
    adminCookie = adminLogin.headers['set-cookie'];

    // Login as Patient (from seed)
    const patientLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'patient.john@example.com',
        password: 'Patient@123',
      });
    patientCookie = patientLogin.headers['set-cookie'];
  });

  afterAll(async () => {
    if (testDoctorId) {
      const doc = await prisma.doctorProfile.findUnique({ where: { id: testDoctorId } });
      if (doc) {
        await prisma.user.delete({ where: { id: doc.userId } });
      }
    }
    await prisma.$disconnect();
  });

  it('should list public doctors with specialization filtering', async () => {
    const res = await request(app).get('/api/doctors?specialization=Cardiology');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.doctors.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.doctors[0].specialization).toBe('Cardiology');
  });

  it('should retrieve distinct specializations', async () => {
    const res = await request(app).get('/api/doctors/specializations');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.specializations).toContain('Cardiology');
    expect(res.body.data.specializations).toContain('Dermatology');
  });

  it('should allow admin to create a new doctor with working hours', async () => {
    const newDocEmail = `doc_${Date.now()}@healthmonitor.com`;
    const res = await request(app)
      .post('/api/admin/doctors')
      .set('Cookie', adminCookie)
      .send({
        email: newDocEmail,
        password: 'Password123!',
        name: 'Dr. Test Neurologist',
        specialization: 'Neurology',
        bio: 'Expert in clinical neurology',
        slotDurationMinutes: 30,
        workingHours: [
          { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 3, startTime: '09:00', endTime: '17:00' },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.doctor.name).toBe('Dr. Test Neurologist');
    expect(res.body.data.doctor.specialization).toBe('Neurology');
    expect(res.body.data.doctor.workingHours.length).toBe(2);

    testDoctorId = res.body.data.doctor.id;
  });

  it('should reject non-admin from creating a doctor with 403', async () => {
    const res = await request(app)
      .post('/api/admin/doctors')
      .set('Cookie', patientCookie)
      .send({
        email: 'unauth@healthmonitor.com',
        password: 'Password123!',
        name: 'Unauthorized',
        specialization: 'None',
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('should allow admin to schedule leave for a doctor', async () => {
    const res = await request(app)
      .post(`/api/admin/doctors/${testDoctorId}/leave`)
      .set('Cookie', adminCookie)
      .send({
        leaveDate: '2026-10-15',
        reason: 'Neurology Summit',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.leave.reason).toBe('Neurology Summit');
  });

  it('should reject duplicate leave for same doctor on same date with 409', async () => {
    const res = await request(app)
      .post(`/api/admin/doctors/${testDoctorId}/leave`)
      .set('Cookie', adminCookie)
      .send({
        leaveDate: '2026-10-15',
        reason: 'Duplicate Summit',
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('LEAVE_ALREADY_SCHEDULED');
  });
});
