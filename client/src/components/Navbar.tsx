import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Activity, LogOut, Moon, Sun, CalendarDays } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [calendarStatus, setCalendarStatus] = useState<{ configured: boolean; connected: boolean } | null>(null);
  const [calendarMessage, setCalendarMessage] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isActive = (path: string) => location.pathname === path;

  useEffect(() => {
    if (user?.role !== 'PATIENT' && user?.role !== 'DOCTOR') {
      setCalendarStatus(null);
      return;
    }
    api.get('/calendar/status').then((response) => setCalendarStatus(response.data.data)).catch(() => setCalendarStatus(null));
  }, [user]);

  const connectCalendar = () => {
    if (!calendarStatus?.configured) {
      setCalendarMessage('Add real Google OAuth credentials to server/.env before connecting a calendar.');
      return;
    }
    window.location.assign('/api/calendar/connect');
  };

  return (
    <nav className="sticky top-0 z-40 glass-card border-b border-slate-200/80 px-6 py-3.5 shadow-sm">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand Logo */}
        <Link to="/" className="flex items-center gap-3 group">
          <div className="p-2 bg-gradient-to-tr from-brand-600 to-sky-400 text-white rounded-xl shadow-md group-hover:scale-105 transition-transform">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-bold bg-gradient-to-r from-brand-700 to-sky-600 bg-clip-text text-transparent">
              HealthMonitor
            </span>
            <span className="hidden md:inline-block ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-medium border border-slate-200">
              Healthcare Suite
            </span>
          </div>
        </Link>

        {/* Center Nav Links (Role-specific) */}
        <div className="flex items-center gap-1 md:gap-3">
          {user?.role === 'PATIENT' && (
            <>
              <Link
                to="/patient/doctors"
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive('/patient/doctors')
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Find Specialists
              </Link>
              <Link
                to="/patient/appointments"
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive('/patient/appointments')
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                My Appointments
              </Link>
            </>
          )}

          {user?.role === 'DOCTOR' && (
            <>
              <Link
                to="/doctor/dashboard"
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive('/doctor/dashboard')
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Consultation Queue
              </Link>
            </>
          )}

          {(user?.role === 'PATIENT' || user?.role === 'DOCTOR') && (
            <>
            <button onClick={connectCalendar} className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all" title={calendarMessage || 'Connect Google Calendar'}>
              <CalendarDays className="w-4 h-4" />
              {calendarStatus?.connected ? 'Calendar Connected' : calendarStatus?.configured === false ? 'Calendar Setup Needed' : 'Connect Calendar'}
            </button>
            {calendarMessage && <span className="max-w-56 text-xs text-amber-700 dark:text-amber-300" role="status">{calendarMessage}</span>}
            </>
          )}

          {user?.role === 'ADMIN' && (
            <>
              <Link
                to="/admin/dashboard"
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive('/admin/dashboard')
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Admin Management
              </Link>
            </>
          )}
        </div>

        {/* Right User & Action Bar */}
        <div className="flex items-center gap-3">
          <button onClick={toggleTheme} className="p-2 rounded-xl text-slate-500 hover:text-brand-600 hover:bg-slate-100 transition-colors" title={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}>
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {user ? (
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-800">
                  {user.patientProfile?.name || user.doctorProfile?.name || user.email}
                </p>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                  {user.role}
                </span>
              </div>

              <button
                onClick={handleLogout}
                className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                title="Log out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="px-4 py-1.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="px-4 py-1.5 rounded-xl text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 shadow-sm transition-colors"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};
