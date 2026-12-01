import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Student,
  LearningSession,
  LearningIndicator,
  AssessmentLevel,
  IndicatorCategory,
  ASSESSMENT_CONFIG,
} from '../types';

export type PdfReportTheme = 'ceria_pastel' | 'prestasi_modern';

export interface MonthlyReportData {
  student: Student;
  tutorName: string;
  monthName: string; // e.g. "Oktober 2026"
  periodStart: string; // e.g. "2026-10-01"
  periodEnd: string; // e.g. "2026-10-31"
  generatedDate: string; // e.g. "18 Oktober 2026"
  sessions: LearningSession[];
  indicators: LearningIndicator[];
  theme?: PdfReportTheme;
  customNotes?: {
    generalNarrative?: string;
    studentStrengths?: string;
    developingSkills?: string;
    focusAreas?: string;
    homeTips?: string;
    nextMonthTargets?: string;
  };
  tutorSignatureUrl?: string | null;
  stampImageUrl?: string | null;
}

export interface CategorySummary {
  category: IndicatorCategory;
  title: string;
  assessedCount: number;
  totalCount: number;
  averageScore: number;
  dominantLevel: AssessmentLevel;
  statusLabel: string;
  description: string;
}

export interface IndicatorRowSummary {
  index: number;
  id: string;
  name: string;
  level: AssessmentLevel;
  label: string;
  evidence: string;
}

export interface ComputedReportSummary {
  completedSessions: number;
  totalDurationMinutes: number;
  attendanceSummary: string;
  categories: Record<IndicatorCategory, CategorySummary>;
  rowsByCategory: Record<IndicatorCategory, IndicatorRowSummary[]>;
}

const FALLBACK_INDICATORS: Record<IndicatorCategory, string[]> = {
  membaca: [
    'Mengenal simbol huruf alfabet A-Z',
    'Melafalkan bunyi vokal & konsonan (fonik)',
    'Menggabungkan 2 suku kata terbuka',
    'Membaca kata utuh sederhana',
  ],
  menulis: [
    'Memegang alat tulis dengan nyaman (tripod grip)',
    'Meniru dan menebalkan pola garis',
    'Menulis bentuk huruf alfabet secara rapi',
    'Menyalin kata pendek pada buku bergaris',
  ],
  berhitung: [
    'Mengenal simbol angka 1-20',
    'Menghitung kuantitas objek konkret',
    'Membandingkan jumlah banyak vs sedikit',
    'Penjumlahan sederhana dengan objek nyata',
  ],
};

const CATEGORY_META: Record<IndicatorCategory, { title: string; fallbackDesc: string }> = {
  membaca: {
    title: 'A. Literasi Membaca',
    fallbackDesc: 'Mengenal huruf, melafalkan bunyi fonik, serta merangkai suku kata menjadi kata bermakna.',
  },
  menulis: {
    title: 'B. Motorik Menulis',
    fallbackDesc: 'Kenyamanan posisi memegang pensil (tripod grip) dan kerapian menyalin bentuk huruf.',
  },
  berhitung: {
    title: 'C. Logika Berhitung',
    fallbackDesc: 'Memahami simbol bilangan, menghitung benda konkret, dan membandingkan kuantitas.',
  },
};

function getAccessibleLabel(lvl: AssessmentLevel): string {
  switch (lvl) {
    case 'BSB':
      return 'BSB (Sangat Baik)';
    case 'BSH':
      return 'BSH (Sesuai Harapan)';
    case 'MB':
      return 'MB (Mulai Berkembang)';
    case 'BB':
      return 'BB (Belum Berkembang)';
    default:
      return 'Belum Dinilai';
  }
}

function scoreToLevel(avgScore: number): AssessmentLevel {
  if (avgScore >= 3.5) return 'BSB';
  if (avgScore >= 2.5) return 'BSH';
  if (avgScore >= 1.5) return 'MB';
  if (avgScore > 0) return 'BB';
  return 'UNASSESSED';
}

