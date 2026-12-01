import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Minimal in-memory localStorage shim before importing store
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
};

const outDir = mkdtempSync(join(tmpdir(), 'syafa-check-'));
const outFile = join(outDir, 'store.mjs');

try {
  execFileSync(
    process.execPath,
    [
      'node_modules/esbuild/bin/esbuild',
      'src/lib/store.ts',
      '--bundle',
      '--platform=node',
      '--format=esm',
      `--outfile=${outFile}`,
      '--define:import.meta.env.VITE_SUPABASE_URL="https://your-project-id.supabase.co"',
      '--define:import.meta.env.VITE_SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."',
    ],
    { stdio: 'pipe' }
  );

  const { appStore } = await import(pathToFileURL(outFile).href);

  // 1. Tutor login & setup
  const tutorLogin = appStore.login('tutor@bougenvillecourse.id', 'tutor123');
  assert.equal(tutorLogin.success, true, 'Tutor should login');

  const student = appStore.createStudent({
    full_name: 'Alya Zahra',
    birth_date: '2020-04-12',
    education_level: 'TK A',
    parent_name: 'Bunda Sari',
    parent_whatsapp: '081234567890',
    parent_relationship: 'Ibu',
  });
  assert.ok(student.parent?.id, 'Student should have linked parent record');

  // Tutor must NOT be allowed to create parent portal account
  const tutorAttemptRes = appStore.upsertParentAccount({
    parent_id: student.parent.id,
    email: 'bunda.sari@example.com',
    password: 'password123',
    full_name: 'Bunda Sari',
  });
  assert.equal(tutorAttemptRes.success, false, 'Tutor should NOT be able to create parent account');

  // Admin creates parent portal account
  appStore.logout();
  const adminSetupLogin = appStore.login('admin@bougenvillecourse.id', 'admin123');
  assert.equal(adminSetupLogin.success, true, 'Admin should login');
  const parentAccRes = appStore.upsertParentAccount({
    parent_id: student.parent.id,
    email: 'bunda.sari@example.com',
    password: 'password123',
    full_name: 'Bunda Sari',
  });
  assert.equal(parentAccRes.success, true, 'Admin should create parent account');

  // Tutor logs back in to set availability, schedule, sessions, reports
  appStore.logout();
  appStore.login('tutor@bougenvillecourse.id', 'tutor123');

  // Set tutor availability
  const slotRes = appStore.saveTutorAvailabilitySlot({
    day_of_week: 3,
    start_time: '15:00',
    end_time: '17:00',
    note: 'Area Bekasi',
  });
  assert.equal(slotRes.success, true, 'Tutor should save availability slot');

  // Create schedule
  const sch = appStore.createSchedule({
    student_id: student.id,
    start_at: '2026-12-03T14:00:00+07:00',
    end_at: '2026-12-03T15:00:00+07:00',
    location: 'Rumah Siswa',
  });

  // Create 1 draft + 1 finalized session
  appStore.saveSession({
    student_id: student.id,
    session_date: '2026-12-01',
    duration_minutes: 60,
    material: 'Draft Materi Belum Final',
    status: 'draft',
  });
  appStore.saveSession({
    student_id: student.id,
    session_date: '2026-12-02',
    duration_minutes: 60,
    material: 'Mengenal Huruf Vokal A-I-U-E-O',
    achievements: 'Anak lancar melafalkan huruf vokal',
    status: 'finalized',
  });

  // Create 1 draft + 1 ready report
  appStore.saveReport({
    student_id: student.id,
    period_type: 'monthly',
    period_start: '2026-12-01',
    period_end: '2026-12-31',
    status: 'draft',
  });
  appStore.saveReport({
    student_id: student.id,
    period_type: 'monthly',
    period_start: '2026-12-01',
    period_end: '2026-12-31',
    status: 'ready',
    summary_notes: 'Perkembangan baik.',
  });

  // 2. Parent login & strict scoping checks
  appStore.logout();
  const parentLogin = appStore.login('bunda.sari@example.com', 'password123');
  assert.equal(parentLogin.success, true, 'Parent should login');
  assert.equal(parentLogin.user?.role, 'parent');

  const children = appStore.getParentChildren();
  assert.equal(children.length, 1, 'Parent should see 1 linked child');
  assert.equal(children[0].id, student.id);

  // Tutor isolation: parent cannot call tutor methods
  assert.equal(appStore.getTutorStudents().length, 0);

  // Finalized-only visibility
  const visibleSessions = appStore.getParentFinalizedSessions();
  assert.equal(visibleSessions.length, 1, 'Parent should only see finalized sessions');
  assert.equal(visibleSessions[0].material, 'Mengenal Huruf Vokal A-I-U-E-O');

  const visibleReports = appStore.getParentReports();
  assert.equal(visibleReports.length, 1, 'Parent should only see non-draft reports');

  // Tutor availability check
  const avail = appStore.getTutorAvailability(children[0].tutor_id);
  assert.equal(avail.length, 1);
  assert.equal(avail[0].day_of_week, 3);

  // Parent submits reschedule request
  const reqRes = appStore.requestScheduleReschedule(sch.id, {
    proposed_start_at: '2026-12-04T15:30:00+07:00',
    proposed_end_at: '2026-12-04T16:30:00+07:00',
    reason: 'Ada pemeriksaan kesehatan rutin',
  });
  assert.equal(reqRes.success, true, 'Parent should submit reschedule request');

  // 3. Tutor approves reschedule
  appStore.logout();
  appStore.login('tutor@bougenvillecourse.id', 'tutor123');
  const approveRes = appStore.respondRescheduleRequest(sch.id, 'approved', 'Siap, jadwal digeser ke Jumat sore.');
  assert.equal(approveRes.success, true, 'Tutor should approve reschedule');

  const updatedSch = appStore.getTutorSchedules().find((s) => s.id === sch.id);
  assert.equal(updatedSch?.status, 'rescheduled');
  assert.equal(updatedSch?.start_at, '2026-12-04T15:30:00+07:00');
  assert.equal(updatedSch?.reschedule_request?.status, 'approved');

  // 4. Admin can view parent links & update/reset parent account
  appStore.logout();
  const adminLogin = appStore.login('admin@bougenvillecourse.id', 'admin123');
  assert.equal(adminLogin.success, true, 'Admin should login');
  const adminLinks = appStore.getAdminParentLinks();
  assert.equal(adminLinks.length, 1, 'Admin should see 1 parent link');
  assert.equal(adminLinks[0].account?.email, 'bunda.sari@example.com');
  const adminUpdateRes = appStore.upsertParentAccount({
    parent_id: student.parent.id,
    email: 'bunda.sari@example.com',
    password: 'newpassword123',
  });
  assert.equal(adminUpdateRes.success, true, 'Admin should update parent account');

  console.log('ALL_PARENT_PORTAL_CHECKS_PASSED');
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
