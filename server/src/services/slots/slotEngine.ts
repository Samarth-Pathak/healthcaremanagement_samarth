import { prisma } from '../../config/db.js';
import { NotFoundError, BadRequestError } from '../../utils/errors.js';

export interface GeneratedSlot {
  startTime: string; // "09:00"
  endTime: string;   // "09:30"
  available: boolean;
  reason?: 'BOOKED' | 'HELD' | 'PAST_TIME';
  heldByMe?: boolean;
}

export interface AvailabilityResult {
  doctorId: string;
  doctorName: string;
  specialization: string;
  date: string; // "YYYY-MM-DD"
  isDoctorOnLeave: boolean;
  leaveReason?: string;
  slotDurationMinutes: number;
  totalSlots: number;
  availableSlotsCount: number;
  slots: GeneratedSlot[];
}

export class SlotEngine {
  /**
   * Helper: converts "HH:mm" to minutes from midnight
   */
  static timeToMinutes(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map((v) => parseInt(v, 10));
    return hours * 60 + minutes;
  }

  /**
   * Helper: converts minutes from midnight to "HH:mm"
   */
  static minutesToTime(totalMinutes: number): string {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  /**
   * Core algorithm: Generates discrete slots between startTime and endTime
   */
  static generateTimeWindows(
    startTimeStr: string,
    endTimeStr: string,
    slotDurationMinutes: number
  ): Array<{ startTime: string; endTime: string }> {
    const startMin = this.timeToMinutes(startTimeStr);
    const endMin = this.timeToMinutes(endTimeStr);
    const windows: Array<{ startTime: string; endTime: string }> = [];

    let current = startMin;
    while (current + slotDurationMinutes <= endMin) {
      const slotStart = this.minutesToTime(current);
      const slotEnd = this.minutesToTime(current + slotDurationMinutes);
      windows.push({ startTime: slotStart, endTime: slotEnd });
      current += slotDurationMinutes;
    }

    return windows;
  }

  /**
   * Generates doctor availability for a given date
   */
  static async getDoctorAvailability(
    doctorId: string,
    dateStr: string,
    currentPatientId?: string
  ): Promise<AvailabilityResult> {
    // Validate date format YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new BadRequestError('INVALID_DATE_FORMAT', 'Date must be formatted as YYYY-MM-DD.');
    }

    // Parse date in UTC to ensure consistent day of week
    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);
    if (isNaN(targetDate.getTime())) {
      throw new BadRequestError('INVALID_DATE', 'Invalid date supplied.');
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: {
        workingHours: true,
      },
    });

    if (!doctor) {
      throw new NotFoundError('DOCTOR_NOT_FOUND', 'Doctor profile not found.');
    }

    // 1. Check if Doctor is on Leave on target date
    const leave = await prisma.doctorLeave.findFirst({
      where: {
        doctorId,
        leaveDate: targetDate,
      },
    });

    if (leave) {
      return {
        doctorId: doctor.id,
        doctorName: doctor.name,
        specialization: doctor.specialization,
        date: dateStr,
        isDoctorOnLeave: true,
        leaveReason: leave.reason || 'Doctor on scheduled leave',
        slotDurationMinutes: doctor.slotDurationMinutes,
        totalSlots: 0,
        availableSlotsCount: 0,
        slots: [],
      };
    }

    // 2. Check Doctor Working Hours for Day of Week (0 = Sunday, 1 = Monday, ...)
    const dayOfWeek = targetDate.getUTCDay();
    const workingHoursForDay = doctor.workingHours.filter((wh) => wh.dayOfWeek === dayOfWeek);

    if (workingHoursForDay.length === 0) {
      return {
        doctorId: doctor.id,
        doctorName: doctor.name,
        specialization: doctor.specialization,
        date: dateStr,
        isDoctorOnLeave: false,
        slotDurationMinutes: doctor.slotDurationMinutes,
        totalSlots: 0,
        availableSlotsCount: 0,
        slots: [],
      };
    }

    // 3. Fetch all active appointments & holds on target date
    const activeAppointments = await prisma.appointment.findMany({
      where: {
        doctorId,
        appointmentDate: targetDate,
        status: { in: ['BOOKED', 'HELD'] },
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        status: true,
        holdExpiresAt: true,
        heldByPatientId: true,
        patientId: true,
      },
    });

    const now = new Date();

    // Map of active occupied slots
    const occupiedMap = new Map<
      string,
      { status: 'BOOKED' | 'HELD'; isHeldByMe: boolean }
    >();

    for (const app of activeAppointments) {
      if (app.status === 'BOOKED') {
        occupiedMap.set(app.startTime, { status: 'BOOKED', isHeldByMe: false });
      } else if (app.status === 'HELD') {
        // Only count hold if hold has not expired
        if (app.holdExpiresAt && app.holdExpiresAt > now) {
          const isHeldByMe = currentPatientId ? app.heldByPatientId === currentPatientId : false;
          occupiedMap.set(app.startTime, { status: 'HELD', isHeldByMe });
        }
      }
    }

    // 4. Generate discrete slots
    const generatedSlots: GeneratedSlot[] = [];

    for (const wh of workingHoursForDay) {
      const windows = this.generateTimeWindows(
        wh.startTime,
        wh.endTime,
        doctor.slotDurationMinutes
      );

      for (const win of windows) {
        const occupation = occupiedMap.get(win.startTime);

        if (occupation) {
          generatedSlots.push({
            startTime: win.startTime,
            endTime: win.endTime,
            available: occupation.status === 'HELD' && occupation.isHeldByMe ? true : false,
            reason: occupation.status,
            heldByMe: occupation.isHeldByMe,
          });
        } else {
          generatedSlots.push({
            startTime: win.startTime,
            endTime: win.endTime,
            available: true,
          });
        }
      }
    }

    const availableCount = generatedSlots.filter((s) => s.available).length;

    return {
      doctorId: doctor.id,
      doctorName: doctor.name,
      specialization: doctor.specialization,
      date: dateStr,
      isDoctorOnLeave: false,
      slotDurationMinutes: doctor.slotDurationMinutes,
      totalSlots: generatedSlots.length,
      availableSlotsCount: availableCount,
      slots: generatedSlots,
    };
  }
}