export function computeReportSummary(
  sessions: LearningSession[],
  indicators: LearningIndicator[]
): ComputedReportSummary {
  // Sort newest first so latest session assessment wins
  const sortedSessions = [...sessions].sort((a, b) => {
    const da = new Date(a.session_date || a.created_at || 0).getTime();
    const db = new Date(b.session_date || b.created_at || 0).getTime();
    return db - da;
  });

  const completedSessions = sortedSessions.length;
  const totalDurationMinutes = sortedSessions.reduce(
    (sum, s) => sum + (Number(s.duration_minutes) || 60),
    0
  );

  const getIndicatorAssessment = (indId: string): { level: AssessmentLevel; evidence: string } => {
    for (const ses of sortedSessions) {
      const match = ses.assessments?.find((a) => a.indicator_id === indId);
      if (match && match.assessment_level !== 'UNASSESSED') {
        return {
          level: match.assessment_level,
          evidence:
            match.evidence_notes?.trim() ||
            'Menunjukkan partisipasi aktif dan perkembangan positif selama sesi.',
        };
      }
    }
    return {
      level: 'UNASSESSED',
      evidence: 'Belum dinilai pada periode bulan ini.',
    };
  };

  const rowsByCategory = {} as Record<IndicatorCategory, IndicatorRowSummary[]>;
  const categories = {} as Record<IndicatorCategory, CategorySummary>;

  (['membaca', 'menulis', 'berhitung'] as IndicatorCategory[]).forEach((cat) => {
    const catIndicators = indicators
      .filter((i) => i.category === cat && i.is_active !== false)
      .sort((a, b) => a.order_index - b.order_index);

    const rows: IndicatorRowSummary[] =
      catIndicators.length > 0
        ? catIndicators.map((ind, idx) => {
            const res = getIndicatorAssessment(ind.id);
            return {
              index: idx + 1,
              id: ind.id,
              name: ind.indicator_name,
              level: res.level,
              label: getAccessibleLabel(res.level),
              evidence: res.evidence,
            };
          })
        : FALLBACK_INDICATORS[cat].map((name, idx) => ({
            index: idx + 1,
            id: `fallback-${cat}-${idx}`,
            name,
            level: 'UNASSESSED' as AssessmentLevel,
            label: 'Belum Dinilai',
            evidence: 'Mengacu pada target kurikulum jenjang siswa.',
          }));

    rowsByCategory[cat] = rows;

    const assessed = rows.filter((r) => r.level !== 'UNASSESSED');
    const totalScore = assessed.reduce((sum, r) => sum + ASSESSMENT_CONFIG[r.level].score, 0);
    const averageScore = assessed.length > 0 ? totalScore / assessed.length : 0;
    const dominantLevel = scoreToLevel(averageScore);

    const topIndicators = assessed
      .filter((r) => r.level === 'BSB' || r.level === 'BSH')
      .slice(0, 2)
      .map((r) => r.name.toLowerCase());

    const description =
      assessed.length > 0
        ? topIndicators.length > 0
          ? `Capaian menonjol pada ${topIndicators.join(' dan ')} (${assessed.length}/${rows.length} indikator dinilai).`
          : `${assessed.length} dari ${rows.length} indikator telah diamati dan terus distimulasi secara bertahap.`
        : CATEGORY_META[cat].fallbackDesc;

    categories[cat] = {
      category: cat,
      title: CATEGORY_META[cat].title,
      assessedCount: assessed.length,
      totalCount: rows.length,
      averageScore,
      dominantLevel,
      statusLabel:
        dominantLevel === 'UNASSESSED'
          ? 'Belum Ada Penilaian'
          : ASSESSMENT_CONFIG[dominantLevel].label,
      description,
    };
  });

  return {
    completedSessions,
    totalDurationMinutes,
    attendanceSummary:
      completedSessions > 0
        ? `${completedSessions} Sesi Tuntas (${totalDurationMinutes} Menit)`
        : 'Belum ada sesi terfinalisasi bulan ini',
    categories,
    rowsByCategory,
  };
}

type RGB = [number, number, number];

interface ThemePalette {
  isModern: boolean;
  primary: RGB;
  secondary: RGB;
  accent: RGB;
  surfaceTint: RGB;
  surfaceWarm: RGB;
  surfaceSuccess: RGB;
  surfaceInfo: RGB;
  deepSuccess: RGB;
  deepInfo: RGB;
  slateText: RGB;
  mutedText: RGB;
  border: RGB;
  white: RGB;
  radius: number;
}

