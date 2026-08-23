import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Appointment, GeneratedSlot } from '../../types';
import { Badge } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { PostVisitViewModal } from './PostVisitViewModal';
import { Calendar, Clock, AlertTriangle, FileText, RefreshCw, XCircle, CheckCircle, Sparkles } from 'lucide-react';
import { format, addDays } from 'date-fns';

export const MyAppointmentsPage: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Modals state
  const [viewingAppointment, setViewingAppointment] = useState<Appointment | null>(null);
  const [cancellingAppointment, setCancellingAppointment] = useState<Appointment | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>('');
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  // Reschedule state
  const [reschedulingAppointment, setReschedulingAppointment] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>(format(addDays(new Date(), 2), 'yyyy-MM-dd'));
  const [availableSlots, setAvailableSlots] = useState<GeneratedSlot[]>([]);
  const [selectedRescheduleSlot, setSelectedRescheduleSlot] = useState<GeneratedSlot | null>(null);
  const [isRescheduling, setIsRescheduling] = useState<boolean>(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const fetchAppointments = () => {
    setLoading(true);
    api.get('/appointments')
      .then((res) => {
        if (res.data.success) {
          setAppointments(res.data.data.appointments);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  // Fetch slots for reschedule
  useEffect(() => {
    if (reschedulingAppointment) {
      setSelectedRescheduleSlot(null);
      setRescheduleError(null);
      api.get(`/doctors/${reschedulingAppointment.doctorId}/availability?date=${rescheduleDate}`)
        .then((res) => {
          if (res.data.success) {
            setAvailableSlots(res.data.data.slots);
          }
        })
        .catch((err) => {
          setRescheduleError(err.customMessage || 'Failed to load slots.');
        });
    }
  }, [reschedulingAppointment, rescheduleDate]);

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingAppointment) return;
    setIsCancelling(true);

    try {
      const res = await api.post(`/appointments/${cancellingAppointment.id}/cancel`, {
        reason: cancellationReason,
      });
      if (res.data.success) {
        setCancellingAppointment(null);
        setCancellationReason('');
        fetchAppointments();
      }
    } catch (err: any) {
      alert(err.customMessage || 'Failed to cancel appointment.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingAppointment || !selectedRescheduleSlot) return;
    setIsRescheduling(true);
    setRescheduleError(null);

    try {
      const res = await api.post(`/appointments/${reschedulingAppointment.id}/reschedule`, {
        newDate: rescheduleDate,
        newStartTime: selectedRescheduleSlot.startTime,
        newEndTime: selectedRescheduleSlot.endTime,
      });

      if (res.data.success) {
        setReschedulingAppointment(null);
        setSelectedRescheduleSlot(null);
        fetchAppointments();
      }
    } catch (err: any) {
      setRescheduleError(err.customMessage || 'Rescheduling failed.');
    } finally {
      setIsRescheduling(false);
    }
  };

  const upcomingAppointments = appointments.filter((a) => a.status === 'BOOKED');
  const pastAppointments = appointments.filter((a) => a.status !== 'BOOKED');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight">My Consultations</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Manage your booked medical visits, clinical follow-ups, and medication prescriptions.
          </p>
        </div>

        <button
          onClick={fetchAppointments}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 shadow-sm transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh List
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-500 font-medium">Loading appointments...</div>
      ) : appointments.length === 0 ? (
        <div className="p-12 glass-card rounded-2xl text-center space-y-3">
          <p className="text-base font-bold text-slate-700">You have no scheduled appointments yet.</p>
          <p className="text-xs text-slate-500">Find a healthcare specialist and book your first consultation.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Upcoming Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-600" />
              Upcoming Visits ({upcomingAppointments.length})
            </h3>

            {upcomingAppointments.length === 0 ? (
              <div className="p-6 glass-card rounded-2xl text-xs text-slate-500 text-center">
                No active upcoming appointments.
              </div>
            ) : (
              <div className="grid gap-4">
                {upcomingAppointments.map((app) => (
                  <div
                    key={app.id}
                    className="glass-card rounded-2xl p-6 shadow-sm border border-slate-200/80 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-bold text-slate-800">{app.doctor.name}</h4>
                          <span className="text-xs font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
                            {app.doctor.specialization}
                          </span>
                          <Badge status={app.status} />
                        </div>
                        <p className="text-xs text-slate-500 flex items-center gap-3">
                          <span>📅 {app.appointmentDate.slice(0, 10)}</span>
                          <span>⏰ {app.startTime} - {app.endTime}</span>
                        </p>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setReschedulingAppointment(app)}
                          className="px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
                        >
                          Reschedule
                        </button>
                        <button
                          onClick={() => setCancellingAppointment(app)}
                          className="px-3.5 py-1.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold transition-colors"
                        >
                          Cancel Visit
                        </button>
                      </div>
                    </div>

                    {/* Submitted Symptoms preview */}
                    {app.symptoms && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600">
                        <span className="font-bold text-slate-700">Symptoms noted: </span>
                        {app.symptoms.symptoms}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past / Completed / Cancelled Section */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              Past & Completed Visits ({pastAppointments.length})
            </h3>

            <div className="grid gap-4">
              {pastAppointments.map((app) => (
                <div
                  key={app.id}
                  className="glass-card rounded-2xl p-6 shadow-sm border border-slate-200/80 space-y-4 opacity-95"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-base font-bold text-slate-800">{app.doctor.name}</h4>
                        <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                          {app.doctor.specialization}
                        </span>
                        <Badge status={app.status} />
                      </div>
                      <p className="text-xs text-slate-500">
                        📅 {app.appointmentDate.slice(0, 10)} • ⏰ {app.startTime} - {app.endTime}
                      </p>
                    </div>

                    <div>
                      {app.status === 'COMPLETED' && (
                        <button
                          onClick={() => setViewingAppointment(app)}
                          className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-colors"
                        >
                          <FileText className="w-4 h-4" /> View Clinical Plan & Rx
                        </button>
                      )}
                    </div>
                  </div>

                  {app.cancellationReason && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                      <strong>Cancellation Reason:</strong> {app.cancellationReason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Post-Visit View Modal */}
      <PostVisitViewModal
        isOpen={!!viewingAppointment}
        onClose={() => setViewingAppointment(null)}
        appointment={viewingAppointment}
      />

      {/* Cancellation Reason Modal */}
      <Modal
        isOpen={!!cancellingAppointment}
        onClose={() => setCancellingAppointment(null)}
        title="Cancel Appointment"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCancelSubmit} className="space-y-4">
          <p className="text-xs text-slate-600">
            Please provide a brief reason for cancelling your visit with{' '}
            <strong>{cancellingAppointment?.doctor.name}</strong>.
          </p>

          <textarea
            required
            rows={3}
            value={cancellationReason}
            onChange={(e) => setCancellationReason(e.target.value)}
            placeholder="e.g. Schedule conflict, feeling better..."
            className="w-full p-3 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-rose-500 text-xs"
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCancellingAppointment(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={isCancelling || cancellationReason.length < 3}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Slot Picker Modal */}
      <Modal
        isOpen={!!reschedulingAppointment}
        onClose={() => setReschedulingAppointment(null)}
        title="Reschedule Appointment"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200">
            <span className="text-xs font-bold text-slate-700">Select New Date:</span>
            <input
              type="date"
              value={rescheduleDate}
              min={format(new Date(), 'yyyy-MM-dd')}
              onChange={(e) => setRescheduleDate(e.target.value)}
              className="text-xs font-semibold px-2 py-1 rounded-md border border-slate-300"
            />
          </div>

          {rescheduleError && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium border border-rose-200">
              {rescheduleError}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Available Slots:
            </label>
            <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
              {availableSlots.map((s) => (
                <button
                  type="button"
                  key={s.startTime}
                  disabled={!s.available}
                  onClick={() => setSelectedRescheduleSlot(s)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                    selectedRescheduleSlot?.startTime === s.startTime
                      ? 'bg-brand-600 text-white border-brand-600 shadow-md'
                      : s.available
                      ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-200'
                      : 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed'
                  }`}
                >
                  {s.startTime}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setReschedulingAppointment(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isRescheduling || !selectedRescheduleSlot}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {isRescheduling ? 'Rescheduling...' : 'Confirm New Slot'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
