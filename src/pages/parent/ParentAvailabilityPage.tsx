import React from 'react';
import { useAppStore } from '../../lib/store';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { CalendarClock, Clock, GraduationCap, CalendarDays, Phone } from 'lucide-react';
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

export const ParentAvailabilityPage: React.FC = () => {
  const store = useAppStore();
  const navigate = useNavigate();
  const children = store.getParentChildren();

  // Deduplicate tutors assigned to parent's children
  const tutorsMap = new Map<
    string,
    { id: string; name: string; phone?: string; childNames: string[] }
  >();
  children.forEach((child) => {
    const existing = tutorsMap.get(child.tutor_id);
    if (existing) {
      existing.childNames.push(child.full_name);
    } else {
      tutorsMap.set(child.tutor_id, {
        id: child.tutor_id,
        name: child.tutor?.full_name || 'Tutor Bougenville Course',
        phone: child.tutor?.phone,
        childNames: [child.full_name],
      });
    }
  });
  const tutors = Array.from(tutorsMap.values());

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slateGray-200 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-navyInk-700">Kesediaan Tutor</span>
            <span className="text-slateGray-300">•</span>
            <span className="text-slateGray-500">Bougenville Course</span>
          </div>
          <h1 className="text-2xl font-bold text-navyInk-700 tracking-tight mt-1">
            Jadwal Kesediaan Tutor Mengajar
          </h1>
          <p className="text-xs text-slateGray-500 mt-0.5">
            Gunakan daftar ketersediaan waktu tutor berikut sebagai acuan saat memilih atau mengajukan reschedule jadwal les.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={<CalendarDays className="w-4 h-4" />}
          onClick={() => navigate('/parent/schedules')}
        >
          Ke Jadwal & Reschedule
        </Button>
      </div>

      {tutors.length === 0 ? (
        <EmptyState
          title="Belum Ada Tutor Terhubung"
          description="Data tutor akan muncul setelah akun Anda terhubung dengan siswa bimbingan."
          icon={<GraduationCap className="w-8 h-8 text-slateGray-400" />}
        />
      ) : (
        <div className="space-y-6">
          {tutors.map((tutor) => {
            const slots = store.getTutorAvailability(tutor.id);
            return (
              <div key={tutor.id} className="p-5 rounded-xl bg-white border border-slateGray-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slateGray-100 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-navyInk-800">{tutor.name}</h2>
                      <Badge variant="blue" size="sm">
                        Pembimbing {tutor.childNames.join(', ')}
                      </Badge>
                    </div>
                    {tutor.phone && (
                      <a
                        href={`https://wa.me/${tutor.phone.replace(/^0/, '62')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold hover:underline mt-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Hubungi WhatsApp ({tutor.phone})
                      </a>
                    )}
                  </div>
                  <Badge variant={slots.length > 0 ? 'green' : 'slate'} size="sm">
                    {slots.length} Slot Tersedia / Minggu
                  </Badge>
                </div>

                {slots.length === 0 ? (
                  <div className="p-6 rounded-lg bg-slateGray-50 border border-dashed border-slateGray-200 text-center text-xs text-slateGray-500">
                    <CalendarClock className="w-6 h-6 text-slateGray-400 mx-auto mb-1.5" />
                    Tutor belum menambahkan slot kesediaan mingguan. Anda tetap dapat mengajukan reschedule pada halaman Jadwal.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {ORDERED_DAYS.map((day) => {
                      const daySlots = slots.filter((s) => s.day_of_week === day);
                      if (daySlots.length === 0) return null;
                      return (
                        <div
                          key={day}
                          className="p-3.5 rounded-lg border border-slateGray-200 bg-slateGray-50/70 space-y-2"
                        >
                          <div className="font-bold text-xs text-navyInk-700 uppercase tracking-wider">
                            {DAY_LABELS[day]}
                          </div>
                          <div className="space-y-1.5">
                            {daySlots.map((slot) => (
                              <div
                                key={slot.id}
                                className="p-2 rounded bg-white border border-slateGray-200 text-xs"
                              >
                                <div className="font-bold text-navyInk-800 flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 text-deepSage" />
                                  <span>
                                    {slot.start_time} - {slot.end_time} WIB
                                  </span>
                                </div>
                                {slot.note && (
                                  <p className="text-[11px] text-slateGray-500 mt-0.5">{slot.note}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
