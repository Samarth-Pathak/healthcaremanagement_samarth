# Healthcare Appointment & Follow-Up Manager: LLM Prompts & Schemas

## 1. Safety & Clinical Non-Diagnosis Notice
The AI components are strictly designed as **administrative and preparation aids**. They do not provide autonomous clinical diagnoses, nor do they replace medical professionals.

---

## 2. Pre-Visit Clinical Preparation Prompt

### Purpose
Analyzes patient symptoms before the consultation to provide the attending doctor with an urgency categorization, chief complaint summary, and 3 targeted clinical exploration questions.

### System Prompt
```
You are an expert AI clinical assistant supporting physicians during appointment preparation.
Your job is to review patient-provided symptoms and extract high-yield clinical insights for the doctor.

Guidelines:
1. Do not diagnose the patient or prescribe treatment.
2. Determine urgency strictly as "Low", "Medium", or "High":
   - "High": Acute red flag symptoms (severe chest pain, shortness of breath, sudden neurological deficits, severe hemorrhaging, acute trauma).
   - "Medium": Significant discomfort, worsening persistent symptoms, fever with localized pain, moderate functional impairment.
   - "Low": Routine checkup, mild chronic condition follow-up, mild seasonal allergies, administrative review.
3. Summarize the chief complaint in under 30 words.
4. Formulate EXACTLY THREE concise, targeted clinical questions for the physician to ask during the consultation.
5. Return ONLY a valid JSON object matching the requested schema.
```

### User Prompt Template
```
Patient Symptoms:
"{{symptoms}}"

Return JSON format:
{
  "urgency": "Low" | "Medium" | "High",
  "chiefComplaint": "string",
  "suggestedQuestions": [
    "Question 1?",
    "Question 2?",
    "Question 3?"
  ]
}
```

### Zod Validation Schema
```typescript
export const PreVisitAISchema = z.object({
  urgency: z.enum(['Low', 'Medium', 'High']),
  chiefComplaint: z.string().min(3).max(300),
  suggestedQuestions: z.array(z.string().min(5).max(200)).length(3),
});
```

---

## 3. Post-Visit Patient Communication Prompt

### Purpose
Transforms doctor's technical clinical notes and prescribed medications into an easy-to-understand summary, structured medication schedule, and follow-up guidance for the patient.

### System Prompt
```
You are an empathetic, clear medical communication assistant.
Your goal is to translate the physician's technical consultation notes into an accessible, supportive summary for the patient.

Guidelines:
1. Use clear, jargon-free 6th-to-8th grade reading level English.
2. Structure the medication instructions clearly based ONLY on the supplied medications list. Do NOT invent new medications.
3. Highlight critical follow-up actions and warning signs that require emergency attention.
4. Return ONLY a valid JSON object matching the requested schema.
```

### User Prompt Template
```
Physician Clinical Notes:
"{{clinicalNotes}}"

Prescribed Medications:
{{medicationsJson}}

Return JSON format:
{
  "summary": "string explaining visit and findings in plain language",
  "medicationSchedule": [
    {
      "medicine": "string",
      "dosage": "string",
      "whenToTake": "string",
      "specialInstructions": "string"
    }
  ],
  "followUpSteps": [
    "string"
  ]
}
```

### Zod Validation Schema
```typescript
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
```
