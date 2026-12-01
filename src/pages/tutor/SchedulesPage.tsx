import React, { useState } from 'react';
import { useAppStore } from '../../lib/store';
import { Schedule, AttendanceStatus, TutorAvailabilitySlot } from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Calendar,
  Clock,
  MapPin,
  Plus,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  CalendarCheck,
  CalendarClock,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const DAY_LABELS: Record<number, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  0: 'Minggu',
};
const ORDERED_DAYS: Array<0 | 1 | 2 | 3 | 4 | 5 | 6> = [1, 2, 3, 4, 5, 6, 0];

export const SchedulesPage: React.FC = () => {
  const store = useAppStore();
  const navigate = useNavigate();

  const myStudents = store.getTutorStudents();
  const schedules = store.getTutorSchedules();
  const programs = store.programs;
  const availabilitySlots = store.getTutorAvailability(undefined, true);
  const pendingReschedules = schedules.filter((s) => s.reschedule_request?.status === 'pending');

  const [activeTab, setActiveTab] = useState<'schedules' | 'availability'>('schedules');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(null);

  // Reschedule Response Modal State
  const [rescheduleModalTarget, setRescheduleModalTarget] = useState<{
    schedule: Schedule;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [tutorRescheduleNote, setTutorRescheduleNote] = useState('');

  // Tutor Availability Modal State
  const [isAvailabilityModalOpen, setIsAvailabilityModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TutorAvailabilitySlot | null>(null);
  const [slotDay, setSlotDay] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(1);
  const [slotStart, setSlotStart] = useState('14:00');
  const [slotEnd, setSlotEnd] = useState('17:00');
  const [slotNote, setSlotNote] = useState('');
  const [slotError, setSlotError] = useState('');

  // Form states
  const [studentId, setStudentId] = useState(myStudents[0]?.id || '');
  const [programId, setProgramId] = useState(programs[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('15:00');
  const [location, setLocation] = useState('Rumah Siswa');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Attendance Form
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');
  const [attNotes, setAttNotes] = useState('');

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!studentId || !date || !startTime || !endTime) {
      setFormError('Mohon lengkapi semua field yang diperlukan.');
      return;
    }

    const startDateTime = `${date}T${startTime}:00+07:00`;
    const endDateTime = `${date}T${endTime}:00+07:00`;

    if (new Date(endDateTime).getTime() <= new Date(startDateTime).getTime()) {
      setFormError('Waktu selesai harus lebih lambat daripada waktu mulai.');
      return;
    }

    // Conflict check for tutor schedule
    const hasConflict = schedules.some((s) => {
      if (s.status === 'cancelled') return false;
      const sStart = new Date(s.start_at).getTime();
      const sEnd = new Date(s.end_at).getTime();
      const newStart = new Date(startDateTime).getTime();
      const newEnd = new Date(endDateTime).getTime();
      return (newStart >= sStart && newStart < sEnd) || (newEnd > sStart && newEnd <= sEnd);
    });

    if (hasConflict) {
      setFormError('Peringatan: Terdapat bentrok dengan jadwal les lain pada rentang jam tersebut!');
      return;
    }

    store.createSchedule({
      student_id: studentId,
      program_id: programId,
      start_at: startDateTime,
      end_at: endDateTime,
      location: location.trim(),
      notes: notes.trim(),
    });

    setIsAddModalOpen(false);
    showToast('Jadwal les baru berhasil dibuat.');
  };

  const handleOpenAttendance = (sch: Schedule) => {
    setSelectedSchedule(sch);
    setAttStatus('present');
    setAttNotes('');
    setIsAttendanceModalOpen(true);
  };

  const handleSaveAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule) return;

    store.recordAttendance({
      schedule_id: selectedSchedule.id,
      student_id: selectedSchedule.student_id,
      status: attStatus,
      notes: attNotes.trim() || undefined,
      date: selectedSchedule.start_at.split('T')[0],
    });

    setIsAttendanceModalOpen(false);
    showToast('Kehadiran siswa berhasil dicatat dan jadwal ditandai selesai.');
  };

  const handleConfirmRescheduleDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleModalTarget) return;
    const res = store.respondRescheduleRequest(
      rescheduleModalTarget.schedule.id,
      rescheduleModalTarget.decision,
      tutorRescheduleNote
    );
    setRescheduleModalTarget(null);
    setTutorRescheduleNote('');
    showToast(res.message);
  };

  const handleOpenAddSlot = () => {
    setEditingSlot(null);
    setSlotDay(1);
    setSlotStart('14:00');
    setSlotEnd('17:00');
    setSlotNote('');
    setSlotError('');
    setIsAvailabilityModalOpen(true);
  };

  const handleOpenEditSlot = (slot: TutorAvailabilitySlot) => {
    setEditingSlot(slot);
    setSlotDay(slot.day_of_week);
    setSlotStart(slot.start_time);
    setSlotEnd(slot.end_time);
    setSlotNote(slot.note || '');
    setSlotError('');
    setIsAvailabilityModalOpen(true);
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setSlotError('');
    const res = store.saveTutorAvailabilitySlot({
      id: editingSlot?.id,
      day_of_week: slotDay,
      start_time: slotStart,
      end_time: slotEnd,
      note: slotNote,
      is_active: editingSlot ? editingSlot.is_active : true,
    });
    if (res.success) {
      setIsAvailabilityModalOpen(false);
      showToast(res.message);
    } else {
      setSlotError(res.message);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-xl shadow-lg bg-sageGreen border border-sageGreen-300 text-deepSage flex items-center gap-2 animate-in slide-in-from-top-5">
          <CheckCircle2 className="w-5 h-5 text-deepSage shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slateGray-200 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1 text-xs">
            <span className="font-bold uppercase tracking-wider text-navyInk-700">Bougenville Course</span>
            <span className="text-slateGray-300">•</span>
            <span className="text-slateGray-500">Agenda Pembelajaran</span>
          </div>
          <h1 className="text-2xl font-bold text-navyInk-700 tracking-tight">
            Jadwal Les & Kehadiran Siswa
          </h1>
          <p className="text-xs text-slateGray-500 mt-0.5">
            Kelola agenda pertemuan bimbingan calistung dan catat presensi siswa secara real-time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeTab === 'schedules' ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setFormError('');
                setIsAddModalOpen(true);
              }}
            >
              Buat Jadwal Baru
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={handleOpenAddSlot}
            >
              Tambah Slot Kesediaan
            </Button>
          )}
        </div>
      </div>

      {/* Tabs: Jadwal Pertemuan vs Kesediaan Jadwal Tutor */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slateGray-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('schedules')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === 'schedules'
              ? 'bg-navyInk-700 text-white'
              : 'bg-white border border-slateGray-200 text-slateGray-600 hover:bg-slateGray-50'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Jadwal Pertemuan</span>
          {pendingReschedules.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-navyInk-900">
              {pendingReschedules.length} Reschedule
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('availability')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === 'availability'
              ? 'bg-navyInk-700 text-white'
              : 'bg-white border border-slateGray-200 text-slateGray-600 hover:bg-slateGray-50'
          }`}
        >
          <CalendarClock className="w-4 h-4" />
          <span>Kesediaan Jadwal Tutor ({availabilitySlots.filter((s) => s.is_active).length})</span>
        </button>
      </div>

      {activeTab === 'schedules' ? (
        <>
          {pendingReschedules.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2.5">
              <CalendarClock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Ada <strong>{pendingReschedules.length} pengajuan reschedule</strong> dari orang tua yang menunggu persetujuan Anda.
              </span>
            </div>
          )}

          {/* Schedules List */}
          {schedules.length === 0 ? (
            <EmptyState
              title="Belum Ada Jadwal Les"
              description="Buat agenda pertemuan pertama dengan siswa Anda untuk memulai bimbingan belajar calistung."
              icon={<Calendar className="w-8 h-8 text-slateGray-400" />}
              actionText="Buat Jadwal Baru"
              onAction={() => setIsAddModalOpen(true)}
            />
          ) : (
            <div className="space-y-3">
              {schedules.map((sch) => {
                const startDate = new Date(sch.start_at);
                const endDate = new Date(sch.end_at);
                const isCompleted = sch.status === 'completed';
                const isCancelled = sch.status === 'cancelled';
                const req = sch.reschedule_request;

                return (
                  <div
                    key={sch.id}
                    className={`p-4 rounded-xl border border-slateGray-200 bg-white flex flex-col gap-3 transition-all ${
                      isCancelled
                        ? 'opacity-50 bg-slateGray-50'
                        : req?.status === 'pending'
                        ? 'border-amber-300 ring-1 ring-amber-200'
                        : isCompleted
                        ? 'border-sageGreen-300'
                        : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="p-2.5 rounded-lg bg-softBlue text-navyInk-700 flex flex-col items-center justify-center text-center w-14 shrink-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider">
                            {startDate.toLocaleDateString('id-ID', { month: 'short' })}
                          </span>
                          <span className="text-lg font-bold leading-none mt-0.5">
                            {startDate.getDate()}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-navyInk-700">
                              {sch.student?.full_name || 'Siswa'}
                            </span>
                            <Badge variant="blue" size="sm">
                              {sch.student?.education_level}
                            </Badge>
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                                isCompleted
                                  ? 'bg-sageGreen text-deepSage'
                                  : isCancelled
                                  ? 'bg-rose-50 text-rose-700'
                                  : sch.status === 'rescheduled'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-softBlue text-navyInk-700'
                              }`}
                            >
                              {isCompleted
                                ? 'Selesai'
                                : isCancelled
                                ? 'Dibatalkan'
                                : sch.status === 'rescheduled'
                                ? 'Dijadwalkan Ulang'
                                : 'Terjadwal'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slateGray-500 font-medium">
                            <span className="flex items-center gap-1 text-slateGray-700">
                              <Clock className="w-3.5 h-3.5 text-slateGray-400" />
                              {startDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} -{' '}
                              {endDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slateGray-400" />
                              {sch.location}
                            </span>
                          </div>

                          {sch.notes && <p className="text-[11px] text-slateGray-500 italic mt-0.5">{sch.notes}</p>}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                        {!isCompleted && !isCancelled && (
                          <>
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                              onClick={() => handleOpenAttendance(sch)}
                            >
                              Catat Kehadiran
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-rose-600 hover:bg-rose-50"
                              onClick={() => store.updateScheduleStatus(sch.id, 'cancelled')}
                            >
                              Batalkan
                            </Button>
                          </>
                        )}

                        {isCompleted && (
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<CalendarCheck className="w-3.5 h-3.5 text-deepSage" />}
                            onClick={() => navigate('/tutor/sessions')}
                          >
                            Buka Form Evaluasi
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Reschedule Request Banner */}
                    {req && (
                      <div
                        className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          req.status === 'pending'
                            ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                            : req.status === 'approved'
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            : 'bg-rose-50/70 border-rose-200 text-rose-900'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 font-bold">
                            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Pengajuan Reschedule oleh {req.requested_by_name}:{' '}
                              {req.status === 'pending'
                                ? 'Menunggu Persetujuan'
                                : req.status === 'approved'
                                ? 'Disetujui'
                                : 'Ditolak'}
                            </span>
                          </div>
                          <p className="text-[11px]">
                            Usulan waktu baru:{' '}
                            <strong>
                              {new Date(req.proposed_start_at).toLocaleDateString('id-ID', {
                                weekday: 'long',
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}{' '}
                              •{' '}
                              {new Date(req.proposed_start_at).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              -{' '}
                              {new Date(req.proposed_end_at).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </strong>
                          </p>
                          <p className="text-[11px] opacity-90">Alasan: &ldquo;{req.reason}&rdquo;</p>
                          {req.tutor_response && (
                            <p className="text-[11px] italic">Catatan Tutor: {req.tutor_response}</p>
                          )}
                        </div>

                        {req.status === 'pending' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon={<Check className="w-3.5 h-3.5" />}
                              onClick={() => {
                                setTutorRescheduleNote('');
                                setRescheduleModalTarget({ schedule: sch, decision: 'approved' });
                              }}
                            >
                              Setujui
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-rose-200 text-rose-600 hover:bg-rose-50"
                              leftIcon={<X className="w-3.5 h-3.5" />}
                              onClick={() => {
                                setTutorRescheduleNote('');
                                setRescheduleModalTarget({ schedule: sch, decision: 'rejected' });
                              }}
                            >
                              Tolak
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Availability Tab */
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-softBlue/40 border border-softBlue-200 text-xs text-navyInk-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-navyInk-800">Jadwal Kesediaan Mengajar Mingguan</p>
              <p className="text-[11px] text-slateGray-600 mt-0.5">
                Slot waktu aktif di bawah ini dapat dilihat oleh orang tua siswa sebagai acuan saat mengajukan reschedule jadwal les.
              </p>
            </div>
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={handleOpenAddSlot}>
              Tambah Slot
            </Button>
          </div>

          {availabilitySlots.length === 0 ? (
            <EmptyState
              title="Belum Ada Slot Kesediaan Tutor"
              description="Tambahkan hari dan jam mengajar yang tersedia agar orang tua mudah memilih waktu pengganti."
              icon={<CalendarClock className="w-8 h-8 text-slateGray-400" />}
              actionText="Tambah Slot Kesediaan"
              onAction={handleOpenAddSlot}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ORDERED_DAYS.map((day) => {
                const daySlots = availabilitySlots.filter((s) => s.day_of_week === day);
                if (daySlots.length === 0) return null;
                return (
                  <div key={day} className="p-4 rounded-xl border border-slateGray-200 bg-white space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slateGray-100 pb-2">
                      <span className="font-bold text-sm text-navyInk-700">{DAY_LABELS[day]}</span>
                      <Badge variant="blue" size="sm">
                        {daySlots.filter((s) => s.is_active).length} Slot Aktif
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      {daySlots.map((slot) => (
                        <div
                          key={slot.id}
                          className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                            slot.is_active
                              ? 'bg-slateGray-50 border-slateGray-200'
                              : 'bg-slateGray-50/50 border-slateGray-100 opacity-60'
                          }`}
                        >
                          <div>
                            <div className="font-bold text-navyInk-800 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-navyInk-600" />
                              <span>
                                {slot.start_time} - {slot.end_time} WIB
                              </span>
                            </div>
                            {slot.note && <p className="text-[11px] text-slateGray-500 mt-0.5">{slot.note}</p>}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                store.saveTutorAvailabilitySlot({
                                  id: slot.id,
                                  day_of_week: slot.day_of_week,
                                  start_time: slot.start_time,
                                  end_time: slot.end_time,
                                  note: slot.note,
                                  is_active: !slot.is_active,
                                })
                              }
                              className={`px-2 py-1 rounded text-[10px] font-bold border ${
                                slot.is_active
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : 'bg-white border-slateGray-200 text-slateGray-500'
                              }`}
                            >
                              {slot.is_active ? 'Aktif' : 'Nonaktif'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditSlot(slot)}
                              className="px-2 py-1 rounded text-[10px] font-semibold text-navyInk-700 hover:bg-softBlue"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => store.deleteTutorAvailabilitySlot(slot.id)}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50"
                              title="Hapus slot"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Buat Jadwal Baru */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Buat Jadwal Les Baru"
        description="Pilih siswa, waktu pertemuan, dan lokasi bimbingan."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateSchedule} className="space-y-3.5 text-xs">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-bold uppercase tracking-wider text-navyInk-700 text-[11px]">
              Pilih Siswa *
            </label>
            {myStudents.length === 0 ? (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
                <span>Belum ada siswa terdaftar.</span>
                <button
                  type="button"
                  onClick={() => navigate('/tutor/students')}
                  className="font-bold underline text-navyInk-700 hover:text-navyInk-900"
                >
                  Daftarkan Siswa
                </button>
              </div>
            ) : (
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-lg border border-slateGray-200 bg-white p-2 text-xs text-navyInk-800 focus:outline-none focus:ring-1 focus:ring-navyInk-600"
                required
              >
                {myStudents.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.full_name} ({stu.education_level})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1">
            <label className="block font-bold uppercase tracking-wider text-navyInk-700 text-[11px]">
              Program Belajar
            </label>
            <select
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              className="w-full rounded-lg border border-slateGray-200 bg-white p-2 text-xs text-navyInk-800 focus:outline-none focus:ring-1 focus:ring-navyInk-600"
            >
              {programs.map((prg) => (
                <option key={prg.id} value={prg.id}>
                  {prg.name}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Tanggal Les *"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Jam Mulai *"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
            <Input
              label="Jam Selesai *"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>

          <Input
            label="Lokasi Pembelajaran"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Contoh: Rumah Siswa / Ruang Belajar Bougenville"
          />

          <Input
            label="Catatan Pertemuan (Opsional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Materi yang akan disiapkan..."
          />

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slateGray-100">
            <Button variant="outline" size="sm" type="button" onClick={() => setIsAddModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Simpan Jadwal
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Input Presensi Kehadiran */}
      <Modal
        isOpen={isAttendanceModalOpen}
        onClose={() => setIsAttendanceModalOpen(false)}
        title="Catat Kehadiran Siswa"
        description={`Pertemuan untuk ${selectedSchedule?.student?.full_name}`}
        maxWidth="md"
      >
        <form onSubmit={handleSaveAttendance} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="block font-bold uppercase tracking-wider text-navyInk-700 text-[11px]">
              Status Presensi *
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { val: 'present', label: 'Hadir Belajar', color: 'bg-sageGreen text-deepSage border-sageGreen-300' },
                { val: 'permission', label: 'Izin', color: 'bg-softBlue text-navyInk-700 border-navyInk-200' },
                { val: 'sick', label: 'Sakit', color: 'bg-amber-50 text-amber-800 border-amber-300' },
                { val: 'absent', label: 'Alpa (Tanpa Kabar)', color: 'bg-rose-50 text-rose-800 border-rose-300' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setAttStatus(opt.val as any)}
                  className={`p-2.5 rounded-lg border text-xs font-bold text-center transition-all ${
                    attStatus === opt.val ? `${opt.color} ring-1 ring-navyInk-600` : 'border-slateGray-200 bg-white text-slateGray-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Catatan Presensi (Opsional)"
            placeholder="Contoh: Sangat tepat waktu dan antusias..."
            value={attNotes}
            onChange={(e) => setAttNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slateGray-100">
            <Button variant="outline" size="sm" type="button" onClick={() => setIsAttendanceModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Simpan Presensi
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Respons Pengajuan Reschedule */}
      <Modal
        isOpen={!!rescheduleModalTarget}
        onClose={() => setRescheduleModalTarget(null)}
        title={
          rescheduleModalTarget?.decision === 'approved'
            ? 'Setujui Pengajuan Reschedule'
            : 'Tolak Pengajuan Reschedule'
        }
        description={`Siswa: ${rescheduleModalTarget?.schedule.student?.full_name || '-'}`}
        maxWidth="md"
      >
        <form onSubmit={handleConfirmRescheduleDecision} className="space-y-4 text-xs">
          {rescheduleModalTarget?.schedule.reschedule_request && (
            <div className="p-3 rounded-lg bg-slateGray-50 border border-slateGray-200 space-y-1">
              <p className="font-bold text-navyInk-800">Usulan Jadwal Baru:</p>
              <p>
                {new Date(rescheduleModalTarget.schedule.reschedule_request.proposed_start_at).toLocaleDateString('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}{' '}
                (
                {new Date(rescheduleModalTarget.schedule.reschedule_request.proposed_start_at).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                -{' '}
                {new Date(rescheduleModalTarget.schedule.reschedule_request.proposed_end_at).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                )
              </p>
              <p className="text-slateGray-600">
                Alasan: &ldquo;{rescheduleModalTarget.schedule.reschedule_request.reason}&rdquo;
              </p>
            </div>
          )}

          <Input
            label="Catatan Balasan untuk Orang Tua (Opsional)"
            placeholder={
              rescheduleModalTarget?.decision === 'approved'
                ? 'Contoh: Baik Bunda, jadwal sudah disesuaikan.'
                : 'Contoh: Maaf Bunda, jam tersebut bentrok dengan jadwal siswa lain.'
            }
            value={tutorRescheduleNote}
            onChange={(e) => setTutorRescheduleNote(e.target.value)}
          />

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slateGray-100">
            <Button variant="outline" size="sm" type="button" onClick={() => setRescheduleModalTarget(null)}>
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit">
              {rescheduleModalTarget?.decision === 'approved' ? 'Konfirmasi Setujui' : 'Konfirmasi Tolak'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah / Edit Slot Kesediaan Tutor */}
      <Modal
        isOpen={isAvailabilityModalOpen}
        onClose={() => setIsAvailabilityModalOpen(false)}
        title={editingSlot ? 'Edit Slot Kesediaan Tutor' : 'Tambah Slot Kesediaan Tutor'}
        description="Tentukan hari dan rentang jam di mana Anda bersedia mengajar."
        maxWidth="md"
      >
        <form onSubmit={handleSaveSlot} className="space-y-4 text-xs">
          {slotError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{slotError}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-bold uppercase tracking-wider text-navyInk-700 text-[11px]">
              Hari *
            </label>
            <select
              value={slotDay}
              onChange={(e) => setSlotDay(Number(e.target.value) as 0 | 1 | 2 | 3 | 4 | 5 | 6)}
              className="w-full rounded-lg border border-slateGray-200 bg-white p-2 text-xs text-navyInk-800 focus:outline-none focus:ring-1 focus:ring-navyInk-600"
            >
              {ORDERED_DAYS.map((d) => (
                <option key={d} value={d}>
                  {DAY_LABELS[d]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Jam Mulai *"
              type="time"
              value={slotStart}
              onChange={(e) => setSlotStart(e.target.value)}
              required
            />
            <Input
              label="Jam Selesai *"
              type="time"
              value={slotEnd}
              onChange={(e) => setSlotEnd(e.target.value)}
              required
            />
          </div>

          <Input
            label="Catatan / Keterangan (Opsional)"
            placeholder="Contoh: Khusus area Bekasi Timur / Online & Tatap Muka"
            value={slotNote}
            onChange={(e) => setSlotNote(e.target.value)}
          />

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slateGray-100">
            <Button variant="outline" size="sm" type="button" onClick={() => setIsAvailabilityModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Simpan Slot
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
