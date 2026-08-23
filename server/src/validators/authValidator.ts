import { z } from 'zod';
import { Role } from '@prisma/client';

export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  role: z.nativeEnum(Role, { errorMap: () => ({ message: 'Role must be PATIENT, DOCTOR, or ADMIN' }) }),
  name: z.string().min(2, 'Name must be at least 2 characters long'),
  phone: z.string().optional(),
  dateOfBirth: z.string().optional().transform((val) => (val ? new Date(val) : undefined)),
  gender: z.string().optional(),
  specialization: z.string().optional(),
  bio: z.string().optional(),
  slotDurationMinutes: z.number().int().min(10).max(120).optional().default(30),
}).refine(
  (data) => {
    if (data.role === Role.DOCTOR && !data.specialization) {
      return false;
    }
    return true;
  },
  {
    message: 'Specialization is required when registering a doctor profile',
    path: ['specialization'],
  }
);

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
