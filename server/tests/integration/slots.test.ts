import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';

describe('Slot Engine Integration Tests', () => {
  let doctorId: string;

  beforeAll(async () => {
    // Get Dr. Sarah Jenkins from seed
    const doctor = await prisma.doctorProfile.findFirst({
      where: { name: 'Dr. Sarah Jenkins' },
    });
    if (doctor) {
      doctorId = doctor.id;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should return discrete 30-min slots for a Monday on standard working hours (09:00 - 17:00)', async () => {
    // 2026-08-31 is a Monday
    const res = await request(app).get(`/api/doctors/${doctorId}/availability?date=2026-08-31`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.isDoctorOnLeave).toBe(false);
    expect(res.body.data.slots.length).toBe(16); // 8 hours * 2 slots/hr = 16 slots
    expect(res.body.data.slots[0].startTime).toBe('09:00');
    expect(res.body.data.slots[0].endTime).toBe('09:30');
    expect(res.body.data.slots[15].startTime).toBe('16:30');
    expect(res.body.data.slots[15].endTime).toBe('17:00');
    expect(res.body.data.availableSlotsCount).toBe(16);
  });

  it('should return 0 slots for Sunday when doctor does not work on Sunday', async () => {
    // 2026-08-30 is a Sunday
    const res = await request(app).get(`/api/doctors/${doctorId}/availability?date=2026-08-30`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalSlots).toBe(0);
    expect(res.body.data.slots).toHaveLength(0);
  });

  it('should return isDoctorOnLeave = true when doctor is on leave', async () => {
    // Add temporary leave on 2026-09-10
    const leaveDate = new Date('2026-09-10T00:00:00.000Z');
    await prisma.doctorLeave.create({
      data: {
        doctorId,
        leaveDate,
        reason: 'Medical Conference',
      },
    });

    const res = await request(app).get(`/api/doctors/${doctorId}/availability?date=2026-09-10`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.isDoctorOnLeave).toBe(true);
    expect(res.body.data.leaveReason).toBe('Medical Conference');
    expect(res.body.data.slots).toHaveLength(0);

    // Clean up
    await prisma.doctorLeave.deleteMany({
      where: { doctorId, leaveDate },
    });
  });

  it('should reject invalid date formats with 400', async () => {
    const res = await request(app).get(`/api/doctors/${doctorId}/availability?date=not-a-date`);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