function getThemePalette(theme: PdfReportTheme): ThemePalette {
  if (theme === 'prestasi_modern') {
    return {
      isModern: true,
      primary: [15, 23, 42],        // Slate-900
      secondary: [30, 64, 175],     // Royal Blue
      accent: [180, 83, 9],         // Amber/Gold Accent
      surfaceTint: [248, 250, 252], // Crisp Slate-50
      surfaceWarm: [255, 251, 235], // Subtle Amber-50
      surfaceSuccess: [240, 253, 244],
      surfaceInfo: [239, 246, 255],
      deepSuccess: [22, 101, 52],
      deepInfo: [30, 64, 175],
      slateText: [51, 65, 85],
      mutedText: [100, 116, 139],
      border: [203, 213, 225],
      white: [255, 255, 255],
      radius: 1.0,
    };
  }

  // Default: 'ceria_pastel'
  return {
    isModern: false,
    primary: [23, 54, 93],         // Navy Ink #17365D
    secondary: [14, 116, 144],     // Calm Teal
    accent: [224, 122, 95],        // Warm Coral
    surfaceTint: [239, 246, 255],  // Soft Blue
    surfaceWarm: [255, 249, 240],  // Warm Cream
    surfaceSuccess: [236, 253, 245],
    surfaceInfo: [239, 246, 255],
    deepSuccess: [45, 86, 45],     // Deep Sage
    deepInfo: [23, 54, 93],
    slateText: [71, 85, 105],
    mutedText: [148, 163, 184],
    border: [226, 232, 240],
    white: [255, 255, 255],
    radius: 2.0,
  };
}

