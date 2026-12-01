import React, { useState } from 'react';
import { useAppStore } from '../../lib/store';
import { LearningSession, ASSESSMENT_CONFIG } from '../../types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  BookOpenCheck,
  Calendar,
  Clock,
  Search,
  ChevronRight,
  BookOpen,
  PenTool,
  Calculator,
  Sparkles,
  Home,
  Target,
  AlertCircle,
} from 'lucide-react';

export const ParentSessionsPage: React.FC = () => {
  const store = useAppStore();
  const children = store.getParentChildren();
  const [selectedChildId, setSelectedChildId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailSession, setDetailSession] = useState<LearningSession | null>(null);

  const sessions = store.getParentFinalizedSessions(selectedChildId === 'all' ? undefined : selectedChildId);
  const filteredSessions = sessions.filter((ses) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      ses.material.toLowerCase().includes(q) ||
      (ses.student?.full_name || '').toLowerCase().includes(q) ||
      (ses.achievements || '').toLowerCase().includes(q) ||
      (ses.teacher_notes || '').toLowerCase().includes(q)
    );
  });

  const getIndicator = (id: string) => store.indicators.find((i) => i.id === id);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      <div className="border-b border-slateGray-200 pb-5">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-navyInk-700">Laporan Pertemuan</span>
          <span className="text-slateGray-300">•</span>
          <span className="text-slateGray-500">Evaluasi Final Tutor</span>
        </div>
        <h1 className="text-2xl font-bold text-navyInk-700 tracking-tight mt-1">
          Laporan Belajar Tiap Pertemuan
        </h1>
        <p className="text-xs text-slateGray-500 mt-0.5">
          Catatan materi, capaian perkembangan calistung, dan rekomendasi latihan di rumah dari setiap sesi yang telah difinalisasi tutor.
        </p>
      </div>

      {/* Filters */}
      <div className="p-3.5 bg-white rounded-xl border border-slateGray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slateGray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Cari materi atau catatan pertemuan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slateGray-200 text-xs focus:outline-none focus:ring-1 focus:ring-navyInk-600"
          />
        </div>

        {children.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slateGray-500">Anak:</span>
            <select
              value={selectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="border border-slateGray-200 rounded-lg px-2.5 py-1.5 bg-white font-medium text-navyInk-700 focus:outline-none"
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

      {filteredSessions.length === 0 ? (
        <EmptyState
          title="Belum Ada Laporan Pertemuan"
          description="Laporan akan muncul otomatis di sini setelah tutor menyelesaikan dan memfinalisasi evaluasi pertemuan anak."
          icon={<BookOpenCheck className="w-8 h-8 text-slateGray-400" />}
        />
      ) : (
        <div className="space-y-3">
          {filteredSessions.map((ses) => {
            const assessed = (ses.assessments || []).filter((a) => a.assessment_level !== 'UNASSESSED');
            return (
              <div
                key={ses.id}
                className="p-4 rounded-xl border border-slateGray-200 bg-white hover:border-navyInk-300 transition-all space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-navyInk-800">{ses.material}</span>
                      {ses.student && (
                        <Badge variant="blue" size="sm">
                          {ses.student.full_name}
                        </Badge>
                      )}
                      <Badge variant="green" size="sm">
                        Final
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slateGray-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slateGray-400" />
                        {new Date(ses.session_date).toLocaleDateString('id-ID', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slateGray-400" />
                        {ses.duration_minutes} menit
                      </span>
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
                    onClick={() => setDetailSession(ses)}
                  >
                    Lihat Detail
                  </Button>
                </div>

                {(ses.achievements || ses.teacher_notes || ses.home_recommendations) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    {ses.achievements && (
                      <div className="p-2.5 rounded-lg bg-sageGreen/25 border border-sageGreen-300">
                        <span className="text-[10px] font-bold uppercase text-deepSage block">Capaian Belajar</span>
                        <p className="text-navyInk-800 mt-0.5 line-clamp-2">{ses.achievements}</p>
                      </div>
                    )}
                    {ses.home_recommendations && (
                      <div className="p-2.5 rounded-lg bg-softBlue/35 border border-softBlue-200">
                        <span className="text-[10px] font-bold uppercase text-navyInk-700 block">
                          Latihan di Rumah
                        </span>
                        <p className="text-navyInk-800 mt-0.5 line-clamp-2">{ses.home_recommendations}</p>
                      </div>
                    )}
                  </div>
                )}

                {assessed.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slateGray-100">
                    <span className="text-[11px] text-slateGray-500 mr-1">Indikator Dinilai ({assessed.length}):</span>
                    {assessed.slice(0, 5).map((a) => {
                      const ind = getIndicator(a.indicator_id);
                      const cfg = ASSESSMENT_CONFIG[a.assessment_level];
                      return (
                        <span
                          key={a.id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${cfg.bg} ${cfg.color} ${cfg.border}`}
                        >
                          <span className="font-bold">{cfg.short}</span>
                          {ind && <span className="truncate max-w-[140px]">{ind.indicator_name}</span>}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        isOpen={!!detailSession}
        onClose={() => setDetailSession(null)}
        title={detailSession?.material || 'Detail Laporan Pertemuan'}
        description={
          detailSession
            ? `${detailSession.student?.full_name || ''} • ${new Date(detailSession.session_date).toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })} (${detailSession.duration_minutes} menit)`
            : ''
        }
        maxWidth="2xl"
      >
        {detailSession && (
          <div className="space-y-4 text-xs max-h-[75vh] overflow-y-auto pr-1">
            {detailSession.objectives && (
              <div className="p-3 rounded-lg bg-slateGray-50 border border-slateGray-200">
                <span className="font-bold text-[11px] uppercase text-navyInk-700 block">Tujuan Pertemuan</span>
                <p className="text-slateGray-700 mt-1">{detailSession.objectives}</p>
                {detailSession.method && (
                  <p className="text-[11px] text-slateGray-500 mt-1">Metode: {detailSession.method}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {detailSession.achievements && (
                <div className="p-3 rounded-lg bg-sageGreen/25 border border-sageGreen-300">
                  <span className="font-bold text-[11px] uppercase text-deepSage flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> Capaian Anak
                  </span>
                  <p className="text-navyInk-800 mt-1 leading-relaxed">{detailSession.achievements}</p>
                </div>
              )}

              {detailSession.difficulties && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <span className="font-bold text-[11px] uppercase text-amber-800 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Hal yang Masih Perlu Dibimbing
                  </span>
                  <p className="text-amber-900 mt-1 leading-relaxed">{detailSession.difficulties}</p>
                </div>
              )}
            </div>

            {detailSession.teacher_notes && (
              <div className="p-3 rounded-lg bg-white border border-slateGray-200">
                <span className="font-bold text-[11px] uppercase text-navyInk-700 block">Catatan Tutor</span>
                <p className="text-slateGray-700 mt-1 leading-relaxed">{detailSession.teacher_notes}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {detailSession.home_recommendations && (
                <div className="p-3 rounded-lg bg-softBlue/40 border border-softBlue-200">
                  <span className="font-bold text-[11px] uppercase text-navyInk-700 flex items-center gap-1">
                    <Home className="w-3.5 h-3.5" /> Rekomendasi Latihan di Rumah
                  </span>
                  <p className="text-navyInk-800 mt-1 leading-relaxed">{detailSession.home_recommendations}</p>
                </div>
              )}
              {detailSession.next_targets && (
                <div className="p-3 rounded-lg bg-slateGray-50 border border-slateGray-200">
                  <span className="font-bold text-[11px] uppercase text-navyInk-700 flex items-center gap-1">
                    <Target className="w-3.5 h-3.5" /> Target Pertemuan Berikutnya
                  </span>
                  <p className="text-slateGray-700 mt-1 leading-relaxed">{detailSession.next_targets}</p>
                </div>
              )}
            </div>

            {/* Assessments Breakdown */}
            <div className="space-y-2.5 pt-2 border-t border-slateGray-200">
              <h4 className="font-bold uppercase tracking-wider text-navyInk-700 text-[11px]">
                Rincian Penilaian Indikator Calistung
              </h4>
              {(['membaca', 'menulis', 'berhitung'] as const).map((cat) => {
                const items = (detailSession.assessments || []).filter((a) => {
                  const ind = getIndicator(a.indicator_id);
                  return ind?.category === cat && a.assessment_level !== 'UNASSESSED';
                });
                if (items.length === 0) return null;
                const Icon = cat === 'membaca' ? BookOpen : cat === 'menulis' ? PenTool : Calculator;
                const label = cat === 'membaca' ? 'Membaca' : cat === 'menulis' ? 'Menulis' : 'Berhitung';
                return (
                  <div key={cat} className="p-3 rounded-lg border border-slateGray-200 bg-slateGray-50 space-y-2">
                    <div className="font-bold text-navyInk-700 flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </div>
                    <div className="space-y-1.5">
                      {items.map((item) => {
                        const ind = getIndicator(item.indicator_id);
                        const cfg = ASSESSMENT_CONFIG[item.assessment_level];
                        return (
                          <div
                            key={item.id}
                            className="p-2 rounded bg-white border border-slateGray-100 flex items-start justify-between gap-3"
                          >
                            <div>
                              <p className="font-medium text-navyInk-800">{ind?.indicator_name || item.indicator_id}</p>
                              {item.evidence_notes && (
                                <p className="text-[11px] text-slateGray-500 mt-0.5 italic">{item.evidence_notes}</p>
                              )}
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded border text-[10px] font-bold ${cfg.bg} ${cfg.color} ${cfg.border}`}
                            >
                              {cfg.short} • {cfg.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 border-t border-slateGray-100">
              <Button variant="primary" size="sm" onClick={() => setDetailSession(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
