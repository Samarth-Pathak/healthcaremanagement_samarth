import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, isToday, isFuture, isPast, parseISO } from 'date-fns';
import {
  Calendar,
  Clock,
  User,
  Stethoscope,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Activity,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/api';
import ConsultationRoomModal from '../../components/doctor/ConsultationRoomModal';
import type { Appointment } from '../../types/appointment';

type TabFilter = 'today' | 'upcoming' | 'completed';

const URGENCY_COLORS: Record<string, string> = {
  CRITICAL: 'text-red-400 bg-red-900/30 border border-red-700/50',
  HIGH: 'text-orange-400 bg-orange-900/30 border border-orange-700/50',
  MEDIUM: 'text-yellow-400 bg-yellow-900/30 border border-yellow-700/50',
  LOW: 'text-emerald-400 bg-emerald-900/30 border border-emerald-700/50',
};

const STATUS_PILLS: Record<string, string> = {
  BOOKED: 'bg-blue-500/20 text-blue-300 border border-blue-500/30',
  COMPLETED: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
  CANCELLED: 'bg-zinc-600/30 text-zinc-400 border border-zinc-600/30',
};

export default function DoctorDashboardPage() {
  const [activeTab, setActiveTab] = useState<TabFilter>('today');
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);

  const { data: appointments = [], isLoading } = useQuery<Appointment[]>({
    queryKey: ['doctor-appointments'],
    queryFn: () => api.get('/appointments').then((r) => r.data.data.appointments),
    refetchInterval: 30_000,
  });

  const todayAppts = appointments.filter((a) =>
    a.status === 'BOOKED' && isToday(parseISO(a.appointmentDate as string))
  );
  const upcomingAppts = appointments.filter(
    (a) => a.status === 'BOOKED' && isFuture(parseISO(a.appointmentDate as string)) && !isToday(parseISO(a.appointmentDate as string))
  );
  const completedAppts = appointments.filter((a) => a.status === 'COMPLETED');

  const filtered = {
    today: todayAppts,
    upcoming: upcomingAppts,
    completed: completedAppts,
  }[activeTab];

  const tabs: { id: TabFilter; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'today', label: "Today's Schedule", count: todayAppts.length, icon: <Clock size={15} /> },
    { id: 'upcoming', label: 'Upcoming', count: upcomingAppts.length, icon: <Calendar size={15} /> },
    { id: 'completed', label: 'Completed', count: completedAppts.length, icon: <CheckCircle2 size={15} /> },
  ];

  return (
    <div className="min-h-screen bg-[#0d0f14] text-white">
      {/* Header */}
      <div className="border-b border-white/5 bg-[#0d0f14]/80 backdrop-blur-xl sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
            <Stethoscope size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-white">Doctor Portal</h1>
            <p className="text-xs text-zinc-500">Consultation Dashboard</p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: "Today's Patients", value: todayAppts.length, icon: <User size={18} />, color: 'from-cyan-500/20 to-blue-600/10' },
            { label: 'Upcoming', value: upcomingAppts.length, icon: <Calendar size={18} />, color: 'from-violet-500/20 to-purple-600/10' },
            { label: 'Completed', value: completedAppts.length, icon: <CheckCircle2 size={18} />, color: 'from-emerald-500/20 to-teal-600/10' },
            {
              label: 'Urgent Today',
              value: todayAppts.filter((a) => a.preVisitSummary?.urgency === 'CRITICAL' || a.preVisitSummary?.urgency === 'HIGH').length,
              icon: <AlertTriangle size={18} />,
              color: 'from-red-500/20 to-orange-600/10',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-2xl border border-white/5 bg-gradient-to-br ${stat.color} p-5`}
            >
              <div className="text-zinc-400 mb-2">{stat.icon}</div>
              <div className="text-3xl font-bold text-white">{stat.value}</div>
              <div className="text-xs text-zinc-500 mt-1">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-white/5 rounded-xl p-1 w-fit">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                activeTab === tab.id
                  ? 'bg-white/10 text-white shadow-lg'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {tab.icon}
              {tab.label}
              <span
                className={`ml-1 px-1.5 py-0.5 rounded-full text-xs ${
                  activeTab === tab.id ? 'bg-cyan-500/20 text-cyan-400' : 'bg-white/5 text-zinc-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Appointment List */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin text-cyan-400" size={32} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-zinc-500">
            <ClipboardList size={40} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">No appointments in this category.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((appt) => (
              <AppointmentCard
                key={appt.id}
                appointment={appt}
                onOpen={() => setSelectedAppointment(appt)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Consultation Room Modal */}
      {selectedAppointment && (
        <ConsultationRoomModal
          appointment={selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          onCompleted={() => {
            setSelectedAppointment(null);
          }}
        />
      )}
    </div>
  );
}

function AppointmentCard({
  appointment: appt,
  onOpen,
}: {
  appointment: Appointment;
  onOpen: () => void;
}) {
  const urgency = appt.preVisitSummary?.urgency;
  const isCompletable = appt.status === 'BOOKED';

  return (
    <div
      className="group rounded-2xl border border-white/5 bg-white/[0.03] hover:bg-white/[0.055] hover:border-white/10 transition-all duration-200 p-5 flex items-center gap-5 cursor-pointer"
      onClick={onOpen}
    >
      {/* Time block */}
      <div className="flex-shrink-0 w-20 text-center">
        <div className="text-lg font-bold text-white">{appt.startTime}</div>
        <div className="text-xs text-zinc-500">{appt.endTime}</div>
      </div>

      {/* Divider */}
      <div className="h-12 w-px bg-white/10" />

      {/* Patient info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-cyan-500/30 to-blue-600/30 flex items-center justify-center text-xs font-semibold text-cyan-300">
            {appt.patient?.user?.name?.[0] ?? 'P'}
          </div>
          <span className="font-medium text-white truncate">{appt.patient?.user?.name ?? 'Unknown Patient'}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_PILLS[appt.status] ?? 'bg-zinc-700/30 text-zinc-400'}`}>
            {appt.status}
          </span>
        </div>
        <p className="text-xs text-zinc-500 truncate">
          {appt.preVisitSummary?.chiefComplaint ?? appt.symptoms?.symptoms?.slice(0, 60) ?? 'No symptoms submitted'}
        </p>
      </div>

      {/* Urgency badge */}
      {urgency && (
        <div className={`flex-shrink-0 text-xs font-semibold px-3 py-1 rounded-full ${URGENCY_COLORS[urgency]}`}>
          {urgency}
        </div>
      )}

      {/* AI indicator */}
      {appt.preVisitSummary?.status === 'COMPLETED' && (
        <div className="flex-shrink-0" title="AI Pre-visit Summary Ready">
          <Activity size={16} className="text-cyan-400" aria-label="AI Pre-visit Summary Ready" />
        </div>
      )}

      {/* Action */}
      <button
        className={`flex-shrink-0 flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
          isCompletable
            ? 'bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20'
            : 'bg-white/5 text-zinc-500 hover:bg-white/10'
        }`}
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      >
        {isCompletable ? 'Start Consult' : 'View Details'}
        <ChevronRight size={14} />
      </button>
    </div>
  );
}
