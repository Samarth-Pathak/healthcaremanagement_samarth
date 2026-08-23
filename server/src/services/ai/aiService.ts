import OpenAI from 'openai';
import { z } from 'zod';
import { env } from '../../config/env.js';

// Pre-Visit Zod Schema
export const PreVisitAISchema = z.object({
  urgency: z.enum(['Low', 'Medium', 'High']),
  chiefComplaint: z.string().min(3).max(300),
  suggestedQuestions: z.array(z.string().min(5).max(200)).length(3),
});

// Post-Visit Zod Schema
export const PostVisitAISchema = z.object({
  summary: z.string().min(10),
  medicationSchedule: z.array(
    z.object({
      medicine: z.string(),
      dosage: z.string(),
      whenToTake: z.string(),
      specialInstructions: z.string().optional(),
    })
  ),
  followUpSteps: z.array(z.string()),
});

export type PreVisitAIResult = z.infer<typeof PreVisitAISchema>;
export type PostVisitAIResult = z.infer<typeof PostVisitAISchema>;

export class AIService {
  private static client: OpenAI | null = null;

  private static getClient(): OpenAI | null {
    if (!this.client && env.OPENAI_API_KEY && env.OPENAI_API_KEY !== 'mock-openai-key-dev') {
      this.client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
    }
    return this.client;
  }

  /**
   * Generates pre-visit clinical triage, urgency rating, and 3 suggested questions
   */
  static async generatePreVisitSummary(symptoms: string): Promise<{
    status: 'COMPLETED' | 'FAILED';
    data?: PreVisitAIResult;
    errorMessage?: string;
  }> {
    try {
      const client = this.getClient();

      if (!client) {
        // High-fidelity fallback / development generator
        return this.generateFallbackPreVisit(symptoms);
      }

      const response = await client.chat.completions.create({
        model: env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are an expert AI clinical assistant supporting physicians during appointment preparation.
Analyze patient symptoms and return a JSON object with:
1. "urgency": strictly one of "Low", "Medium", or "High"
   - High: severe acute chest pain, shortness of breath, sudden neurological changes, high fever with severe localized pain
   - Medium: persistent moderate pain, worsening cough, unresolving symptoms
   - Low: routine checkup, mild chronic condition, mild rash, minor cold
2. "chiefComplaint": concise summary under 30 words
3. "suggestedQuestions": array of EXACTLY THREE targeted clinical questions for the physician to ask during consultation.
Return ONLY valid JSON.`,
          },
          {
            role: 'user',
            content: `Patient Symptoms:\n"${symptoms}"`,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('Empty response received from OpenAI.');
      }

      const parsedJson = JSON.parse(content);
      const validated = PreVisitAISchema.parse(parsedJson);

      return {
        status: 'COMPLETED',
        data: validated,
      };
    } catch (err: any) {
      console.warn('⚠️ AIService pre-visit generation encountered an error:', err.message);
      // Fallback for development if API key invalid or quota exceeded
      if (env.NODE_ENV === 'development') {
        return this.generateFallbackPreVisit(symptoms);
      }
      return {
        status: 'FAILED',
        errorMessage: err.message || 'Failed to generate AI pre-visit summary.',
      };
    }
  }

  /**
   * Generates patient-friendly post-visit summary, medication schedule, and follow-up guidance
   */
  static async generatePostVisitSummary(
    clinicalNotes: string,
    medications: Array<{
      name: string;
      dosage: string;
      frequency: string;
      durationDays: number;
      instructions?: string | null;
    }>
  ): Promise<{
    status: 'COMPLETED' | 'FAILED';
    data?: PostVisitAIResult;
    errorMessage?: string;
  }> {
    try {
      const client = this.getClient();

      if (!client) {
        return this.generateFallbackPostVisit(clinicalNotes, medications);
      }

      const medicationsText = JSON.stringify(medications, null, 2);

      const response = await client.chat.completions.create({
        model: env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are an empathetic, clear medical communication assistant.
Translate physician consultation notes and prescribed medications into a patient-friendly summary in plain English.
Guidelines:
1. "summary": warm, reassuring, easy-to-understand explanation of the visit findings.
2. "medicationSchedule": list of objects with "medicine", "dosage", "whenToTake", and "specialInstructions" based ONLY on the provided medications. Do NOT invent new medications.
3. "followUpSteps": list of clear action items for the patient.
Return ONLY valid JSON matching the schema.`,
          },
          {
            role: 'user',
            content: `Physician Clinical Notes:\n"${clinicalNotes}"\n\nPrescribed Medications:\n${medicationsText}`,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('Empty response received from OpenAI.');
      }

      const parsedJson = JSON.parse(content);
      const validated = PostVisitAISchema.parse(parsedJson);

      return {
        status: 'COMPLETED',
        data: validated,
      };
    } catch (err: any) {
      console.warn('⚠️ AIService post-visit generation encountered an error:', err.message);
      if (env.NODE_ENV === 'development') {
        return this.generateFallbackPostVisit(clinicalNotes, medications);
      }
      return {
        status: 'FAILED',
        errorMessage: err.message || 'Failed to generate AI post-visit summary.',
      };
    }
  }

  /**
   * Deterministic local fallback generator for offline testing and local dev
   */
  private static generateFallbackPreVisit(symptoms: string): {
    status: 'COMPLETED';
    data: PreVisitAIResult;
  } {
    const lower = symptoms.toLowerCase();
    let urgency: 'Low' | 'Medium' | 'High' = 'Low';

    if (
      lower.includes('chest pain') ||
      lower.includes('breath') ||
      lower.includes('severe') ||
      lower.includes('blood') ||
      lower.includes('fainting')
    ) {
      urgency = 'High';
    } else if (
      lower.includes('fever') ||
      lower.includes('worsening') ||
      lower.includes('headache') ||
      lower.includes('dizziness') ||
      lower.includes('pain')
    ) {
      urgency = 'Medium';
    }

    return {
      status: 'COMPLETED',
      data: {
        urgency,
        chiefComplaint: symptoms.slice(0, 120),
        suggestedQuestions: [
          `How long have these specific symptoms (${symptoms.slice(0, 30)}...) been present?`,
          'Are there any specific triggers or activities that exacerbate the discomfort?',
          'Have you noticed any associated secondary symptoms such as fatigue or localized tenderness?',
        ],
      },
    };
  }

  private static generateFallbackPostVisit(
    clinicalNotes: string,
    medications: Array<{
      name: string;
      dosage: string;
      frequency: string;
      durationDays: number;
      instructions?: string | null;
    }>
  ): { status: 'COMPLETED'; data: PostVisitAIResult } {
    return {
      status: 'COMPLETED',
      data: {
        summary: `During your consultation, the physician reviewed your condition and noted: "${clinicalNotes}". Please follow the prescribed medication schedule and rest adequately.`,
        medicationSchedule: medications.map((m) => ({
          medicine: m.name,
          dosage: m.dosage,
          whenToTake: `Take ${m.frequency.replace(/_/g, ' ').toLowerCase()} for ${m.durationDays} days.`,
          specialInstructions: m.instructions || 'Take with water after meals.',
        })),
        followUpSteps: [
          'Take all prescribed medications according to the schedule above.',
          'Stay well hydrated and maintain adequate rest.',
          'Contact the clinic if symptoms worsen or if new discomfort develops.',
        ],
      },
    };
  }
}
