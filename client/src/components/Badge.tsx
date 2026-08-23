import React from 'react';
import { AppointmentStatus, UrgencyLevel } from '../types';

interface BadgeProps {
  status?: AppointmentStatus | string;
  urgency?: UrgencyLevel | string;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ status, urgency, className = '' }) => {
  if (urgency) {
    switch (urgency.toUpperCase()) {
      case 'HIGH':
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200 ${className}`}>
            🔴 High Urgency
          </span>
        );
      case 'MEDIUM':
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 ${className}`}>
            🟡 Medium Urgency
          </span>
        );
      case 'LOW':
      default:
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 ${className}`}>
            🟢 Low Urgency
          </span>
        );
    }
  }

  if (status) {
    switch (status.toUpperCase()) {
      case 'BOOKED':
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 border border-sky-200 ${className}`}>
            Confirmed
          </span>
        );
      case 'COMPLETED':
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 ${className}`}>
            Completed
          </span>
        );
      case 'CANCELLED':
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200 ${className}`}>
            Cancelled
          </span>
        );
      case 'HELD':
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200 ${className}`}>
            Hold Pending
          </span>
        );
      default:
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 ${className}`}>
            {status}
          </span>
        );
    }
  }

  return null;
};
