import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const runAutoTable = (autoTable as unknown as { default?: typeof autoTable }).default || autoTable;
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
  monthName: string; // e.g. "Desember 2026"
  periodStart: string; // e.g. "2026-12-01"
  periodEnd: string; // e.g. "2026-12-31"
  generatedDate: string; // e.g. "3 Desember 2026"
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
    fallbackDesc: 'Mengenal huruf, bunyi fonik, serta merangkai suku kata menjadi kata bermakna.',
  },
  menulis: {
    title: 'B. Motorik Menulis',
    fallbackDesc: 'Kenyamanan posisi memegang pensil dan kerapian menyalin bentuk huruf.',
  },
  berhitung: {
    title: 'C. Logika Berhitung',
    fallbackDesc: 'Memahami simbol bilangan, menghitung benda konkret, dan konsep kuantitas.',
  },
};

function getAccessibleLabel(lvl: AssessmentLevel): string {
  switch (lvl) {
    case 'BSB':
      return 'BSB • Sangat Baik';
    case 'BSH':
      return 'BSH • Sesuai Harapan';
    case 'MB':
      return 'MB • Mulai Berkembang';
    case 'BB':
      return 'BB • Perlu Bimbingan';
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
      evidence: 'Menunggu jadwal evaluasi materi.',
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
          ? `Menonjol pada ${topIndicators.join(' dan ')}.`
          : `${assessed.length} dari ${rows.length} indikator terus distimulasi bertahap.`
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
  surfaceSoft: RGB;
  surfaceWarm: RGB;
  surfaceSuccess: RGB;
  surfaceInfo: RGB;
  deepSuccess: RGB;
  deepInfo: RGB;
  deepWarm: RGB;
  slateText: RGB;
  mutedText: RGB;
  border: RGB;
  hairline: RGB;
  white: RGB;
  radius: number;
}

function getThemePalette(theme: PdfReportTheme): ThemePalette {
  if (theme === 'prestasi_modern') {
    return {
      isModern: true,
      primary: [15, 23, 42],        // Slate-900
      secondary: [30, 64, 175],     // Royal Blue
      accent: [180, 83, 9],         // Amber Gold
      surfaceTint: [241, 245, 249], // Slate-100
      surfaceSoft: [248, 250, 252], // Slate-50
      surfaceWarm: [255, 251, 235], // Amber-50
      surfaceSuccess: [240, 253, 244],
      surfaceInfo: [239, 246, 255],
      deepSuccess: [21, 128, 61],
      deepInfo: [29, 78, 216],
      deepWarm: [180, 83, 9],
      slateText: [51, 65, 85],
      mutedText: [100, 116, 139],
      border: [203, 213, 225],
      hairline: [226, 232, 240],
      white: [255, 255, 255],
      radius: 1.5,
    };
  }

  return {
    isModern: false,
    primary: [23, 54, 93],         // Navy Ink
    secondary: [13, 148, 136],     // Calm Teal
    accent: [217, 119, 6],         // Warm Honey
    surfaceTint: [239, 246, 255],  // Soft Blue
    surfaceSoft: [248, 250, 252],  // Neutral Light
    surfaceWarm: [255, 248, 235],  // Warm Cream
    surfaceSuccess: [236, 253, 245],
    surfaceInfo: [239, 246, 255],
    deepSuccess: [21, 128, 61],
    deepInfo: [23, 54, 93],
    deepWarm: [180, 83, 9],
    slateText: [51, 65, 85],
    mutedText: [100, 116, 139],
    border: [216, 224, 234],
    hairline: [234, 239, 245],
    white: [255, 255, 255],
    radius: 2.2,
  };
}

function levelBadgeColors(level: AssessmentLevel, palette: ThemePalette): { bg: RGB; text: RGB } {
  switch (level) {
    case 'BSB':
      return { bg: [220, 252, 231], text: [21, 128, 61] };
    case 'BSH':
      return { bg: [219, 234, 254], text: [29, 78, 216] };
    case 'MB':
      return { bg: [254, 243, 199], text: [180, 83, 9] };
    case 'BB':
      return { bg: [255, 228, 230], text: [190, 18, 60] };
    default:
      return { bg: [241, 245, 249], text: palette.mutedText };
  }
}

export function generateMonthlyReportPdf(data: MonthlyReportData): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const theme = data.theme || 'ceria_pastel';
  const palette = getThemePalette(theme);
  const summary = computeReportSummary(data.sessions, data.indicators);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2; // 178mm
  const safeBottomY = pageHeight - 19;

  const serialNo = `BC/RP-BLN/${data.student.student_code}/${data.monthName
    .replace(/\s+/g, '-')
    .toUpperCase()}`;

  // ============================================================
  // HALAMAN 1 — COVER RINGKAS & IKHTISAR CAPAIAN
  // ============================================================
  // Clean Letterhead starts at y=9, divider at y=22, body starts at y=27
  let y = 27;

  // 1. Hero Title Card (clean rounded border + inset left accent pill)
  const heroH = 22;
  doc.setFillColor(...palette.surfaceTint);
  doc.roundedRect(margin, y, contentWidth, heroH, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.28);
  doc.roundedRect(margin, y, contentWidth, heroH, palette.radius, palette.radius, 'S');

  // Inset rounded accent pill on the left (never overflows rounded corners)
  doc.setFillColor(...palette.primary);
  doc.roundedRect(margin + 3.2, y + 3.5, 1.4, heroH - 7, 0.7, 0.7, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...palette.secondary);
  doc.text(
    palette.isModern ? 'LAPORAN EVALUASI AKADEMIK BULANAN' : 'RAPOR PERKEMBANGAN BELAJAR CALISTUNG',
    margin + 7.5,
    y + 6.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(...palette.primary);
  doc.text('Laporan Perkembangan Siswa', margin + 7.5, y + 12.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.slateText);
  const heroSub = doc.splitTextToSize(
    `Ananda ${data.student.full_name}  •  Jenjang ${data.student.education_level}`,
    contentWidth - 58
  );
  doc.text(heroSub[0] || '', margin + 7.5, y + 18);

  // Right Period & Publish Pill inside Hero Card
  const pillW = 46;
  const pillX = pageWidth - margin - pillW - 3.5;
  doc.setFillColor(...palette.white);
  doc.roundedRect(pillX, y + 3.2, pillW, heroH - 6.4, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(pillX, y + 3.2, pillW, heroH - 6.4, palette.radius, palette.radius, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...palette.mutedText);
  doc.text('PERIODE LAPORAN', pillX + pillW / 2, y + 7.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...palette.primary);
  doc.text(data.monthName, pillX + pillW / 2, y + 13.2, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(...palette.mutedText);
  doc.text(`Terbit: ${data.generatedDate}`, pillX + pillW / 2, y + 17.2, { align: 'center' });

  y += heroH + 5.5;

  // 2. Two-Column Identity & Session Overview (Clean Hairline Rows)
  const colGap = 5;
  const colW = (contentWidth - colGap) / 2;
  const leftRows = [
    { k: 'Nama Lengkap', v: data.student.full_name },
    { k: 'Nomor Induk', v: data.student.student_code },
    { k: 'Orang Tua / Wali', v: data.student.parent?.full_name || 'Ayah / Bunda Murid' },
    { k: 'Tutor Pembimbing', v: data.tutorName },
  ];
  const rightRows = [
    {
      k: 'Sesi Terlaksana',
      v:
        summary.completedSessions > 0
          ? `${summary.completedSessions} Pertemuan (Final)`
          : 'Belum ada sesi final',
    },
    {
      k: 'Total Durasi',
      v:
        summary.totalDurationMinutes > 0
          ? `${summary.totalDurationMinutes} Menit`
          : 'Mengikuti jadwal aktif',
    },
    {
      k: 'Status Evaluasi',
      v: summary.completedSessions > 0 ? 'Tercatat & Terverifikasi' : 'Acuan Target Jenjang',
    },
    { k: 'Program Belajar', v: 'Calistung (Baca, Tulis, Hitung)' },
  ];

  const labelOffset = 31;
  const valueMaxW = colW - labelOffset - 5;

  const calcBoxHeight = (rows: { k: string; v: string }[]) => {
    let h = 11.5;
    doc.setFontSize(7.6);
    rows.forEach((r) => {
      const wrapped = doc.splitTextToSize(r.v, valueMaxW);
      h += Math.max(1, wrapped.length) * 3.9 + 2.4;
    });
    return h + 1.5;
  };

  const infoBoxH = Math.max(calcBoxHeight(leftRows), calcBoxHeight(rightRows), 38);

  const drawInfoCard = (x: number, title: string, rows: { k: string; v: string }[]) => {
    doc.setFillColor(...palette.white);
    doc.roundedRect(x, y, colW, infoBoxH, palette.radius, palette.radius, 'F');
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.28);
    doc.roundedRect(x, y, colW, infoBoxH, palette.radius, palette.radius, 'S');

    // Soft card header strip
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...palette.primary);
    doc.text(title, x + 4.5, y + 6.4);

    doc.setDrawColor(...palette.hairline);
    doc.setLineWidth(0.25);
    doc.line(x + 4.5, y + 8.8, x + colW - 4.5, y + 8.8);

    let ry = y + 13.4;
    rows.forEach((r, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...palette.mutedText);
      doc.text(r.k, x + 4.5, ry);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...palette.slateText);
      const wrapped = doc.splitTextToSize(r.v, valueMaxW);
      doc.text(wrapped, x + labelOffset, ry);

      const rowAdvance = Math.max(1, wrapped.length) * 3.9 + 2.4;
      if (idx < rows.length - 1) {
        doc.setDrawColor(...palette.hairline);
        doc.setLineWidth(0.15);
        doc.line(x + 4.5, ry + rowAdvance - 1.5, x + colW - 4.5, ry + rowAdvance - 1.5);
      }
      ry += rowAdvance;
    });
  };

  drawInfoCard(margin, 'Identitas Siswa & Wali Murid', leftRows);
  drawInfoCard(margin + colW + colGap, 'Ringkasan Pertemuan Bulanan', rightRows);

  y += infoBoxH + 6;

  // 3. Ikhtisar Tiga Pilar Calistung (Progress Bar + Badge Pill + Clean Padding)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...palette.primary);
  doc.text('Ikhtisar Capaian Tiga Pilar Calistung', margin, y);
  y += 3.5;

  const cardGap = 4.5;
  const cardW = (contentWidth - cardGap * 2) / 3;
  const pillarConfigs: Array<{
    cat: IndicatorCategory;
    bg: RGB;
    stripe: RGB;
  }> = [
    { cat: 'membaca', bg: palette.surfaceInfo, stripe: palette.primary },
    { cat: 'menulis', bg: palette.surfaceWarm, stripe: palette.accent },
    { cat: 'berhitung', bg: palette.surfaceSuccess, stripe: palette.deepSuccess },
  ];

  const pillarMeasured = pillarConfigs.map((cfg) => {
    const catSum = summary.categories[cfg.cat];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const descLines = doc.splitTextToSize(catSum.description, cardW - 8);
    const neededH = 27 + descLines.length * 3.5 + 3.5;
    return { cfg, catSum, descLines, neededH };
  });

  const maxPillarH = Math.max(...pillarMeasured.map((p) => p.neededH), 39);

  pillarMeasured.forEach(({ cfg, catSum, descLines }, idx) => {
    const cx = margin + idx * (cardW + cardGap);
    doc.setFillColor(...cfg.bg);
    doc.roundedRect(cx, y, cardW, maxPillarH, palette.radius, palette.radius, 'F');
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(cx, y, cardW, maxPillarH, palette.radius, palette.radius, 'S');

    // Inset top pill accent (fits inside rounded card)
    doc.setFillColor(...cfg.stripe);
    doc.roundedRect(cx + 4, y + 3, 14, 1.3, 0.6, 0.6, 'F');

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...palette.primary);
    doc.text(catSum.title, cx + 4, y + 8.6);

    // Status Pill Badge
    const lvlColor = levelBadgeColors(catSum.dominantLevel, palette);
    const pillText =
      catSum.dominantLevel !== 'UNASSESSED'
        ? `${catSum.dominantLevel} • ${catSum.statusLabel}`
        : 'Belum Dinilai';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    const badgeW = Math.min(cardW - 8, doc.getTextWidth(pillText) + 5);
    doc.setFillColor(...lvlColor.bg);
    doc.roundedRect(cx + 4, y + 10.6, badgeW, 5, 1.2, 1.2, 'F');
    doc.setTextColor(...lvlColor.text);
    doc.text(pillText, cx + 6.5, y + 14.1);

    // Progress Bar (score out of 4.0)
    const barY = y + 18.2;
    const barW = cardW - 18;
    const ratio = catSum.averageScore > 0 ? Math.min(1, catSum.averageScore / 4) : 0;
    doc.setFillColor(...palette.white);
    doc.roundedRect(cx + 4, barY, barW, 2.2, 1, 1, 'F');
    if (ratio > 0) {
      doc.setFillColor(...cfg.stripe);
      doc.roundedRect(cx + 4, barY, Math.max(2.5, barW * ratio), 2.2, 1, 1, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...palette.slateText);
    const scoreStr = catSum.averageScore > 0 ? `${catSum.averageScore.toFixed(1)}/4` : `${catSum.assessedCount}/${catSum.totalCount}`;
    doc.text(scoreStr, cx + cardW - 4, barY + 2, { align: 'right' });

    // Description
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...palette.slateText);
    doc.text(descLines, cx + 4, y + 24.5);
  });

  y += maxPillarH + 5.5;

  // 4. Narasi Perkembangan (Auto-fit, Never Truncates)
  const defaultNarrative = `Selama periode belajar bulan ${data.monthName}, ananda ${data.student.full_name} menunjukkan semangat belajar yang positif. Setiap pertemuan difokuskan pada penguatan kemampuan membaca, kelenturan menulis, serta logika berhitung dasar secara menyenangkan. Terima kasih kepada Ayah dan Bunda atas dukungan hangat di rumah.`;
  const narrativeText = data.customNotes?.generalNarrative?.trim() || defaultNarrative;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const splitNarrative = doc.splitTextToSize(narrativeText, contentWidth - 13);
  const legendH = 26;
  const idealNarrativeH = Math.max(23, splitNarrative.length * 4.1 + 12.5);
  const availableBeforeLegend = safeBottomY - y - legendH - 5;
  const narrativeH = Math.min(idealNarrativeH, Math.max(23, availableBeforeLegend));

  doc.setFillColor(...palette.white);
  doc.roundedRect(margin, y, contentWidth, narrativeH, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.28);
  doc.roundedRect(margin, y, contentWidth, narrativeH, palette.radius, palette.radius, 'S');

  // Inset vertical stripe
  doc.setFillColor(...palette.secondary);
  doc.roundedRect(margin + 3.2, y + 3.5, 1.3, narrativeH - 7, 0.6, 0.6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...palette.primary);
  doc.text('Narasi Perkembangan Periode Ini', margin + 7.5, y + 6.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...palette.slateText);
  const maxFitLines = Math.max(2, Math.floor((narrativeH - 11.5) / 4.1));
  doc.text(splitNarrative.slice(0, maxFitLines), margin + 7.5, y + 12.2);

  y += narrativeH + 5;

  // 5. Panduan Skala Capaian Pembelajaran (Colored Pills 2x2 Grid)
  if (y + legendH > safeBottomY) {
    doc.addPage();
    y = 27;
  }

  doc.setFillColor(...palette.surfaceSoft);
  doc.roundedRect(margin, y, contentWidth, legendH, palette.radius, palette.radius, 'F');
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(margin, y, contentWidth, legendH, palette.radius, palette.radius, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...palette.primary);
  doc.text('Panduan Skala Capaian Pembelajaran Calistung', margin + 4.5, y + 5.8);

  const legendItems: Array<{ code: AssessmentLevel; label: string; desc: string }> = [
    { code: 'BSB', label: 'Berkembang Sangat Baik', desc: 'Mandiri & percaya diri' },
    { code: 'BSH', label: 'Berkembang Sesuai Harapan', desc: 'Tuntas sesuai tahap usia' },
    { code: 'MB', label: 'Mulai Berkembang', desc: 'Perlu stimulasi bertahap' },
    { code: 'BB', label: 'Belum Berkembang', desc: 'Perlu pendampingan rutin' },
  ];

  const legColW = (contentWidth - 9) / 2;
  legendItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const lx = margin + 4.5 + col * legColW;
    const ly = y + 9.5 + row * 7.5;
    const colors = levelBadgeColors(item.code, palette);

    doc.setFillColor(...colors.bg);
    doc.roundedRect(lx, ly, 10.5, 4.6, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...colors.text);
    doc.text(item.code, lx + 5.25, ly + 3.2, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...palette.primary);
    doc.text(item.label, lx + 12.5, ly + 3.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...palette.mutedText);
    doc.text(item.desc, lx + 12.5, ly + 6.1);
  });

  // ============================================================
  // HALAMAN 2 — DETAIL CAPAIAN TIGA PILAR & RIWAYAT SESI
  // ============================================================
  doc.addPage();
  let page2Y = 27;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...palette.primary);
  doc.text('Detail Capaian Tiga Pilar Calistung', margin, page2Y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...palette.slateText);
  doc.text(
    `Evaluasi formatif berdasarkan observasi langsung selama periode ${data.monthName}.`,
    margin,
    page2Y + 5
  );
  page2Y += 9.5;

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

    runAutoTable(doc, {
      startY,
      margin: { top: 26, bottom: 20, left: margin, right: margin },
      head: [['No', sectionTitle, 'Tingkat Capaian', 'Catatan Observasi & Bukti Konkret']],
      body,
      theme: 'grid',
      rowPageBreak: 'avoid',
      headStyles: {
        fillColor: headFill,
        fontSize: 7.6,
        fontStyle: 'bold',
        textColor: [255, 255, 255],
        cellPadding: { top: 2.6, bottom: 2.6, left: 2.5, right: 2.5 },
        lineColor: headFill,
        lineWidth: 0.1,
      },
      styles: {
        fontSize: 7.2,
        cellPadding: { top: 2.3, bottom: 2.3, left: 2.5, right: 2.5 },
        textColor: palette.slateText,
        lineColor: palette.border,
        lineWidth: 0.18,
        valign: 'middle',
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center', textColor: palette.mutedText },
        1: { cellWidth: 56, fontStyle: 'bold', textColor: palette.primary },
        2: { cellWidth: 38, fontStyle: 'bold', halign: 'center' },
        3: { cellWidth: 74 },
      },
      alternateRowStyles: { fillColor: altFill },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 2) {
          const text = String(hookData.cell.raw || '');
          if (text.startsWith('BSB')) {
            hookData.cell.styles.textColor = [21, 128, 61];
            hookData.cell.styles.fillColor = [240, 253, 244];
          } else if (text.startsWith('BSH')) {
            hookData.cell.styles.textColor = [29, 78, 216];
            hookData.cell.styles.fillColor = [239, 246, 255];
          } else if (text.startsWith('MB')) {
            hookData.cell.styles.textColor = [180, 83, 9];
            hookData.cell.styles.fillColor = [255, 251, 235];
          } else if (text.startsWith('BB')) {
            hookData.cell.styles.textColor = [190, 18, 60];
            hookData.cell.styles.fillColor = [255, 241, 242];
          } else {
            hookData.cell.styles.textColor = palette.mutedText;
            hookData.cell.styles.fontStyle = 'normal';
          }
        }
        if (hookData.section === 'body' && hookData.column.index === 3) {
          const text = String(hookData.cell.raw || '');
          if (text === 'Menunggu jadwal evaluasi materi.') {
            hookData.cell.styles.textColor = palette.mutedText;
            hookData.cell.styles.fontStyle = 'italic';
          }
        }
      },
    });
  };

  renderCategoryTable(
    'membaca',
    'A. Aspek Literasi & Membaca Fonik',
    palette.primary,
    palette.surfaceSoft,
    page2Y
  );

  let nextTableY = (doc as any).lastAutoTable.finalY + 5.5;
  if (nextTableY > pageHeight - 52) {
    doc.addPage();
    nextTableY = 27;
  }
  renderCategoryTable(
    'menulis',
    'B. Aspek Motorik Halus & Menulis Rapi',
    palette.secondary,
    palette.surfaceSoft,
    nextTableY
  );

  nextTableY = (doc as any).lastAutoTable.finalY + 5.5;
  if (nextTableY > pageHeight - 52) {
    doc.addPage();
    nextTableY = 27;
  }
  renderCategoryTable(
    'berhitung',
    'C. Aspek Logika Angka & Berhitung',
    palette.deepSuccess,
    palette.surfaceSoft,
    nextTableY
  );

  // Optional Session History Log if sessions exist
  if (data.sessions.length > 0) {
    nextTableY = (doc as any).lastAutoTable.finalY + 6.5;
    if (nextTableY > pageHeight - 50) {
      doc.addPage();
      nextTableY = 27;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...palette.primary);
    doc.text('Riwayat Pertemuan Terlaksana Bulan Ini', margin, nextTableY);

    const sortedAsc = [...data.sessions].sort(
      (a, b) => new Date(a.session_date).getTime() - new Date(b.session_date).getTime()
    );

    runAutoTable(doc, {
      startY: nextTableY + 3,
      margin: { top: 26, bottom: 20, left: margin, right: margin },
      head: [['No', 'Tanggal', 'Materi Pembelajaran', 'Durasi', 'Capaian Utama']],
      body: sortedAsc.map((ses, idx) => [
        `${idx + 1}`,
        new Date(ses.session_date).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        ses.material,
        `${ses.duration_minutes} mnt`,
        ses.achievements?.trim() || ses.teacher_notes?.trim() || 'Sesi berjalan lancar',
      ]),
      theme: 'grid',
      rowPageBreak: 'avoid',
      headStyles: {
        fillColor: palette.primary,
        fontSize: 7.4,
        fontStyle: 'bold',
        textColor: [255, 255, 255],
        cellPadding: 2.3,
      },
      styles: {
        fontSize: 7.1,
        cellPadding: 2.1,
        textColor: palette.slateText,
        lineColor: palette.border,
        lineWidth: 0.18,
        valign: 'middle',
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center', textColor: palette.mutedText },
        1: { cellWidth: 28 },
        2: { cellWidth: 53, fontStyle: 'bold', textColor: palette.primary },
        3: { cellWidth: 18, halign: 'center' },
        4: { cellWidth: 70 },
      },
      alternateRowStyles: { fillColor: palette.surfaceSoft },
    });
  }

  // ============================================================
  // HALAMAN AKHIR — CATATAN TUTOR, REKOMENDASI & PENGESAHAN
  // ============================================================
  doc.addPage();

  let blockY = 27;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...palette.primary);
  doc.text('Catatan Tutor & Panduan Pendampingan di Rumah', margin, blockY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...palette.slateText);
  doc.text(
    'Sinergi bimbingan antara tutor les dan keluarga untuk mengoptimalkan potensi ananda.',
    margin,
    blockY + 5
  );

  blockY += 10.5;

  const drawNoteBox = (
    num: string,
    title: string,
    body: string,
    fillColor: RGB,
    accentColor: RGB,
    titleColor: RGB
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const lines = doc.splitTextToSize(body, contentWidth - 15);
    const boxH = Math.max(20, lines.length * 4.1 + 13);

    if (blockY + boxH > safeBottomY) {
      doc.addPage();
      blockY = 27;
    }

    doc.setFillColor(...fillColor);
    doc.roundedRect(margin, blockY, contentWidth, boxH, palette.radius, palette.radius, 'F');
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.26);
    doc.roundedRect(margin, blockY, contentWidth, boxH, palette.radius, palette.radius, 'S');

    // Number circle badge
    doc.setFillColor(...accentColor);
    doc.circle(margin + 6.5, blockY + 6.2, 2.7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...palette.white);
    doc.text(num, margin + 6.5, blockY + 7.1, { align: 'center' });

    // Card title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...titleColor);
    doc.text(title, margin + 11.5, blockY + 7);

    // Body text
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...palette.slateText);
    doc.text(lines, margin + 11.5, blockY + 12.6);

    blockY += boxH + 4.2;
  };

  drawNoteBox(
    '1',
    'Karakter & Hal yang Sudah Dikuasai Ananda',
    data.customNotes?.studentStrengths?.trim() ||
      'Ananda menunjukkan daya fokus yang semakin baik, ceria saat dikenalkan materi baru, serta berani mencoba mengeja dan berhitung secara mandiri.',
    palette.surfaceSuccess,
    palette.deepSuccess,
    palette.deepSuccess
  );

  drawNoteBox(
    '2',
    'Kemampuan yang Terus Dilatih Bersama',
    data.customNotes?.focusAreas?.trim() ||
      'Pembiasaan posisi memegang pensil (tripod grip) secara rileks agar jemari ananda tidak cepat lelah, serta melatih ketelitian membedakan huruf atau angka yang mirip.',
    palette.surfaceWarm,
    palette.accent,
    palette.deepWarm
  );

  drawNoteBox(
    '3',
    'Ide Aktivitas Menyenangkan di Rumah (10–15 Menit/Hari)',
    data.customNotes?.homeTips?.trim() ||
      '1. Tebak Kata Bergambar: Membaca buku cerita bergambar bersama 5–10 menit sebelum tidur.\n2. Motorik Halus: Menggunting pola sederhana atau bermain plastisin.\n3. Berhitung Nyata: Menghitung buah, sendok, atau mainan saat beraktivitas santai.',
    palette.surfaceInfo,
    palette.secondary,
    palette.primary
  );

  drawNoteBox(
    '4',
    'Target Pembelajaran Bulan Berikutnya',
    data.customNotes?.nextMonthTargets?.trim() ||
      'Melatih kelancaran membaca rangkaian kata dengan intonasi wajar, menyalin kata secara rapi pada buku garis bantu, serta penguatan penjumlahan objek 1–10.',
    palette.white,
    palette.primary,
    palette.primary
  );

  // Signature & Official Verification Block
  const signBlockHeight = 50;
  if (blockY + signBlockHeight > safeBottomY) {
    doc.addPage();
    blockY = 27;
  }

  const signY = Math.max(blockY + 4, safeBottomY - signBlockHeight);

  // Quote box
  doc.setFillColor(...palette.surfaceSoft);
  doc.roundedRect(margin, signY, contentWidth, 9.5, palette.radius, palette.radius, 'F');
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.3);
  doc.setTextColor(...palette.slateText);
  doc.text(
    '"Setiap pencapaian ananda adalah buah dari ketekunan dan kasih sayang keluarga. Bougenville Course bangga bertumbuh bersama ananda."',
    pageWidth / 2,
    signY + 5.8,
    { align: 'center' }
  );

  const sigRowY = signY + 15.5;
  const sigColW = contentWidth / 3;
  const leftCenterX = margin + sigColW / 2;
  const centerX = pageWidth / 2;
  const rightCenterX = pageWidth - margin - sigColW / 2;

  // Left: Orang Tua / Wali
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...palette.mutedText);
  doc.text('Mengetahui,', leftCenterX, sigRowY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...palette.primary);
  doc.text('Orang Tua / Wali Siswa', leftCenterX, sigRowY + 4.3, { align: 'center' });

  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.35);
  doc.line(leftCenterX - 24, sigRowY + 23, leftCenterX + 24, sigRowY + 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...palette.slateText);
  const parentNameLines = doc.splitTextToSize(
    data.student.parent?.full_name || 'Ayah / Bunda Murid',
    sigColW - 6
  );
  doc.text(parentNameLines[0] || '', leftCenterX, sigRowY + 27.5, { align: 'center' });

  // Center: Official Stamp Seal
  const stampY = sigRowY + 13.5;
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
    doc.setLineWidth(0.28);
    doc.circle(centerX, stampY, 9.6, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...palette.primary);
    doc.text('BOUGENVILLE COURSE', centerX, stampY - 3.3, { align: 'center' });
    doc.setFontSize(4.7);
    doc.setTextColor(...palette.accent);
    doc.text('TERVERIFIKASI', centerX, stampY + 0.6, { align: 'center' });
    doc.setFontSize(5);
    doc.setTextColor(...palette.slateText);
    doc.text('RAPOR BULANAN', centerX, stampY + 4.3, { align: 'center' });
  }

  // Right: Tutor Pembimbing
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...palette.mutedText);
  doc.text(`Diterbitkan: ${data.generatedDate}`, rightCenterX, sigRowY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...palette.primary);
  doc.text('Tutor Pembimbing', rightCenterX, sigRowY + 4.3, { align: 'center' });

  if (data.tutorSignatureUrl) {
    try {
      doc.addImage(data.tutorSignatureUrl, 'PNG', rightCenterX - 16, sigRowY + 6.5, 32, 14);
    } catch (e) {
      console.warn('Failed to render tutor signature image in PDF', e);
    }
  }

  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.35);
  doc.line(rightCenterX - 24, sigRowY + 23, rightCenterX + 24, sigRowY + 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...palette.primary);
  const tutorNameLines = doc.splitTextToSize(data.tutorName, sigColW - 6);
  doc.text(tutorNameLines[0] || '', rightCenterX, sigRowY + 27.5, { align: 'center' });

  // ============================================================
  // CONSISTENT HEADER & FOOTER ACROSS ALL PAGES
  // ============================================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Top accent bar
    doc.setFillColor(...palette.primary);
    doc.roundedRect(margin, 7, contentWidth, 1.3, 0.6, 0.6, 'F');

    // Monogram emblem (BC)
    doc.setFillColor(...palette.primary);
    doc.roundedRect(margin, 10.5, 8.5, 8.5, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...palette.white);
    doc.text('BC', margin + 4.25, 16, { align: 'center' });

    // Brand Title & Subtitle
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...palette.primary);
    doc.text('BOUGENVILLE COURSE', margin + 11, 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...palette.mutedText);
    doc.text('Lembaga Les Privat Calistung  •  PAUD  •  TK  •  SD', margin + 11, 18);

    // Right: Document ID
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...palette.secondary);
    doc.text('LAPORAN PERKEMBANGAN BULANAN', pageWidth - margin, 14, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...palette.mutedText);
    doc.text(`No. Dok: ${serialNo}`, pageWidth - margin, 18, { align: 'right' });

    doc.setDrawColor(...palette.hairline);
    doc.setLineWidth(0.3);
    doc.line(margin, 21.5, pageWidth - margin, 21.5);

    // Footer
    doc.setDrawColor(...palette.hairline);
    doc.setLineWidth(0.28);
    doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...palette.mutedText);
    doc.text(
      `Rapor Belajar  •  ${data.student.full_name} (${data.monthName})  •  Bougenville Course`,
      margin,
      pageHeight - 8.5
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...palette.primary);
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - margin, pageHeight - 8.5, {
      align: 'right',
    });
  }

  return doc;
}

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
