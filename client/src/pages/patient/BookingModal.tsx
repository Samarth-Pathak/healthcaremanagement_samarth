import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/Modal';
import { api } from '../../services/api';
import { DoctorProfile, GeneratedSlot } from '../../types';
import { Clock, ShieldCheck, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  doctor: DoctorProfile;
  selectedDate: string;
  selectedSlot: GeneratedSlot;
  onBookingSuccess: () => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  onClose,
  doctor,
  selectedDate,
  selectedSlot,
  onBookingSuccess,
}) => {
  const [symptoms, setSymptoms] = useState('');
  const [holdId, setHoldId] = useState<string | null>(null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<Date | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(600); // 10 mins
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Automatically acquire 10-minute hold when modal opens
  useEffect(() => {
    if (isOpen && selectedSlot && doctor) {
      setError(null);
      setIsHolding(true);
      api.post('/appointments/hold', {
        doctorId: doctor.id,
        appointmentDate: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
      })
        .then((res) => {
          if (res.data.success) {
            setHoldId(res.data.data.holdId);
            setHoldExpiresAt(new Date(res.data.data.holdExpiresAt));
            setSecondsRemaining(600);
          }
        })
        .catch((err) => {
          setError(err.customMessage || 'Could not hold slot. It may have just been reserved.');
        })
        .finally(() => {
          setIsHolding(false);
        });
    }
  }, [isOpen, selectedSlot, selectedDate, doctor]);

  // Countdown timer for 10-minute hold
  useEffect(() => {
    if (!holdExpiresAt) return;
    const interval = setInterval(() => {
      const now = new Date().getTime();
      const diffSecs = Math.max(0, Math.floor((holdExpiresAt.getTime() - now) / 1000));
      setSecondsRemaining(diffSecs);
      if (diffSecs === 0) {
        setError('Your 10-minute temporary reservation has expired. Please select a slot again.');
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [holdExpiresAt]);

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptoms.trim() || symptoms.length < 5) {
      setError('Please describe your symptoms in at least 5 characters.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await api.post('/appointments', {
        doctorId: doctor.id,
        appointmentDate: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        symptoms: symptoms.trim(),
        holdId: holdId || undefined,
      });

      if (res.data.success) {
        onBookingSuccess();
        onClose();
      }
    } catch (err: any) {
      setError(err.customMessage || 'Failed to book appointment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Complete Appointment Booking">
      <div className="space-y-4">
        {/* Slot Summary Card */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
          <div>
            <h4 className="font-bold text-slate-800">{doctor.name}</h4>
            <p className="text-xs text-slate-500">{doctor.specialization}</p>
          </div>
          <div className="text-right">
            <div className="text-xs font-bold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-200">
              📅 {selectedDate}
            </div>
            <div className="text-xs font-medium text-slate-600 mt-1">
              ⏰ {selectedSlot.startTime} - {selectedSlot.endTime}
            </div>
          </div>
        </div>

        {/* 10-Minute Hold Status Banner */}
        {isHolding ? (
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs flex items-center gap-2">
            <Clock className="w-4 h-4 animate-spin" /> Securing temporary 10-minute hold on this slot...
          </div>
        ) : holdId && secondsRemaining > 0 ? (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Slot reserved exclusively for you
            </div>
            <span className="font-mono font-bold text-xs bg-emerald-100 px-2 py-0.5 rounded-md text-emerald-900">
              ⏱ {formatTimer(secondsRemaining)}
            </span>
          </div>
        ) : null}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Symptoms Form */}
        <form onSubmit={handleConfirmBooking} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
              <span>Patient Symptoms & Concerns</span>
              <span className="text-[10px] text-brand-600 font-semibold normal-case flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Pre-visit AI triage prepared for doctor
              </span>
            </label>
            <textarea
              rows={4}
              required
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="Describe your current symptoms, how long you've experienced them, and any specific questions you have for the physician..."
              className="w-full p-3 rounded-xl border border-slate-200 bg-white/90 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none text-sm leading-relaxed"
            />
            <p className="text-[11px] text-slate-400 text-right">
              {symptoms.length} characters (minimum 5)
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || secondsRemaining === 0 || symptoms.length < 5}
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-md shadow-brand-500/25 transition-all"
            >
              {isSubmitting ? 'Confirming...' : 'Confirm Appointment'}
              <CheckCircle2 className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
