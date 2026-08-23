import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { DoctorProfile, AvailabilityData, GeneratedSlot } from '../../types';
import { BookingModal } from './BookingModal';
import { Search, Calendar as CalendarIcon, Clock, Stethoscope, User, AlertTriangle, Sparkles, CheckCircle } from 'lucide-react';
import { format, addDays } from 'date-fns';

export const DoctorSearchPage: React.FC = () => {
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [selectedSpecialization, setSelectedSpecialization] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  // Selected date for slot generation (YYYY-MM-DD)
  const [selectedDate, setSelectedDate] = useState<string>(format(addDays(new Date(), 1), 'yyyy-MM-dd'));

  // Availability map keyed by doctorId
  const [availabilityMap, setAvailabilityMap] = useState<Record<string, AvailabilityData>>({});
  const [loadingAvailability, setLoadingAvailability] = useState<Record<string, boolean>>({});

  // Active modal state
  const [selectedDoctorForBooking, setSelectedDoctorForBooking] = useState<DoctorProfile | null>(null);
  const [selectedSlotForBooking, setSelectedSlotForBooking] = useState<GeneratedSlot | null>(null);
  const [bookingSuccessBanner, setBookingSuccessBanner] = useState<boolean>(false);

  // Fetch specializations & doctors
  useEffect(() => {
    api.get('/doctors/specializations')
      .then((res) => {
        if (res.data.success) {
          setSpecializations(res.data.data.specializations);
        }
      })
      .catch(() => {});

    fetchDoctors();
  }, [selectedSpecialization]);

  const fetchDoctors = () => {
    setLoading(true);
    const query = selectedSpecialization !== 'ALL' ? `?specialization=${selectedSpecialization}` : '';
    api.get(`/doctors${query}`)
      .then((res) => {
        if (res.data.success) {
          setDoctors(res.data.data.doctors);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  // Fetch slot availability whenever doctor list or selected date changes
  useEffect(() => {
    doctors.forEach((doc) => {
      setLoadingAvailability((prev) => ({ ...prev, [doc.id]: true }));
      api.get(`/doctors/${doc.id}/availability?date=${selectedDate}`)
        .then((res) => {
          if (res.data.success) {
            setAvailabilityMap((prev) => ({ ...prev, [doc.id]: res.data.data }));
          }
        })
        .catch(() => {})
        .finally(() => {
          setLoadingAvailability((prev) => ({ ...prev, [doc.id]: false }));
        });
    });
  }, [doctors, selectedDate]);

  const handleSlotClick = (doctor: DoctorProfile, slot: GeneratedSlot) => {
    if (!slot.available) return;
    setSelectedDoctorForBooking(doctor);
    setSelectedSlotForBooking(slot);
  };

  const handleBookingSuccess = () => {
    setBookingSuccessBanner(true);
    // Refresh availability for current date
    if (selectedDoctorForBooking) {
      api.get(`/doctors/${selectedDoctorForBooking.id}/availability?date=${selectedDate}`).then((res) => {
        if (res.data.success) {
          setAvailabilityMap((prev) => ({ ...prev, [selectedDoctorForBooking.id]: res.data.data }));
        }
      });
    }
  };

  const filteredDoctors = doctors.filter((doc) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      doc.name.toLowerCase().includes(q) ||
      doc.specialization.toLowerCase().includes(q) ||
      (doc.bio && doc.bio.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Success Notification Banner */}
      {bookingSuccessBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-bold">Appointment Successfully Booked!</p>
              <p className="text-xs text-emerald-700">
                A confirmation has been saved and your pre-visit AI summary is being prepared for the doctor.
              </p>
            </div>
          </div>
          <button
            onClick={() => setBookingSuccessBanner(false)}
            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-200/60 hover:bg-emerald-200 text-emerald-900 transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header & Search / Filters Bar */}
      <div className="glass-card rounded-2xl p-6 shadow-sm border border-slate-200/80 space-y-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Find Healthcare Specialists</h2>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Select a date, browse verified physicians, and pick an available 30-min consultation window.
            </p>
          </div>

          {/* Date Picker Control */}
          <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm">
            <CalendarIcon className="w-4 h-4 text-brand-600" />
            <span className="text-xs font-bold text-slate-700">Date:</span>
            <input
              type="date"
              value={selectedDate}
              min={format(new Date(), 'yyyy-MM-dd')}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs font-semibold text-slate-800 outline-none bg-transparent cursor-pointer"
            />
          </div>
        </div>

        {/* Search & Specialization Filters */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by physician name, clinical focus, or medical symptoms..."
              className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white/90 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none text-sm transition-all shadow-sm"
            />
          </div>

          {/* Specialization Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-semibold">
            <button
              onClick={() => setSelectedSpecialization('ALL')}
              className={`px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                selectedSpecialization === 'ALL'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              All Specialties
            </button>
            {specializations.map((spec) => (
              <button
                key={spec}
                onClick={() => setSelectedSpecialization(spec)}
                className={`px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                  selectedSpecialization === spec
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {spec}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Doctors List */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 font-medium">Loading specialists...</div>
      ) : filteredDoctors.length === 0 ? (
        <div className="p-12 glass-card rounded-2xl text-center space-y-2">
          <p className="text-base font-bold text-slate-700">No doctors matched your criteria.</p>
          <p className="text-xs text-slate-500">Try changing the specialization filter or search keyword.</p>
        </div>
      ) : (
        <div className="grid gap-6">
          {filteredDoctors.map((doc) => {
            const avail = availabilityMap[doc.id];
            const isAvailLoading = loadingAvailability[doc.id];

            return (
              <div
                key={doc.id}
                className="glass-card rounded-2xl p-6 shadow-sm border border-slate-200/80 hover:shadow-md transition-all space-y-5"
              >
                {/* Doctor Bio Row */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-sky-400 text-white flex items-center justify-center font-bold text-lg shadow-md">
                      {doc.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">{doc.name}</h3>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
                          {doc.specialization}
                        </span>
                        <span className="text-xs text-slate-400">•</span>
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {doc.slotDurationMinutes} min consultations
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                    Working Schedule:{' '}
                    <span className="font-semibold text-slate-700">
                      {doc.workingHours && doc.workingHours.length > 0
                        ? `${doc.workingHours[0].startTime} - ${doc.workingHours[0].endTime} (Mon-Fri)`
                        : 'Custom Hours'}
                    </span>
                  </div>
                </div>

                {doc.bio && (
                  <p className="text-xs text-slate-600 leading-relaxed max-w-4xl">
                    {doc.bio}
                  </p>
                )}

                {/* Available Slots Section */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-brand-600" />
                      Available Slots for {selectedDate}
                    </h4>
                    {avail && !avail.isDoctorOnLeave && (
                      <span className="text-xs font-medium text-slate-500">
                        <strong className="text-brand-600">{avail.availableSlotsCount}</strong> of {avail.totalSlots} slots open
                      </span>
                    )}
                  </div>

                  {isAvailLoading ? (
                    <div className="p-4 text-xs text-slate-400 font-medium">Calculating available slots...</div>
                  ) : avail?.isDoctorOnLeave ? (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        <strong>Doctor on Scheduled Leave:</strong> {avail.leaveReason}
                      </span>
                    </div>
                  ) : avail?.slots.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 text-xs font-medium">
                      No working hours scheduled on this day of the week.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                      {avail?.slots.map((slot) => (
                        <button
                          key={slot.startTime}
                          disabled={!slot.available}
                          onClick={() => handleSlotClick(doc, slot)}
                          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all border text-center ${
                            slot.available
                              ? 'bg-white hover:bg-brand-600 hover:text-white text-brand-700 border-brand-200 hover:border-brand-600 hover:shadow-md cursor-pointer'
                              : slot.reason === 'HELD'
                              ? 'bg-purple-50 text-purple-400 border-purple-100 cursor-not-allowed'
                              : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          }`}
                          title={
                            slot.available
                              ? 'Click to reserve 10-minute hold & book'
                              : slot.reason === 'HELD'
                              ? 'Temporarily held by another patient'
                              : 'Already booked'
                          }
                        >
                          <div>{slot.startTime}</div>
                          <div className="text-[10px] font-normal opacity-80">
                            {slot.available ? 'Open' : slot.reason === 'HELD' ? 'Held' : 'Booked'}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Booking Modal */}
      {selectedDoctorForBooking && selectedSlotForBooking && (
        <BookingModal
          isOpen={!!selectedDoctorForBooking}
          onClose={() => {
            setSelectedDoctorForBooking(null);
            setSelectedSlotForBooking(null);
          }}
          doctor={selectedDoctorForBooking}
          selectedDate={selectedDate}
          selectedSlot={selectedSlotForBooking}
          onBookingSuccess={handleBookingSuccess}
        />
      )}
    </div>
  );
};