export function generateMonthlyReportPdf(data: MonthlyReportData): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const theme = data.theme || 'ceria_pastel';
  const palette = getThemePalette(theme);
  const summary = computeReportSummary(data.sessions, data.indicators);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const safeBottomY = pageHeight - 18;

  const serialNo = `BC/RP-BLN/${data.student.student_code}/${data.monthName
    .replace(/\s+/g, '-')
    .toUpperCase()}`;

  // ============================================================
  // HALAMAN 1 — COVER DAN RINGKASAN PERSONAL
  // ============================================================
  let y = 23;

  // 1. Editorial Title Banner
  const bannerH = 19;
  doc.setFillColor(...palette.surfaceTint);
  doc.roundedRect(margin, y, contentWidth, bannerH, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, bannerH, palette.radius, palette.radius, 'S');

  // Left vertical accent stripe
  doc.setFillColor(...palette.primary);
  doc.rect(margin, y, 2.2, bannerH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...palette.secondary);
  doc.text(
    palette.isModern ? 'LAPORAN EVALUASI AKADEMIK BULANAN' : 'RAPOR PERKEMBANGAN BELAJAR CALISTUNG',
    margin + 6,
    y + 5.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...palette.primary);
  doc.text('Laporan Perkembangan Siswa', margin + 6, y + 11.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...palette.slateText);
  doc.text(
    `Ananda ${data.student.full_name} • Program Les Privat Calistung`,
    margin + 6,
    y + 16.5
  );

  // Right Period Pill inside Banner
  const pillW = 42;
  const pillX = pageWidth - margin - pillW - 3.5;
  doc.setFillColor(...palette.white);
  doc.roundedRect(pillX, y + 3.5, pillW, 12, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.roundedRect(pillX, y + 3.5, pillW, 12, palette.radius, palette.radius, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...palette.mutedText);
  doc.text('PERIODE LAPORAN', pillX + pillW / 2, y + 7.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...palette.primary);
  doc.text(data.monthName, pillX + pillW / 2, y + 12.8, { align: 'center' });

  y += bannerH + 4;

  // 2. Metadata Strip (3 Equal Columns — Zero Collision)
  const metaH = 12;
  doc.setFillColor(...palette.surfaceWarm);
  doc.roundedRect(margin, y, contentWidth, metaH, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.roundedRect(margin, y, contentWidth, metaH, palette.radius, palette.radius, 'S');

  const metaCols = [
    { label: 'NO. DOKUMEN', value: serialNo },
    { label: 'JENJANG PENDIDIKAN', value: data.student.education_level },
    { label: 'TANGGAL TERBIT', value: data.generatedDate },
  ];
  const metaColW = contentWidth / 3;
  metaCols.forEach((col, i) => {
    const cx = margin + i * metaColW;
    if (i > 0) {
      doc.setDrawColor(...palette.border);
      doc.line(cx, y + 2.5, cx, y + metaH - 2.5);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...palette.mutedText);
    doc.text(col.label, cx + 4, y + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...palette.primary);
    const valLines = doc.splitTextToSize(col.value, metaColW - 8);
    doc.text(valLines[0] || '', cx + 4, y + 9.4);
  });

  y += metaH + 4.5;

  // 3. Two-Column Identity & Session Overview (Dynamic Height)
  const colW = (contentWidth - 5) / 2;
  const leftRows = [
    { k: 'Nama Lengkap', v: data.student.full_name },
    { k: 'Nomor Induk', v: data.student.student_code },
    { k: 'Orang Tua/Wali', v: data.student.parent?.full_name || 'Ayah / Bunda Murid' },
    { k: 'Tutor Pembimbing', v: data.tutorName },
  ];
  const rightRows = [
    {
      k: 'Sesi Selesai',
      v:
        summary.completedSessions > 0
          ? `${summary.completedSessions} Pertemuan`
          : '0 Pertemuan (Target Awal)',
    },
    {
      k: 'Total Durasi',
      v:
        summary.totalDurationMinutes > 0
          ? `${summary.totalDurationMinutes} Menit`
          : 'Menyesuaikan jadwal aktif',
    },
    {
      k: 'Kehadiran',
      v: summary.completedSessions > 0 ? 'Hadir & Tertib' : 'Menunggu pencatatan sesi',
    },
    { k: 'Fokus Program', v: 'Membaca, Menulis & Berhitung' },
  ];

  const calcBoxRowsHeight = (rows: { k: string; v: string }[]) => {
    let h = 11;
    doc.setFontSize(7.6);
    rows.forEach((r) => {
      const wrapped = doc.splitTextToSize(r.v, colW - 35);
      h += Math.max(1, wrapped.length) * 4.2 + 1.4;
    });
    return h + 2;
  };

  const infoBoxH = Math.max(calcBoxRowsHeight(leftRows), calcBoxRowsHeight(rightRows), 35);

  const drawInfoCard = (x: number, title: string, rows: { k: string; v: string }[]) => {
    doc.setFillColor(...palette.white);
    doc.roundedRect(x, y, colW, infoBoxH, palette.radius, palette.radius, 'F');
    doc.setDrawColor(...palette.border);
    doc.roundedRect(x, y, colW, infoBoxH, palette.radius, palette.radius, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...palette.primary);
    doc.text(title, x + 4, y + 6.2);

    doc.setDrawColor(...palette.border);
    doc.line(x + 4, y + 8.5, x + colW - 4, y + 8.5);

    let ry = y + 13;
    rows.forEach((r) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...palette.mutedText);
      doc.text(r.k, x + 4, ry);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...palette.slateText);
      const wrapped = doc.splitTextToSize(`: ${r.v}`, colW - 33);
      doc.text(wrapped, x + 29, ry);
      ry += Math.max(1, wrapped.length) * 4.2 + 1.4;
    });
  };

  drawInfoCard(margin, 'Identitas Siswa & Wali Murid', leftRows);
  drawInfoCard(margin + colW + 5, 'Ringkasan Sesi & Kehadiran', rightRows);

  y += infoBoxH + 5;

  // 4. Tiga Ringkasan Pilar Calistung (Real Data + Dynamic Height)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...palette.primary);
  doc.text('Ikhtisar Capaian Tiga Pilar Calistung', margin, y);
  y += 3;

  const cardGap = 4;
  const cardW = (contentWidth - cardGap * 2) / 3;
  const pillarConfigs: Array<{
    cat: IndicatorCategory;
    bg: RGB;
    stripe: RGB;
    badgeText: RGB;
  }> = [
    {
      cat: 'membaca',
      bg: palette.surfaceInfo,
      stripe: palette.primary,
      badgeText: palette.deepInfo,
    },
    {
      cat: 'menulis',
      bg: palette.surfaceWarm,
      stripe: palette.accent,
      badgeText: palette.primary,
    },
    {
      cat: 'berhitung',
      bg: palette.surfaceSuccess,
      stripe: palette.deepSuccess,
      badgeText: palette.deepSuccess,
    },
  ];

  // Calculate max height across 3 cards so all 3 align evenly
  const pillarWrapped = pillarConfigs.map((cfg) => {
    const catSum = summary.categories[cfg.cat];
    doc.setFontSize(7);
    const descLines = doc.splitTextToSize(catSum.description, cardW - 7);
    const neededH = 17 + descLines.length * 3.4 + 3;
    return { cfg, catSum, descLines, neededH };
  });

  const maxPillarH = Math.max(...pillarWrapped.map((p) => p.neededH), 30);

  pillarWrapped.forEach(({ cfg, catSum, descLines }, idx) => {
    const cx = margin + idx * (cardW + cardGap);
    doc.setFillColor(...cfg.bg);
    doc.roundedRect(cx, y, cardW, maxPillarH, palette.radius, palette.radius, 'F');
    doc.setDrawColor(...palette.border);
    doc.roundedRect(cx, y, cardW, maxPillarH, palette.radius, palette.radius, 'S');

    // Top accent bar
    doc.setFillColor(...cfg.stripe);
    doc.rect(cx, y, cardW, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...palette.primary);
    doc.text(catSum.title, cx + 3.5, y + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...cfg.badgeText);
    const statusText =
      catSum.dominantLevel !== 'UNASSESSED'
        ? `${catSum.dominantLevel} • ${catSum.statusLabel}`
        : 'Belum Ada Penilaian';
    const statusLines = doc.splitTextToSize(statusText, cardW - 7);
    doc.text(statusLines[0], cx + 3.5, y + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...palette.slateText);
    doc.text(descLines, cx + 3.5, y + 16.2);
  });

  y += maxPillarH + 5;

  // 5. Narasi Perkembangan (Dynamic Height)
  const defaultNarrative = `Alhamdulillah, selama periode belajar bulan ${data.monthName}, ananda ${data.student.full_name} menunjukkan semangat belajar yang positif. Setiap pertemuan difokuskan pada penguatan kemampuan membaca, kelenturan menulis, serta logika berhitung dasar secara menyenangkan. Terima kasih kepada Ayah dan Bunda atas dukungan hangat di rumah.`;
  const narrativeText = data.customNotes?.generalNarrative?.trim() || defaultNarrative;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const splitNarrative = doc.splitTextToSize(narrativeText, contentWidth - 10);
  const legendNeededH = 26;
  const maxAvailableForNarrative = Math.max(24, safeBottomY - y - legendNeededH - 5);
  const idealNarrativeH = Math.max(24, splitNarrative.length * 4.1 + 12);
  const narrativeH = Math.min(idealNarrativeH, maxAvailableForNarrative);

  doc.setFillColor(...palette.white);
  doc.roundedRect(margin, y, contentWidth, narrativeH, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.roundedRect(margin, y, contentWidth, narrativeH, palette.radius, palette.radius, 'S');

  doc.setFillColor(...palette.secondary);
  doc.rect(margin, y, 1.5, narrativeH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(...palette.primary);
  doc.text('Narasi Perkembangan Menonjol Periode Ini', margin + 5, y + 6.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.slateText);
  const maxLines = Math.max(2, Math.floor((narrativeH - 11) / 4.1));
  doc.text(splitNarrative.slice(0, maxLines), margin + 5, y + 11.8);

  y += narrativeH + 4.5;

  // 6. Legenda Skala Capaian (2x2 Clean Grid — Spacious & Scannable)
  const legendH = 24;
  doc.setFillColor(...palette.surfaceWarm);
  doc.roundedRect(margin, y, contentWidth, legendH, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.roundedRect(margin, y, contentWidth, legendH, palette.radius, palette.radius, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...palette.primary);
  doc.text('Panduan Skala Capaian Pembelajaran (Kurikulum Calistung):', margin + 4, y + 5.5);

  const legendItems = [
    { code: 'BSB', label: 'Berkembang Sangat Baik', desc: 'Mandiri & percaya diri' },
    { code: 'BSH', label: 'Berkembang Sesuai Harapan', desc: 'Tuntas sesuai tahap usia' },
    { code: 'MB', label: 'Mulai Berkembang', desc: 'Perlu stimulasi bertahap' },
    { code: 'BB', label: 'Belum Berkembang', desc: 'Latihan santai berulang' },
  ];

  const legColW = (contentWidth - 8) / 2;
  legendItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const lx = margin + 4 + col * legColW;
    const ly = y + 11.2 + row * 6.2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...palette.primary);
    doc.text(`[${item.code}]`, lx, ly);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...palette.slateText);
    doc.text(`${item.label}`, lx + 11, ly);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...palette.mutedText);
    doc.text(`— ${item.desc}`, lx + 11, ly + 3.2);
  });

  // ============================================================
  // HALAMAN 2 — DETAIL CAPAIAN TIGA PILAR CALISTUNG
  // ============================================================
  doc.addPage();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...palette.primary);
  doc.text('Detail Capaian Tiga Pilar Calistung', margin, 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.slateText);
  doc.text(
    `Evaluasi formatif berdasarkan observasi langsung selama periode ${data.monthName}.`,
    margin,
    31.5
  );

  const renderCategoryTable = (
    cat: IndicatorCategory,
    sectionTitle: string,
    headFill: RGB,
    altFill: RGB,
    startY: number
  ) => {
    const body = summary.rowsByCategory[cat].map((r) => [
      `${r.index}`,
      r.name,
      r.label,
      r.evidence,
    ]);

    autoTable(doc, {
      startY,
      margin: { top: 24, bottom: 18, left: margin, right: margin },
      head: [['No', sectionTitle, 'Tingkat Capaian', 'Catatan Observasi & Bukti Konkret']],
      body,
      theme: 'grid',
      rowPageBreak: 'avoid',
      headStyles: {
        fillColor: headFill,
        fontSize: 7.8,
        fontStyle: 'bold',
        textColor: [255, 255, 255],
        cellPadding: 2.5,
      },
      styles: {
        fontSize: 7.2,
        cellPadding: 2.2,
        textColor: palette.slateText,
        lineColor: palette.border,
        lineWidth: 0.2,
        valign: 'middle',
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 57, fontStyle: 'bold', textColor: palette.primary },
        2: { cellWidth: 42, fontStyle: 'bold', halign: 'center' },
        3: { cellWidth: 70 },
      },
      alternateRowStyles: { fillColor: altFill },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 2) {
          const text = String(hookData.cell.raw || '');
          if (text.startsWith('BSB')) {
            hookData.cell.styles.textColor = [22, 101, 52];
            hookData.cell.styles.fillColor = [240, 253, 244];
          } else if (text.startsWith('BSH')) {
            hookData.cell.styles.textColor = [30, 64, 175];
            hookData.cell.styles.fillColor = [239, 246, 255];
          } else if (text.startsWith('MB')) {
            hookData.cell.styles.textColor = [180, 83, 9];
            hookData.cell.styles.fillColor = [255, 251, 235];
          } else if (text.startsWith('BB')) {
            hookData.cell.styles.textColor = [190, 18, 60];
            hookData.cell.styles.fillColor = [255, 241, 242];
          } else {
            hookData.cell.styles.textColor = palette.mutedText;
          }
        }
      },
    });
  };

  renderCategoryTable(
    'membaca',
    'A. Aspek Literasi & Membaca Fonik',
    palette.primary,
    palette.surfaceTint,
    35.5
  );

  let nextTableY = (doc as any).lastAutoTable.finalY + 5;
  if (nextTableY > pageHeight - 48) {
    doc.addPage();
    nextTableY = 25;
  }
  renderCategoryTable(
    'menulis',
    'B. Aspek Motorik Halus & Menulis Rapi',
    palette.secondary,
    palette.surfaceWarm,
    nextTableY
  );

  nextTableY = (doc as any).lastAutoTable.finalY + 5;
  if (nextTableY > pageHeight - 48) {
    doc.addPage();
    nextTableY = 25;
  }
  renderCategoryTable(
    'berhitung',
    'C. Aspek Logika Angka & Berhitung',
    palette.deepSuccess,
    palette.surfaceSuccess,
    nextTableY
  );

  // ============================================================
  // HALAMAN AKHIR — CATATAN TUTOR, REKOMENDASI & PENGESAHAN
  // ============================================================
  doc.addPage();

  let blockY = 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...palette.primary);
  doc.text('Catatan Tutor & Panduan Pendampingan di Rumah', margin, blockY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.slateText);
  doc.text(
    'Sinergi bimbingan antara tutor les dan keluarga untuk mengoptimalkan potensi ananda.',
    margin,
    blockY + 5.5
  );

  blockY += 11;

  const drawNoteBox = (
    title: string,
    body: string,
    fillColor: RGB,
    accentColor: RGB,
    titleColor: RGB
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const lines = doc.splitTextToSize(body, contentWidth - 10);
    const boxH = Math.max(19, lines.length * 4.1 + 11.5);

    if (blockY + boxH > safeBottomY) {
      doc.addPage();
      blockY = 25;
    }

    doc.setFillColor(...fillColor);
    doc.roundedRect(margin, blockY, contentWidth, boxH, palette.radius, palette.radius, 'F');
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, blockY, contentWidth, boxH, palette.radius, palette.radius, 'S');

    // Left accent stripe
    doc.setFillColor(...accentColor);
    doc.rect(margin, blockY, 1.5, boxH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(...titleColor);
    doc.text(title, margin + 5, blockY + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...palette.slateText);
    doc.text(lines, margin + 5, blockY + 11.5);

    blockY += boxH + 4;
  };

  drawNoteBox(
    '1. Karakter & Hal yang Sudah Dikuasai Ananda',
    data.customNotes?.studentStrengths?.trim() ||
      'Ananda menunjukkan daya fokus yang semakin baik, ceria saat dikenalkan materi baru, serta berani mencoba mengeja dan berhitung secara mandiri.',
    palette.surfaceSuccess,
    palette.deepSuccess,
    palette.deepSuccess
  );

  drawNoteBox(
    '2. Kemampuan yang Terus Dilatih Bersama',
    data.customNotes?.focusAreas?.trim() ||
      'Pembiasaan posisi memegang pensil (tripod grip) secara rileks agar jemari ananda tidak cepat lelah, serta melatih ketelitian membedakan huruf atau angka yang mirip.',
    palette.surfaceWarm,
    palette.accent,
    palette.primary
  );

  drawNoteBox(
    '3. Ide Aktivitas Menyenangkan di Rumah (10–15 Menit/Hari)',
    data.customNotes?.homeTips?.trim() ||
      '1. Tebak Kata Bergambar: Membaca buku cerita bergambar bersama 5–10 menit sebelum tidur.\n2. Motorik Halus: Menggunting pola sederhana atau bermain plastisin.\n3. Berhitung Nyata: Menghitung buah, sendok, atau mainan saat beraktivitas santai.',
    palette.surfaceInfo,
    palette.secondary,
    palette.primary
  );

  drawNoteBox(
    '4. Target Pembelajaran Bulan Berikutnya',
    data.customNotes?.nextMonthTargets?.trim() ||
      'Melatih kelancaran membaca rangkaian kata dengan intonasi wajar, menyalin kata secara rapi pada buku garis bantu, serta penguatan penjumlahan objek 1–10.',
    palette.white,
    palette.primary,
    palette.primary
  );

  // Signature & Seal Section (ensure room so never collides with boxes or footer)
  const signBlockHeight = 46;
  if (blockY + signBlockHeight > safeBottomY) {
    doc.addPage();
    blockY = 25;
  }

  const signY = Math.max(blockY + 4, safeBottomY - signBlockHeight);

  // Closing Quote Strip
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(...palette.mutedText);
  const quoteLines = doc.splitTextToSize(
    '"Setiap pencapaian ananda adalah buah dari ketekunan dan kasih sayang keluarga. Bougenville Course bangga bertumbuh bersama ananda."',
    contentWidth - 8
  );
  doc.text(quoteLines, pageWidth / 2, signY + 3, { align: 'center' });

  const sigRowY = signY + 12;
  const sigColW = contentWidth / 3;
  const leftCenterX = margin + sigColW / 2;
  const centerX = pageWidth / 2;
  const rightCenterX = pageWidth - margin - sigColW / 2;

  // Left: Orang Tua / Wali
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.slateText);
  doc.text('Mengetahui,', leftCenterX, sigRowY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...palette.primary);
  doc.text('Orang Tua / Wali Siswa', leftCenterX, sigRowY + 4.5, { align: 'center' });

  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.35);
  doc.line(leftCenterX - 24, sigRowY + 22, leftCenterX + 24, sigRowY + 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.slateText);
  doc.text(
    `( ${data.student.parent?.full_name || 'Ayah / Bunda Murid'} )`,
    leftCenterX,
    sigRowY + 26.5,
    { align: 'center' }
  );

  // Center: Official Stamp Seal
  const stampY = sigRowY + 13;
  let stampRendered = false;
  if (data.stampImageUrl) {
    try {
      doc.addImage(data.stampImageUrl, 'PNG', centerX - 11.5, stampY - 11.5, 23, 23);
      stampRendered = true;
    } catch (e) {
      console.warn('Failed to render custom stamp image, using vector seal fallback', e);
    }
  }

  if (!stampRendered) {
    doc.setDrawColor(...palette.primary);
    doc.setLineWidth(0.6);
    doc.circle(centerX, stampY, 11.5, 'S');
    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.3);
    doc.circle(centerX, stampY, 9.6, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.6);
    doc.setTextColor(...palette.primary);
    doc.text('BOUGENVILLE COURSE', centerX, stampY - 3.5, { align: 'center' });
    doc.setFontSize(4.8);
    doc.setTextColor(...palette.accent);
    doc.text('TERVERIFIKASI', centerX, stampY + 0.5, { align: 'center' });
    doc.setFontSize(5.2);
    doc.setTextColor(...palette.slateText);
    doc.text('RAPOR BULANAN', centerX, stampY + 4.2, { align: 'center' });
  }

  // Right: Tutor Pembimbing
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.slateText);
  doc.text(`Diterbitkan: ${data.generatedDate}`, rightCenterX, sigRowY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...palette.primary);
  doc.text('Tutor Pembimbing', rightCenterX, sigRowY + 4.5, { align: 'center' });

  if (data.tutorSignatureUrl) {
    try {
      doc.addImage(data.tutorSignatureUrl, 'PNG', rightCenterX - 16, sigRowY + 6.5, 32, 13.5);
    } catch (e) {
      console.warn('Failed to render tutor signature image in PDF', e);
    }
  }

  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.35);
  doc.line(rightCenterX - 24, sigRowY + 22, rightCenterX + 24, sigRowY + 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.primary);
  doc.text(data.tutorName, rightCenterX, sigRowY + 26.5, { align: 'center' });

  // ============================================================
  // RENDER HEADER & FOOTER CONSISTENTLY ACROSS ALL ACTUAL PAGES
  // ============================================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Top brand bar
    doc.setFillColor(...palette.primary);
    doc.rect(margin, 7, contentWidth, 1.2, 'F');

    // Left: Brand Name + Tagline (2 crisp lines -> zero overlap)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...palette.primary);
    doc.text('BOUGENVILLE COURSE', margin, 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...palette.slateText);
    doc.text('Lembaga Les Privat Calistung • PAUD • TK • SD', margin, 16.5);

    // Right: Serial Number
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...palette.secondary);
    doc.text('LAPORAN PERKEMBANGAN BULANAN', pageWidth - margin, 12.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...palette.mutedText);
    doc.text(`Dokumen: ${serialNo}`, pageWidth - margin, 16.5, { align: 'right' });

    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.3);
    doc.line(margin, 19, pageWidth - margin, 19);

    // Footer
    doc.setDrawColor(...palette.border);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...palette.mutedText);
    doc.text(
      `Rapor Belajar • ${data.student.full_name} (${data.monthName}) • Bougenville Course`,
      margin,
      pageHeight - 8
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...palette.primary);
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  return doc;
}

// Backwards compatibility alias
export const generateReportPdf = (data: any) => {
  return generateMonthlyReportPdf({
    student: data.student,
    tutorName: data.tutorName,
    monthName: data.periodLabel || 'Oktober 2026',
    periodStart: data.periodStart || '2026-10-01',
    periodEnd: data.periodEnd || '2026-10-31',
    generatedDate:
      data.generatedDate ||
      new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
    sessions: data.sessions || [],
    indicators: data.indicators || [],
    customNotes: {
      generalNarrative: data.summaryNotes,
    },
  });
};
