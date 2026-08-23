import { z } from 'zod';

export const completeConsultationSchema = z.object({
  clinicalNotes: z.string().min(10, 'Clinical notes must be at least 10 characters').max(5000),
  diagnosis: z.string().min(2).max(500),
  prescriptionNotes: z.string().max(1000).optional(),
  medications: z
    .array(
      z.object({
        name: z.string().min(1),
        dosage: z.string().min(1),
        frequency: z.string().min(1),
        durationDays: z.number().int().min(1).max(365),
        instructions: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  followUpRequired: z.boolean().optional().default(false),
  followUpInDays: z.number().int().min(1).max(365).optional(),
});

export type CompleteConsultationInput = z.infer<typeof completeConsultationSchema>;
