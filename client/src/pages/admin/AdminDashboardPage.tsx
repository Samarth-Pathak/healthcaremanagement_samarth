import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, CalendarDays, Users, Stethoscope, Plus, CalendarPlus } from 'lucide-react';
import { api } from '../../services/api';
import type { DoctorProfile } from '../../types';

interface AdminStats {
  totalDoctors: number;
  totalPatients: number;
  totalAppointments: number;
}

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [doctorForm, setDoctorForm] = useState({ email: '', password: '', name: '', specialization: '', bio: '' });
  const [leaveForm, setLeaveForm] = useState({ doctorId: '', leaveDate: '', reason: '' });
  const [message, setMessage] = useState<string | null>(null);
  const { data, isLoading, isError } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const response = await api.get('/admin/stats');
      return response.data.data;
    },
  });

  const { data: doctors = [] } = useQuery<DoctorProfile[]>({
    queryKey: ['admin-doctors'],
    queryFn: async () => (await api.get('/doctors')).data.data.doctors,
  });

  const createDoctor = useMutation({
    mutationFn: async () => api.post('/admin/doctors', {
      ...doctorForm,
      slotDurationMinutes: 30,
      workingHours: [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, startTime: '09:00', endTime: '17:00' })),
    }),
    onSuccess: () => {
      setDoctorForm({ email: '', password: '', name: '', specialization: '', bio: '' });
      setMessage('Doctor created successfully.');
      queryClient.invalidateQueries({ queryKey: ['admin-doctors'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (error: any) => setMessage(error.customMessage || 'Unable to create doctor.'),
  });

  const scheduleLeave = useMutation({
    mutationFn: async () => api.post(`/admin/doctors/${leaveForm.doctorId}/leave`, {
      leaveDate: leaveForm.leaveDate,
      reason: leaveForm.reason || undefined,
    }),
    onSuccess: (response) => {
      setMessage(`${response.data.data.affectedAppointmentsCancelled ?? 0} affected appointment(s) cancelled.`);
      setLeaveForm({ doctorId: '', leaveDate: '', reason: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (error: any) => setMessage(error.customMessage || 'Unable to schedule leave.'),
  });

  const stats = [
    { label: 'Doctors', value: data?.totalDoctors ?? 0, icon: Stethoscope },
    { label: 'Patients', value: data?.totalPatients ?? 0, icon: Users },
    { label: 'Appointments', value: data?.totalAppointments ?? 0, icon: CalendarDays },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <header>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-sm">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Admin Dashboard</h1>
            <p className="text-sm text-slate-500 mt-1">Monitor the HealthMonitor appointment system.</p>
          </div>
        </div>
      </header>

      {isError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Unable to load administrative statistics.
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3" aria-label="System statistics">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <Icon className="w-5 h-5 text-emerald-600" aria-hidden="true" />
            <p className="mt-4 text-3xl font-black text-slate-800">
              {isLoading ? '-' : value}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-500">{label}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-800">Administration tools</h2>
        {message && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{message}</p>}

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(event) => { event.preventDefault(); createDoctor.mutate(); }}
          >
            <h3 className="flex items-center gap-2 font-bold text-slate-800"><Plus className="h-4 w-4 text-emerald-600" /> Create doctor</h3>
            {(['name', 'email', 'password', 'specialization', 'bio'] as const).map((field) => (
              <input
                key={field}
                required={field !== 'bio'}
                type={field === 'password' ? 'password' : 'text'}
                placeholder={field === 'bio' ? 'Bio (optional)' : field[0].toUpperCase() + field.slice(1)}
                value={doctorForm[field]}
                onChange={(event) => setDoctorForm((current) => ({ ...current, [field]: event.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            ))}
            <button disabled={createDoctor.isPending} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {createDoctor.isPending ? 'Creating...' : 'Create doctor'}
            </button>
          </form>

          <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(event) => { event.preventDefault(); scheduleLeave.mutate(); }}
          >
            <h3 className="flex items-center gap-2 font-bold text-slate-800"><CalendarPlus className="h-4 w-4 text-emerald-600" /> Schedule doctor leave</h3>
            <select required value={leaveForm.doctorId} onChange={(event) => setLeaveForm((current) => ({ ...current, doctorId: event.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="">Select a doctor</option>
              {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
            </select>
            <input required type="date" value={leaveForm.leaveDate} onChange={(event) => setLeaveForm((current) => ({ ...current, leaveDate: event.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <input placeholder="Reason (optional)" value={leaveForm.reason} onChange={(event) => setLeaveForm((current) => ({ ...current, reason: event.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <button disabled={scheduleLeave.isPending} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {scheduleLeave.isPending ? 'Scheduling...' : 'Schedule leave'}
            </button>
          </form>
        </div>

        <div className="mt-6 space-y-2">
          <h3 className="font-bold text-slate-800">Doctors</h3>
          {doctors.map((doctor) => <div key={doctor.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"><span className="font-semibold text-slate-700">{doctor.name}</span><span className="text-slate-500">{doctor.specialization}</span></div>)}
        </div>
      </section>
    </div>
  );
};
