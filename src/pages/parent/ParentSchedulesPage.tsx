import React, { useState } from 'react';
import { useAppStore } from '../../lib/store';
import { Schedule } from '../../types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Calendar,
  CalendarClock,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

const DAY_LABELS: Record<number, string> = {
  0: 'Minggu',
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

export const ParentSchedulesPage: React.FC = () => {
  const store = useAppStore();
  const children = store.getParentChildren();
  const [selectedChildId, setSelectedChildId] = useState<string>('all');

  const schedules = store.getParentSchedules(selectedChildId === 'all' ? undefined : selectedChildId);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<Schedule | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('14:00');
  const [newEndTime, setNewEndTime] = useState('15:00');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const openRescheduleModal = (sch: Schedule) => {
    const start = new Date(sch.start_at);
    const end = new Date(sch.end_at);
    setRescheduleTarget(sch);
    setNewDate(sch.start_at.split('T')[0]);
    setNewStartTime(start.toTimeString().slice(0, 5));
    setNewEndTime(end.toTimeString().slice(0, 5));
    setReason('');
    setFormError('');
  };

  const handleSubmitReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setFormError('');

    if (!newDate || !newStartTime || !newEndTime || !reason.trim()) {
      setFormError('Mohon lengkapi tanggal, jam usulan baru, dan alasan reschedule.');
      return;
    }

    const proposedStart = `${newDate}T${newStartTime}:00+07:00`;
    const proposedEnd = `${newDate}T${newEndTime}:00+07:00`;

    const res = store.requestScheduleReschedule(rescheduleTarget.id, {
      proposed_start_at: proposedStart,
      proposed_end_at: proposedEnd,
      reason,
    });

    if (res.success) {
      setRescheduleTarget(null);
      showToast(res.message);
    } else {
      setFormError(res.message);
    }
  };

  const tutorAvailabilityForModal = rescheduleTarget
    ? store.getTutorAvailability(rescheduleTarget.tutor_id)
    : [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-xl shadow-lg bg-sageGreen border border-sageGreen-300 text-deepSage flex items-center gap-2 animate-in slide-in-from-top-5">
          <CheckCircle2 className="w-5 h-5 text-deepSage shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slateGray-200 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-navyInk-700">Jadwal Les Anak</span>
            <span className="text-slateGray-300">•</span>
            <span className="text-slateGray-500">Pengajuan Reschedule</span>
          </div>
          <h1 className="text-2xl font-bold text-navyInk-700 tracking-tight mt-1">
            Jadwal Pertemuan & Reschedule
          </h1>
          <p className="text-xs text-slateGray-500 mt-0.5">
            Lihat jadwal pertemuan les anak Anda dan ajukan perubahan jadwal apabila berhalangan hadir.
          </p>
        </div>

        {children.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slateGray-500">Anak:</span>
            <select
              value={selectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="border border-slateGray-200 rounded-lg px-2.5 py-2 bg-white font-semibold text-navyInk-700 focus:outline-none"
            >
              <option value="all">Semua Anak</option>
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {schedules.length === 0 ? (
        <EmptyState
          title="Belum Ada Jadwal Pertemuan"
          description="Jadwal pertemuan les akan tampil di sini setelah tutor menjadwalkan sesi belajar."
          icon={<Calendar className="w-8 h-8 text-slateGray-400" />}
        />
      ) : (
        <div className="space-y-3">
          {schedules.map((sch) => {
            const start = new Date(sch.start_at);
            const end = new Date(sch.end_at);
            const isCompleted = sch.status === 'completed';
            const isCancelled = sch.status === 'cancelled';
            const canRequestReschedule = !isCompleted && !isCancelled;
            const req = sch.reschedule_request;

            return (
              <div
                key={sch.id}
                className={`p-4 rounded-xl border border-slateGray-200 bg-white space-y-3 ${
                  isCancelled ? 'opacity-60 bg-slateGray-50' : isCompleted ? 'border-sageGreen-300' : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-lg bg-softBlue text-navyInk-700 flex flex-col items-center justify-center text-center w-14 shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {start.toLocaleDateString('id-ID', { month: 'short' })}
                      </span>
                      <span className="text-lg font-bold leading-none mt-0.5">{start.getDate()}</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-navyInk-800">
                          {sch.student?.full_name || 'Siswa'}
                        </span>
                        {sch.program && (
                          <Badge variant="slate" size="sm">
                            {sch.program.name}
                          </Badge>
                        )}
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
                          {start.toLocaleDateString('id-ID', { weekday: 'long' })},{' '}
                          {start.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} -{' '}
                          {end.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slateGray-400" />
                          {sch.location}
                        </span>
                      </div>

                      {sch.tutor && (
                        <p className="text-[11px] text-slateGray-500">Tutor: {sch.tutor.full_name}</p>
                      )}
                      {sch.notes && <p className="text-[11px] text-slateGray-500 italic">{sch.notes}</p>}
                    </div>
                  </div>

                  {canRequestReschedule && (
                    <div className="self-end sm:self-center">
                      <Button
                        variant={req?.status === 'pending' ? 'outline' : 'primary'}
                        size="sm"
                        leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                        onClick={() => openRescheduleModal(sch)}
                      >
                        {req?.status === 'pending' ? 'Ubah Pengajuan Reschedule' : 'Ajukan Reschedule'}
                      </Button>
                    </div>
                  )}
                </div>

                {req && (
                  <div
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      req.status === 'pending'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : req.status === 'approved'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="font-bold">
                      Status Pengajuan Reschedule:{' '}
                      {req.status === 'pending'
                        ? 'Menunggu Persetujuan Tutor'
                        : req.status === 'approved'
                        ? 'Disetujui Tutor'
                        : 'Ditolak Tutor'}
                    </div>
                    <p className="text-[11px]">
                      Usulan:{' '}
                      <strong>
                        {new Date(req.proposed_start_at).toLocaleDateString('id-ID', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        ({new Date(req.proposed_start_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}{' '}
                        - {new Date(req.proposed_end_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })})
                      </strong>
                    </p>
                    <p className="text-[11px]">Alasan: &ldquo;{req.reason}&rdquo;</p>
                    {req.tutor_response && (
                      <p className="text-[11px] font-semibold">Balasan Tutor: {req.tutor_response}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reschedule Modal */}
      <Modal
        isOpen={!!rescheduleTarget}
        onClose={() => setRescheduleTarget(null)}
        title="Ajukan Perubahan Jadwal (Reschedule)"
        description={`Siswa: ${rescheduleTarget?.student?.full_name || '-'} • Tutor: ${rescheduleTarget?.tutor?.full_name || 'Tutor'}`}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmitReschedule} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{formError}</span>
            </div>
          )}

          {/* Tutor availability hint */}
          <div className="p-3 rounded-lg bg-softBlue/40 border border-softBlue-200 space-y-1.5">
            <span className="font-bold text-navyInk-800 block">Referensi Kesediaan Jadwal Tutor:</span>
            {tutorAvailabilityForModal.length === 0 ? (
              <p className="text-[11px] text-slateGray-600">
                Tutor belum mencantumkan slot waktu khusus. Silakan ajukan waktu yang Anda butuhkan.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {tutorAvailabilityForModal.map((slot) => (
                  <span
                    key={slot.id}
                    className="px-2 py-0.5 rounded bg-white border border-slateGray-200 text-[11px] font-semibold text-navyInk-700"
                  >
                    {DAY_LABELS[slot.day_of_week]}: {slot.start_time}-{slot.end_time}
                  </span>
                ))}
              </div>
            )}
          </div>

          <Input
            label="Tanggal Usulan Baru *"
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Jam Mulai Baru *"
              type="time"
              value={newStartTime}
              onChange={(e) => setNewStartTime(e.target.value)}
              required
            />
            <Input
              label="Jam Selesai Baru *"
              type="time"
              value={newEndTime}
              onChange={(e) => setNewEndTime(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="block font-bold uppercase tracking-wider text-navyInk-700 text-[11px]">
              Alasan Pengajuan Reschedule *
            </label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-slateGray-200 bg-white p-2.5 text-xs text-navyInk-800 focus:outline-none focus:ring-1 focus:ring-navyInk-600"
              placeholder="Contoh: Ada acara keluarga di jam sebelumnya, mohon digeser ke sore hari."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slateGray-100">
            <Button variant="outline" size="sm" type="button" onClick={() => setRescheduleTarget(null)}>
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Kirim Pengajuan Reschedule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
