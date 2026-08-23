import { z } from 'zod';

export const createDoctorSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  specialization: z.string().min(2, 'Specialization is required'),
  bio: z.string().optional(),
  slotDurationMinutes: z.number().int().min(10).max(120).default(30),
  workingHours: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6), // 0=Sunday, 6=Saturday
      startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:mm (24h)'),
      endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:mm (24h)'),
    })
  ).optional().default([]),
});

export const updateDoctorSchema = z.object({
  name: z.string().min(2).optional(),
  specialization: z.string().min(2).optional(),
  bio: z.string().optional(),
  slotDurationMinutes: z.number().int().min(10).max(120).optional(),
  workingHours: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:mm (24h)'),
      endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:mm (24h)'),
    })
  ).optional(),
});

export const addDoctorLeaveSchema = z.object({
  leaveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD').transform((val) => new Date(val)),
  reason: z.string().optional(),
});

export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;
export type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;
export type AddDoctorLeaveInput = z.infer<typeof addDoctorLeaveSchema>;
