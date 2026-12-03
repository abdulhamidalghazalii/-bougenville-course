import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const outDir = mkdtempSync(join(process.cwd(), '.tmp-pdf-check-'));
const outFile = join(outDir, 'pdfGenerator.mjs');

try {
  execFileSync(
    process.execPath,
    [
      'node_modules/esbuild/bin/esbuild',
      'src/lib/pdfGenerator.ts',
      '--bundle',
      '--platform=node',
      '--format=esm',
      '--packages=external',
      `--outfile=${outFile}`,
    ],
    { stdio: 'pipe' }
  );

  const { generateMonthlyReportPdf, computeReportSummary } = await import(pathToFileURL(outFile).href);

  const student = {
    id: 'stu-1',
    tutor_id: 'tut-1',
    student_code: 'SYF-2026-002',
    full_name: 'Carel Alberto Carlos',
    birth_date: '2020-05-10',
    education_level: 'TK A',
    status: 'active',
    created_at: '2026-12-01',
    updated_at: '2026-12-01',
    parent: {
      id: 'par-1',
      tutor_id: 'tut-1',
      full_name: 'Budi Santoso',
      whatsapp_number: '081234567890',
      relationship: 'Ayah',
      created_at: '2026-12-01',
    },
  };

  const indicators = [
    { id: 'ind-1', category: 'membaca', indicator_name: 'Mengenal huruf alfabet A-Z', order_index: 1, is_active: true },
    { id: 'ind-2', category: 'membaca', indicator_name: 'Mengenali bunyi fonik huruf', order_index: 2, is_active: true },
    { id: 'ind-3', category: 'menulis', indicator_name: 'Memegang alat tulis (Tripod Grip)', order_index: 1, is_active: true },
    { id: 'ind-4', category: 'berhitung', indicator_name: 'Mengenal simbol angka 1-20', order_index: 1, is_active: true },
  ];

  const sessions = [
    {
      id: 'ses-1',
      tutor_id: 'tut-1',
      student_id: 'stu-1',
      session_date: '2026-12-02',
      duration_minutes: 60,
      material: 'Pengenalan Huruf Vokal & Angka 1-10',
      achievements: 'Ananda lancar melafalkan huruf vokal A-I-U-E-O.',
      status: 'finalized',
      created_at: '2026-12-02',
      updated_at: '2026-12-02',
      assessments: [
        { id: 'a1', session_id: 'ses-1', indicator_id: 'ind-1', assessment_level: 'BSB', evidence_notes: 'Mandiri & cepat tepat.' },
        { id: 'a2', session_id: 'ses-1', indicator_id: 'ind-3', assessment_level: 'BSH', evidence_notes: 'Posisi pensil nyaman.' },
      ],
    },
  ];

  const summary = computeReportSummary(sessions, indicators);
  assert.equal(summary.completedSessions, 1);
  assert.equal(summary.categories.membaca.assessedCount, 1);

  for (const theme of ['ceria_pastel', 'prestasi_modern']) {
    const doc = generateMonthlyReportPdf({
      student,
      tutorName: 'Tutor Bougenville Course',
      monthName: 'Desember 2026',
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      generatedDate: '3 Desember 2026',
      sessions,
      indicators,
      theme,
    });
    assert.ok(doc.getNumberOfPages() >= 3, `Expected >= 3 pages for ${theme}`);
    const buf = Buffer.from(doc.output('arraybuffer'));
    assert.ok(buf.byteLength > 2000 && buf.byteLength < 150000, `Unexpected PDF byte size: ${buf.byteLength}`);
    if (theme === 'ceria_pastel') {
      writeFileSync(join(outDir, 'sample.pdf'), buf);
    }
  }

  // Also test empty sessions (0 sessions)
  const emptyDoc = generateMonthlyReportPdf({
    student,
    tutorName: 'Tutor Bougenville Course',
    monthName: 'Desember 2026',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-31',
    generatedDate: '3 Desember 2026',
    sessions: [],
    indicators,
  });
  assert.ok(emptyDoc.getNumberOfPages() >= 3);

  console.log('ALL_PDF_GENERATOR_CHECKS_PASSED');
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
