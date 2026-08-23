import React from 'react';
import { Modal } from '../../components/Modal';
import { Appointment } from '../../types';
import { FileText, Pill, Sparkles, AlertCircle, Calendar, User, ShieldCheck } from 'lucide-react';

interface PostVisitViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  appointment: Appointment | null;
}

export const PostVisitViewModal: React.FC<PostVisitViewModalProps> = ({
  isOpen,
  onClose,
  appointment,
}) => {
  if (!appointment) return null;

  const rx = appointment.prescription;
  const postVisit = rx?.postVisitSummary || (appointment as any).postVisitSummary;
  const visitNote = appointment.visitNote;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Clinical Consultation & Follow-Up Plan"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1">
        {/* Header Summary */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
          <div>
            <h4 className="font-bold text-slate-800">{appointment.doctor.name}</h4>
            <p className="text-xs text-slate-500">{appointment.doctor.specialization}</p>
          </div>
          <div className="text-right">
            <span className="text-xs font-bold text-slate-700">
              📅 {appointment.appointmentDate.slice(0, 10)}
            </span>
            <p className="text-xs text-slate-500">
              ⏰ {appointment.startTime} - {appointment.endTime}
            </p>
          </div>
        </div>

        {/* AI Patient-Friendly Summary Card */}
        {postVisit?.summary && (
          <div className="p-5 rounded-2xl bg-gradient-to-br from-brand-50 to-sky-50 border border-brand-200/80 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-brand-800 font-bold text-sm">
              <Sparkles className="w-4 h-4 text-brand-600" />
              <span>AI Patient-Friendly Summary</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              {postVisit.summary}
            </p>

            {postVisit.followUpSteps && postVisit.followUpSteps.length > 0 && (
              <div className="pt-2 border-t border-brand-200/60 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-800">
                  Recommended Follow-Up Steps:
                </span>
                <ul className="list-disc list-inside text-xs text-slate-700 space-y-1 pl-1">
                  {postVisit.followUpSteps.map((step: string, i: number) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Authoritative Physician Notes */}
        {visitNote && (
          <div className="p-4 rounded-xl bg-white border border-slate-200/80 space-y-2">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider">
              <FileText className="w-4 h-4 text-indigo-600" />
              <span>Authoritative Physician Clinical Notes</span>
            </div>
            <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">
              {visitNote.clinicalNotes}
            </p>
          </div>
        )}

        {/* Prescription & Medications Schedule */}
        {rx && rx.medications && rx.medications.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Pill className="w-4 h-4 text-brand-600" />
                Prescribed Medication Schedule
              </h4>
              <span className="text-[11px] text-slate-500 font-medium">
                {rx.medications.length} items prescribed
              </span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 shadow-sm">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Medication</th>
                    <th className="p-3">Dosage</th>
                    <th className="p-3">Frequency</th>
                    <th className="p-3">Duration</th>
                    <th className="p-3">Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {rx.medications.map((med) => (
                    <tr key={med.id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-bold text-slate-800">{med.name}</td>
                      <td className="p-3 text-slate-600">{med.dosage}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 font-semibold text-[11px]">
                          {med.frequency.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="p-3 text-slate-600">{med.durationDays} Days</td>
                      <td className="p-3 text-slate-600 italic">
                        {med.instructions || 'As instructed by doctor'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {rx.notes && (
              <p className="text-xs text-slate-500 italic pt-1">
                Doctor's Prescription Note: {rx.notes}
              </p>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            No medication prescription was recorded for this consultation.
          </div>
        )}

        {/* Symptoms submitted originally */}
        {appointment.symptoms && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <span className="font-bold text-slate-600 uppercase tracking-wider text-[10px]">
              Original Patient Symptoms:
            </span>
            <p className="text-slate-600 italic">"{appointment.symptoms.symptoms}"</p>
          </div>
        )}
      </div>
    </Modal>
  );
};
