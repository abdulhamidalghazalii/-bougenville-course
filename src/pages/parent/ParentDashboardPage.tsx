import React, { useState } from 'react';
import { useAppStore } from '../../lib/store';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { generateMonthlyReportPdf } from '../../lib/pdfGenerator';
import { LearningReport, ASSESSMENT_CONFIG } from '../../types';
import {
  BookOpenCheck,
  CalendarDays,
  Clock,
  Download,
  FileText,
  GraduationCap,
  TrendingUp,
  UserCheck,
  ArrowRight,
  CalendarClock,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

export const ParentDashboardPage: React.FC = () => {
  const store = useAppStore();
  const navigate = useNavigate();

  const currentUser = store.currentUser;
  const children = store.getParentChildren();
  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id || '');
  const activeChild = children.find((c) => c.id === selectedChildId) || children[0];

  const finalizedSessions = activeChild ? store.getParentFinalizedSessions(activeChild.id) : [];
  const childSchedules = activeChild ? store.getParentSchedules(activeChild.id) : [];
  const childAttendances = activeChild ? store.getParentAttendances(activeChild.id) : [];
  const childReports = activeChild ? store.getParentReports(activeChild.id) : [];

  const upcomingSchedules = childSchedules
    .filter((s) => s.status === 'scheduled' || s.status === 'rescheduled')
    .slice(0, 3);

  const totalAtt = childAttendances.length;
  const presentAtt = childAttendances.filter((a) => a.status === 'present').length;
  const attendanceRate = totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 100) : 100;

  const chartSessions = [...finalizedSessions].slice(0, 8).reverse();
  const chartData = chartSessions.map((ses, idx) => {
    const asm = ses.assessments || [];
    const getDomainAvg = (cat: 'membaca' | 'menulis' | 'berhitung') => {
      const catIndIds = new Set(store.indicators.filter((i) => i.category === cat).map((i) => i.id));
      const relevant = asm.filter((a) => catIndIds.has(a.indicator_id) && a.assessment_level !== 'UNASSESSED');
      if (relevant.length === 0) return null;
      const scoreMap: Record<string, number> = { BB: 1, MB: 2, BSH: 3, BSB: 4 };
      const sum = relevant.reduce((acc, c) => acc + (scoreMap[c.assessment_level] || 0), 0);
      return Number((sum / relevant.length).toFixed(1));
    };

    return {
      sessionLabel: `Sesi ${idx + 1} (${new Date(ses.session_date).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
      })})`,
      Membaca: getDomainAvg('membaca'),
      Menulis: getDomainAvg('menulis'),
      Berhitung: getDomainAvg('berhitung'),
    };
  });

  const handleDownloadMonthlyPdf = (rep: LearningReport) => {
    if (!activeChild) return;
    const periodSessions = finalizedSessions.filter(
      (s) => s.session_date >= rep.period_start && s.session_date <= rep.period_end
    );
    const startDate = new Date(rep.period_start);
    const monthName = startDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    const doc = generateMonthlyReportPdf({
      student: activeChild,
      tutorName: activeChild.tutor?.full_name || 'Tutor Bougenville Course',
      monthName,
      periodStart: rep.period_start,
      periodEnd: rep.period_end,
      generatedDate: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
      sessions: periodSessions,
      indicators: store.indicators,
      customNotes: rep.summary_notes
        ? {
            generalNarrative: rep.summary_notes,
          }
        : undefined,
      tutorSignatureUrl: store.getTutorSignature(activeChild.tutor_id),
      stampImageUrl: store.getCourseStamp(),
    });
    const cleanName = activeChild.full_name.replace(/\s+/g, '_');
    const cleanMonth = monthName.replace(/\s+/g, '_');
    doc.save(`Rapor_Bulanan_BougenvilleCourse_${cleanName}_${cleanMonth}.pdf`);
  };

  if (children.length === 0) {
    return (
      <div className="max-w-4xl mx-auto py-8">
        <EmptyState
          title="Belum Ada Data Anak Terhubung"
          description="Akun Anda belum terhubung dengan data siswa aktif. Silakan hubungi tutor atau admin Bougenville Course."
          icon={<GraduationCap className="w-8 h-8 text-slateGray-400" />}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slateGray-200 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-navyInk-700">Portal Orang Tua</span>
            <span className="text-slateGray-300">•</span>
            <span className="text-slateGray-500">Bougenville Course</span>
          </div>
          <h1 className="text-2xl font-bold text-navyInk-700 tracking-tight mt-1">
            Selamat Datang, {currentUser?.full_name}
          </h1>
          <p className="text-xs text-slateGray-500 mt-0.5">
            Pantau perkembangan calistung, laporan tiap pertemuan, dan jadwal les anak Anda secara transparan.
          </p>
        </div>

        {children.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slateGray-500">Pilih Anak:</span>
            <select
              value={activeChild?.id || ''}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="rounded-lg border border-slateGray-200 bg-white px-3 py-2 text-xs font-bold text-navyInk-700 focus:outline-none focus:ring-1 focus:ring-navyInk-600"
            >
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.education_level})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Child Profile Summary Strip */}
      {activeChild && (
        <div className="p-4 rounded-xl bg-white border border-slateGray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-softBlue text-navyInk-700 font-bold flex items-center justify-center text-lg shrink-0">
              {activeChild.full_name.charAt(0)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-navyInk-800">{activeChild.full_name}</h2>
                <Badge variant="blue" size="sm">
                  {activeChild.education_level}
                </Badge>
                <span className="text-[11px] font-mono text-slateGray-400">{activeChild.student_code}</span>
              </div>
              <p className="text-xs text-slateGray-500 mt-0.5">
                Tutor Pembimbing: <strong className="text-navyInk-700">{activeChild.tutor?.full_name || 'Tutor Bougenville Course'}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<CalendarClock className="w-4 h-4" />}
              onClick={() => navigate('/parent/availability')}
            >
              Kesediaan Tutor
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<CalendarDays className="w-4 h-4" />}
              onClick={() => navigate('/parent/schedules')}
            >
              Jadwal & Reschedule
            </Button>
          </div>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-white border border-slateGray-200">
          <span className="text-[11px] font-bold uppercase text-slateGray-500 block">Laporan Pertemuan</span>
          <div className="text-2xl font-bold text-navyInk-700 mt-1">{finalizedSessions.length} Sesi</div>
          <span className="text-[11px] text-slateGray-400 mt-0.5 block">Sudah difinalisasi tutor</span>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slateGray-200">
          <span className="text-[11px] font-bold uppercase text-slateGray-500 block">Kehadiran Anak</span>
          <div className="text-2xl font-bold text-navyInk-700 mt-1">{attendanceRate}%</div>
          <span className="text-[11px] text-emerald-700 font-medium mt-0.5 block">
            {presentAtt} dari {totalAtt} pertemuan tercatat
          </span>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slateGray-200">
          <span className="text-[11px] font-bold uppercase text-slateGray-500 block">Jadwal Mendatang</span>
          <div className="text-2xl font-bold text-navyInk-700 mt-1">{upcomingSchedules.length} Agenda</div>
          <span className="text-[11px] text-slateGray-400 mt-0.5 block">Siap diajukan reschedule bila perlu</span>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slateGray-200">
          <span className="text-[11px] font-bold uppercase text-slateGray-500 block">Rapor Bulanan</span>
          <div className="text-2xl font-bold text-navyInk-700 mt-1">{childReports.length} Rapor</div>
          <span className="text-[11px] text-slateGray-400 mt-0.5 block">Tersedia untuk diunduh PDF</span>
        </div>
      </div>

      {/* Progress Chart + Upcoming Schedules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 p-5 rounded-xl bg-white border border-slateGray-200 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-navyInk-800 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-navyInk-600" />
                Grafik Perkembangan Calistung (Sesi Final)
              </h3>
              <p className="text-[11px] text-slateGray-500 mt-0.5">
                Skala 1 (BB) • 2 (MB) • 3 (BSH) • 4 (BSB)
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/parent/sessions')}>
              Lihat Semua Sesi <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>

          {chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slateGray-400 bg-slateGray-50 rounded-lg border border-dashed border-slateGray-200">
              Belum ada evaluasi pertemuan yang difinalisasi oleh tutor.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="sessionLabel" tick={{ fontSize: 10 }} />
                  <YAxis domain={[1, 4]} ticks={[1, 2, 3, 4]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="Membaca" stroke="#1e3a5f" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                  <Line type="monotone" dataKey="Menulis" stroke="#16a34a" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                  <Line type="monotone" dataKey="Berhitung" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Upcoming Schedule Preview */}
        <div className="p-5 rounded-xl bg-white border border-slateGray-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-navyInk-800 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-navyInk-600" />
              Jadwal Terdekat
            </h3>
            <button
              type="button"
              onClick={() => navigate('/parent/schedules')}
              className="text-[11px] font-bold text-navyInk-700 hover:underline"
            >
              Kelola
            </button>
          </div>

          {upcomingSchedules.length === 0 ? (
            <p className="text-xs text-slateGray-400 py-8 text-center">Belum ada jadwal les terjadwal.</p>
          ) : (
            <div className="space-y-2.5">
              {upcomingSchedules.map((sch) => {
                const start = new Date(sch.start_at);
                const end = new Date(sch.end_at);
                return (
                  <div key={sch.id} className="p-3 rounded-lg bg-slateGray-50 border border-slateGray-200 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-navyInk-800">
                        {start.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}
                      </span>
                      <Badge variant={sch.status === 'rescheduled' ? 'amber' : 'blue'} size="sm">
                        {sch.status === 'rescheduled' ? 'Dijadwalkan Ulang' : 'Terjadwal'}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-slateGray-600 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slateGray-400" />
                      {start.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} -{' '}
                      {end.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                    </div>
                    {sch.reschedule_request?.status === 'pending' && (
                      <p className="text-[10px] font-semibold text-amber-700">
                        Menunggu persetujuan reschedule tutor
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Latest Finalized Session + Monthly Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Latest Session */}
        <div className="p-5 rounded-xl bg-white border border-slateGray-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-navyInk-800 flex items-center gap-2">
              <BookOpenCheck className="w-4 h-4 text-deepSage" />
              Laporan Pertemuan Terakhir
            </h3>
            <button
              type="button"
              onClick={() => navigate('/parent/sessions')}
              className="text-[11px] font-bold text-navyInk-700 hover:underline"
            >
              Semua Laporan
            </button>
          </div>

          {finalizedSessions.length === 0 ? (
            <p className="text-xs text-slateGray-400 py-6 text-center">
              Belum ada laporan pertemuan yang difinalisasi oleh tutor.
            </p>
          ) : (
            (() => {
              const latest = finalizedSessions[0];
              const assessed = (latest.assessments || []).filter((a) => a.assessment_level !== 'UNASSESSED');
              return (
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-navyInk-800">{latest.material}</span>
                    <span className="text-[11px] text-slateGray-500">
                      {new Date(latest.session_date).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  {latest.achievements && (
                    <div className="p-2.5 rounded-lg bg-sageGreen/30 border border-sageGreen-300 text-navyInk-800">
                      <span className="font-bold block text-[10px] uppercase text-deepSage">Capaian Anak:</span>
                      <p className="mt-0.5 leading-relaxed">{latest.achievements}</p>
                    </div>
                  )}
                  {latest.home_recommendations && (
                    <div className="p-2.5 rounded-lg bg-softBlue/40 border border-softBlue-200 text-navyInk-800">
                      <span className="font-bold block text-[10px] uppercase text-navyInk-700">Saran Latihan di Rumah:</span>
                      <p className="mt-0.5 leading-relaxed">{latest.home_recommendations}</p>
                    </div>
                  )}
                  {assessed.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {assessed.slice(0, 4).map((a) => {
                        const cfg = ASSESSMENT_CONFIG[a.assessment_level];
                        return (
                          <span
                            key={a.id}
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${cfg.bg} ${cfg.color} ${cfg.border}`}
                          >
                            {cfg.short}
                          </span>
                        );
                      })}
                      <span className="text-[11px] text-slateGray-400 self-center">
                        ({assessed.length} indikator dinilai)
                      </span>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>

        {/* Monthly Reports */}
        <div className="p-5 rounded-xl bg-white border border-slateGray-200 space-y-3">
          <h3 className="text-sm font-bold text-navyInk-800 flex items-center gap-2">
            <FileText className="w-4 h-4 text-navyInk-600" />
            Rapor Perkembangan Bulanan
          </h3>

          {childReports.length === 0 ? (
            <p className="text-xs text-slateGray-400 py-6 text-center">
              Belum ada rapor bulanan yang diterbitkan tutor untuk anak Anda.
            </p>
          ) : (
            <div className="space-y-2.5">
              {childReports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-3 rounded-lg border border-slateGray-200 bg-slateGray-50 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-navyInk-800">
                      Periode {new Date(rep.period_start).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                    </div>
                    <div className="text-[11px] text-slateGray-500 mt-0.5 flex items-center gap-1.5">
                      <UserCheck className="w-3 h-3 text-deepSage" />
                      <span>Diterbitkan tutor</span>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                    onClick={() => handleDownloadMonthlyPdf(rep)}
                  >
                    Unduh PDF
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
