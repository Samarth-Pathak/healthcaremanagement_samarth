export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export type AppointmentStatus =
  | 'AVAILABLE'
  | 'HELD'
  | 'BOOKED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export type UrgencyLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type GenerationStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export interface User {
  id: string;
  email: string;
  role: Role;
  patientProfile?: PatientProfile | null;
  doctorProfile?: DoctorProfile | null;
  calendarConnection?: {
    provider: string;
    createdAt: string;
  } | null;
}

export interface PatientProfile {
  id: string;
  userId: string;
  name?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  user?: {
    name: string;
    email: string;
  };
}

export interface DoctorWorkingHour {
  id: string;
  doctorId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface DoctorLeave {
  id: string;
  doctorId: string;
  leaveDate: string;
  reason?: string;
}

export interface DoctorProfile {
  id: string;
  userId: string;
  name: string;
  specialization: string;
  bio?: string;
  slotDurationMinutes: number;
  workingHours?: DoctorWorkingHour[];
  leaveDays?: DoctorLeave[];
  user?: {
    email: string;
  };
}

export interface GeneratedSlot {
  startTime: string;
  endTime: string;
  available: boolean;
  reason?: 'BOOKED' | 'HELD' | 'PAST_TIME';
  heldByMe?: boolean;
}

export interface AvailabilityData {
  doctorId: string;
  doctorName: string;
  specialization: string;
  date: string;
  isDoctorOnLeave: boolean;
  leaveReason?: string;
  slotDurationMinutes: number;
  totalSlots: number;
  availableSlotsCount: number;
  slots: GeneratedSlot[];
}

export interface SymptomSubmission {
  id: string;
  appointmentId: string;
  symptoms: string;
  submittedAt: string;
}

export interface PreVisitSummary {
  id: string;
  appointmentId: string;
  urgency?: UrgencyLevel;
  chiefComplaint?: string;
  suggestedQuestions?: string[];
  status: GenerationStatus;
  errorMessage?: string;
}

export interface VisitNote {
  id: string;
  appointmentId: string;
  clinicalNotes: string;
  createdAt: string;
}

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  instructions?: string;
}

export interface Prescription {
  id: string;
  appointmentId: string;
  notes?: string;
  medications: Medication[];
  postVisitSummary?: PostVisitSummary | null;
}

export interface PostVisitSummary {
  id: string;
  prescriptionId: string;
  summary?: string;
  medicationSchedule?: Array<{
    medicine: string;
    dosage: string;
    whenToTake: string;
    specialInstructions?: string;
  }>;
  followUpSteps?: string[];
  status: GenerationStatus;
  errorMessage?: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patient: PatientProfile;
  doctorId: string;
  doctor: DoctorProfile;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  cancellationReason?: string;
  cancelledByRole?: Role;
  symptoms?: SymptomSubmission;
  preVisitSummary?: PreVisitSummary;
  visitNote?: VisitNote;
  prescription?: Prescription;
  createdAt: string;
}
