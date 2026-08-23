import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray } from 'react-hook-form';
import {
  X,
  Brain,
  AlertTriangle,
  Stethoscope,
  PlusCircle,
  Trash2,
  CheckCircle2,
  Loader2,
  ChevronDown,
  ChevronUp,
  User,
  ClipboardList,
  Pill,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { Appointment } from '../../types/appointment';

interface ConsultationForm {
  clinicalNotes: string;
  diagnosis: string;
  prescriptionNotes: string;
  medications: {
    name: string;
    dosage: string;
    frequency: string;
    durationDays: number;
    instructions: string;
  }[];
  followUpRequired: boolean;
  followUpInDays?: number;
}

const URGENCY_META: Record<string, { color: string; icon: string; label: string }> = {
  CRITICAL: { color: 'text-red-400', icon: '🔴', label: 'Critical – Immediate attention required' },
  HIGH: { color: 'text-orange-400', icon: '🟠', label: 'High Priority' },
  MEDIUM: { color: 'text-yellow-400', icon: '🟡', label: 'Moderate concern' },
  LOW: { color: 'text-emerald-400', icon: '🟢', label: 'Routine' },
};

interface Props {
  appointment: Appointment;
  onClose: () => void;
  onCompleted: () => void;
}

export default function ConsultationRoomModal({ appointment, onClose, onCompleted }: Props) {
  const qc = useQueryClient();
  const [preVisitOpen, setPreVisitOpen] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const alreadyCompleted = appointment.status === 'COMPLETED';

  // Fetch full appointment details (incl. preVisitSummary)
  const { data: fullAppt, isLoading: loadingAppt, refetch: refetchAppt } = useQuery<Appointment>({
    queryKey: ['appointment', appointment.id],
    queryFn: () => api.get(`/appointments/${appointment.id}`).then((r) => r.data.data),
  });

  const preVisit = fullAppt?.preVisitSummary;
  const symptoms = fullAppt?.symptoms;

  // Trigger pre-visit AI re-generation
  const { mutate: triggerAI, isPending: aiLoading } = useMutation({
    mutationFn: () => api.post(`/appointments/${appointment.id}/pre-visit-ai`),
    onSuccess: () => refetchAppt(),
  });

  // Complete consultation form
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ConsultationForm>({
    defaultValues: {
      clinicalNotes: fullAppt?.visitNote?.clinicalNotes ?? '',
      diagnosis: '',
      prescriptionNotes: '',
      medications: [],
      followUpRequired: false,
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'medications' });
  const followUpRequired = watch('followUpRequired');

  // Submit consultation
  const { mutate: completeConsult } = useMutation({
    mutationFn: (data: ConsultationForm) =>
      api.post(`/appointments/${appointment.id}/complete`, data),
    onSuccess: () => {
      setSubmitSuccess(true);
      qc.invalidateQueries({ queryKey: ['doctor-appointments'] });
      setTimeout(() => {
        onCompleted();
      }, 1500);
    },
    onError: (err: any) => {
      setSubmitError(err.response?.data?.message ?? 'Failed to save consultation. Please try again.');
    },
  });

  const onSubmit = (data: ConsultationForm) => {
    setSubmitError(null);
    completeConsult(data);
  };

  if (submitSuccess) {
    return (
      <ModalShell onClose={onClose}>
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <CheckCircle2 size={52} className="text-emerald-400 animate-bounce" />
          <h2 className="text-xl font-semibold text-white">Consultation Completed!</h2>
          <p className="text-sm text-zinc-400">AI post-visit summary is being generated.</p>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell onClose={onClose}>
      {/* Header */}
      <div className="flex items-center justify-between p-6 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/30 to-blue-600/30 flex items-center justify-center">
            <Stethoscope size={18} className="text-cyan-400" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Consultation Room</h2>
            <p className="text-xs text-zinc-500">
              {appointment.startTime} – {appointment.endTime}
              {alreadyCompleted && (
                <span className="ml-2 text-emerald-400 font-medium">(Completed)</span>
              )}
            </p>
          </div>
        </div>
        <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/5">
          <X size={18} />
        </button>
      </div>

      <div className="flex flex-col lg:flex-row overflow-hidden flex-1">
        {/* LEFT — Patient & AI Summary Panel */}
        <div className="lg:w-80 flex-shrink-0 border-r border-white/5 overflow-y-auto p-5 space-y-4">
          {/* Patient Info */}
          <div className="rounded-xl bg-white/[0.03] border border-white/5 p-4">
            <div className="flex items-center gap-2 mb-3">
              <User size={14} className="text-zinc-500" />
              <span className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Patient</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-500/30 to-blue-600/30 flex items-center justify-center text-sm font-bold text-cyan-300">
                {appointment.patient?.user?.name?.[0] ?? 'P'}
              </div>
              <div>
                <p className="font-medium text-white text-sm">{appointment.patient?.user?.name ?? 'Unknown'}</p>
                <p className="text-xs text-zinc-500">{appointment.patient?.user?.email}</p>
              </div>
            </div>
          </div>

          {/* Symptoms */}
          {symptoms?.symptoms && (
            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-4">
              <div className="flex items-center gap-2 mb-2">
                <ClipboardList size={14} className="text-zinc-500" />
                <span className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Symptoms</span>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed">{symptoms.symptoms}</p>
            </div>
          )}

          {/* AI Pre-Visit Summary */}
          <div className="rounded-xl bg-white/[0.03] border border-white/5">
            <button
              onClick={() => setPreVisitOpen((p) => !p)}
              className="w-full flex items-center justify-between p-4 text-left"
            >
              <div className="flex items-center gap-2">
                <Brain size={14} className="text-cyan-400" />
                <span className="text-xs font-semibold text-cyan-400 uppercase tracking-widest">AI Pre-Visit Summary</span>
              </div>
              <div className="flex items-center gap-2">
                {!alreadyCompleted && (
                  <button
                    onClick={(e) => { e.stopPropagation(); triggerAI(); }}
                    disabled={aiLoading}
                    className="text-zinc-500 hover:text-cyan-400 transition-colors"
                    title="Regenerate AI Summary"
                  >
                    <RefreshCw size={13} className={aiLoading ? 'animate-spin' : ''} />
                  </button>
                )}
                {preVisitOpen ? <ChevronUp size={14} className="text-zinc-500" /> : <ChevronDown size={14} className="text-zinc-500" />}
              </div>
            </button>

            {preVisitOpen && (
              <div className="px-4 pb-4 space-y-3">
                {loadingAppt || aiLoading ? (
                  <div className="flex items-center gap-2 text-zinc-500 text-sm py-2">
                    <Loader2 size={14} className="animate-spin" />
                    {aiLoading ? 'Generating AI insights…' : 'Loading…'}
                  </div>
                ) : preVisit?.status === 'COMPLETED' ? (
                  <>
                    {preVisit.urgency && (
                      <div className={`flex items-center gap-2 text-sm font-semibold ${URGENCY_META[preVisit.urgency]?.color}`}>
                        <AlertTriangle size={14} />
                        {URGENCY_META[preVisit.urgency]?.label}
                      </div>
                    )}
                    {preVisit.chiefComplaint && (
                      <div>
                        <p className="text-xs text-zinc-500 mb-1">Chief Complaint</p>
                        <p className="text-sm text-white">{preVisit.chiefComplaint}</p>
                      </div>
                    )}
                    {Array.isArray(preVisit.suggestedQuestions) && preVisit.suggestedQuestions.length > 0 && (
                      <div>
                        <p className="text-xs text-zinc-500 mb-1">Suggested Questions</p>
                        <ul className="space-y-1">
                          {(preVisit.suggestedQuestions as string[]).map((q, i) => (
                            <li key={i} className="text-xs text-zinc-300 flex items-start gap-1.5">
                              <span className="text-cyan-500 mt-0.5">›</span> {q}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                ) : preVisit?.status === 'PENDING' ? (
                  <p className="text-xs text-zinc-500 py-2">AI analysis is queued. Click refresh to check.</p>
                ) : preVisit?.status === 'FAILED' ? (
                  <p className="text-xs text-red-400 py-2">AI analysis unavailable. {preVisit.errorMessage}</p>
                ) : (
                  <p className="text-xs text-zinc-500 py-2">No AI summary available.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT — Consultation Form */}
        <div className="flex-1 overflow-y-auto p-6">
          {alreadyCompleted ? (
            <CompletedView appointment={fullAppt ?? appointment} />
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {/* Clinical Notes */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">
                  Clinical Notes *
                </label>
                <textarea
                  {...register('clinicalNotes', { required: 'Clinical notes are required (min 10 chars)', minLength: 10 })}
                  rows={5}
                  placeholder="Document history of presenting illness, examination findings, clinical reasoning…"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 resize-none"
                />
                {errors.clinicalNotes && (
                  <p className="text-xs text-red-400 mt-1">{errors.clinicalNotes.message}</p>
                )}
              </div>

              {/* Diagnosis */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">
                  Diagnosis *
                </label>
                <input
                  {...register('diagnosis', { required: 'Diagnosis is required' })}
                  type="text"
                  placeholder="Primary diagnosis (e.g. Viral pharyngitis, ICD-10 J06.9)"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                />
                {errors.diagnosis && (
                  <p className="text-xs text-red-400 mt-1">{errors.diagnosis.message}</p>
                )}
              </div>

              {/* Medications */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Pill size={12} /> Prescriptions
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      append({ name: '', dosage: '', frequency: '', durationDays: 7, instructions: '' })
                    }
                    className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    <PlusCircle size={14} /> Add medication
                  </button>
                </div>
                <div className="space-y-3">
                  {fields.map((field, index) => (
                    <div key={field.id} className="rounded-xl border border-white/8 bg-white/[0.02] p-4">
                      <div className="grid grid-cols-2 gap-3 mb-2">
                        <input
                          {...register(`medications.${index}.name`, { required: true })}
                          placeholder="Medication name"
                          className="col-span-2 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                        />
                        <input
                          {...register(`medications.${index}.dosage`, { required: true })}
                          placeholder="Dosage (e.g. 500mg)"
                          className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                        />
                        <input
                          {...register(`medications.${index}.frequency`, { required: true })}
                          placeholder="Frequency (e.g. Twice daily)"
                          className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                        />
                        <input
                          {...register(`medications.${index}.durationDays`, { required: true, valueAsNumber: true, min: 1 })}
                          type="number"
                          placeholder="Duration (days)"
                          className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                        />
                        <input
                          {...register(`medications.${index}.instructions`)}
                          placeholder="Special instructions (optional)"
                          className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 mt-1"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Prescription Notes */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">
                  Prescription Notes
                </label>
                <textarea
                  {...register('prescriptionNotes')}
                  rows={2}
                  placeholder="General prescription instructions, dietary advice, restrictions…"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 resize-none"
                />
              </div>

              {/* Follow-Up */}
              <div className="flex items-start gap-3">
                <input
                  {...register('followUpRequired')}
                  type="checkbox"
                  id="followUp"
                  className="mt-1 accent-cyan-500"
                />
                <div className="flex-1">
                  <label htmlFor="followUp" className="text-sm text-white font-medium cursor-pointer">
                    Schedule Follow-Up
                  </label>
                  {followUpRequired && (
                    <div className="mt-2">
                      <input
                        {...register('followUpInDays', { valueAsNumber: true, min: 1, max: 365 })}
                        type="number"
                        placeholder="Follow-up in (days)"
                        className="w-40 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Error Banner */}
              {submitError && (
                <div className="rounded-xl border border-red-700/50 bg-red-900/20 px-4 py-3 text-sm text-red-400">
                  {submitError}
                </div>
              )}

              {/* Submit */}
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Saving…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} /> Complete Consultation
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

// --- Completed View (read-only) ---
function CompletedView({ appointment }: { appointment: Appointment }) {
  const note = appointment.visitNote;
  const rx = appointment.prescription;
  const postAI = rx?.postVisitSummary;

  return (
    <div className="space-y-6">
      {note && (
        <div>
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">Clinical Notes</h3>
          <p className="text-sm text-zinc-300 bg-white/[0.03] border border-white/5 rounded-xl p-4 leading-relaxed">{note.clinicalNotes}</p>
        </div>
      )}

      {rx?.medications && rx.medications.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-2">Prescriptions</h3>
          <div className="space-y-2">
            {rx.medications.map((med: any) => (
              <div key={med.id} className="bg-white/[0.03] border border-white/5 rounded-xl p-3 flex items-start gap-3">
                <Pill size={14} className="text-cyan-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-white">{med.name} – {med.dosage}</p>
                  <p className="text-xs text-zinc-500">{med.frequency} · {med.durationDays} days</p>
                  {med.instructions && <p className="text-xs text-zinc-400 mt-0.5">{med.instructions}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {postAI?.status === 'COMPLETED' && (
        <div className="rounded-xl border border-cyan-700/30 bg-cyan-900/10 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Brain size={14} className="text-cyan-400" />
            <span className="text-xs font-semibold text-cyan-400 uppercase tracking-widest">AI Post-Visit Summary</span>
          </div>
          {postAI.summary && <p className="text-sm text-zinc-300 leading-relaxed">{postAI.summary}</p>}
          {Array.isArray(postAI.followUpSteps) && postAI.followUpSteps.length > 0 && (
            <div>
              <p className="text-xs text-zinc-500 mb-1">Follow-Up Steps</p>
              <ul className="space-y-1">
                {(postAI.followUpSteps as string[]).map((step: string, i: number) => (
                  <li key={i} className="text-xs text-zinc-300 flex items-start gap-1.5">
                    <span className="text-cyan-500 mt-0.5">›</span> {step}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// --- Reusable Modal Shell ---
function ModalShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-5xl h-[90vh] bg-[#111318] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
}
