import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { DoctorSearchPage } from './pages/patient/DoctorSearchPage';
import { MyAppointmentsPage } from './pages/patient/MyAppointmentsPage';
import DoctorDashboardPage from './pages/doctor/DoctorDashboardPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { Role } from './types';
import { useTheme } from './context/ThemeContext';

// Protected Route Guard
const ProtectedRoute: React.FC<{ children: React.ReactNode; allowedRoles?: Role[] }> = ({
  children,
  allowedRoles,
}) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="p-12 text-center text-slate-500 font-medium">Verifying credentials...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

// Root Switcher based on User Role
const HomeRedirect: React.FC = () => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="p-12 text-center text-slate-500 font-medium">Loading portal...</div>;
  }

  if (!user) {
    return <DoctorSearchPage />;
  }

  if (user.role === 'PATIENT') {
    return <DoctorSearchPage />;
  } else if (user.role === 'DOCTOR') {
    return <Navigate to="/doctor/dashboard" replace />;
  } else if (user.role === 'ADMIN') {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return <DoctorSearchPage />;
};

export default function App() {
  const { theme } = useTheme();

  return (
    <AuthProvider>
      <BrowserRouter>
        <div className={`min-h-screen flex flex-col font-sans ${theme === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-gradient-to-br from-slate-50 via-sky-50/50 to-blue-50/30'}`}>
          <Navbar />
          <main className="flex-1">
            <Routes>
              {/* Public / Landing */}
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Patient Portal Routes */}
              <Route path="/patient/doctors" element={<DoctorSearchPage />} />
              <Route
                path="/patient/appointments"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT']}>
                    <MyAppointmentsPage />
                  </ProtectedRoute>
                }
              />

              {/* Doctor Portal Routes */}
              <Route
                path="/doctor/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['DOCTOR']}>
                    <DoctorDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Portal Routes */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
