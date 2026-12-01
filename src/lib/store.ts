import { useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from './supabase';
import {
  Profile,
  Student,
  Parent,
  Program,
  LearningIndicator,
  Schedule,
  Attendance,
  LearningSession,
  LearningReport,
  AuditLog,
  AssessmentLevel,
  StudentAssessment,
  TutorAvailabilitySlot,
} from '../types';
import {
  MOCK_ADMIN,
  MOCK_TUTORS,
  MOCK_PROGRAMS,
  MOCK_INDICATORS,
  MOCK_STUDENTS,
  MOCK_PARENTS,
  MOCK_SCHEDULES,
  MOCK_ATTENDANCES,
  MOCK_SESSIONS,
  MOCK_REPORTS,
} from '../data/mockData';

export interface UserAccount extends Profile {
  passwordHash: string; // Stored hash/credential for local authentication
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

// ponytail: RFC 4122 v4 UUID generator with non-HTTPS fallback; existing legacy prefix IDs remain valid in syafa_store
export function generateUUID(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
      return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
    }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const DEFAULT_ACCOUNT_IDS = new Set([
  'usr-admin-default',
  'usr-admin-alt',
  'usr-tutor-default',
  'usr-tutor-alt',
]);

function isOnlyDefaultAccounts(accounts: UserAccount[]): boolean {
  return accounts.length > 0 && accounts.every((a) => DEFAULT_ACCOUNT_IDS.has(a.id));
}

const STORAGE_KEYS = {
  CURRENT_USER: 'syafa_prod_current_user',
  ACCOUNTS: 'syafa_prod_accounts',
  STUDENTS: 'syafa_prod_students',
  PARENTS: 'syafa_prod_parents',
  PROGRAMS: 'syafa_prod_programs',
  INDICATORS: 'syafa_prod_indicators',
  SCHEDULES: 'syafa_prod_schedules',
  ATTENDANCES: 'syafa_prod_attendances',
  SESSIONS: 'syafa_prod_sessions',
  REPORTS: 'syafa_prod_reports',
  TUTOR_AVAILABILITY: 'syafa_prod_tutor_availability',
  AUDIT_LOGS: 'syafa_prod_audit_logs',
  COURSE_STAMP: 'bougenville_course_stamp',
  TUTOR_SIGNATURE_PREFIX: 'bougenville_tutor_signature_',
};

// Helper for localStorage with default fallback
function loadData<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Error loading ${key}:`, err);
    return defaultValue;
  }
}

class AppStore {
  private listeners: Set<() => void> = new Set();
  private inFlightSync: Promise<boolean> | null = null;
  private lastSyncAttemptMs = 0;

  syncStatus: SyncStatus = isSupabaseConfigured ? 'idle' : 'offline';
  syncError: string | null = isSupabaseConfigured ? null : 'Konfigurasi Supabase belum diisi.';
  lastSyncedAt: string | null = null;

  currentUser: Profile | null = null;
  accounts: UserAccount[] = [];
  students: Student[] = [];
  parents: Parent[] = [];
  programs: Program[] = [];
  indicators: LearningIndicator[] = [];
  schedules: Schedule[] = [];
  attendances: Attendance[] = [];
  sessions: LearningSession[] = [];
  reports: LearningReport[] = [];
  tutorAvailability: TutorAvailabilitySlot[] = [];
  auditLogs: AuditLog[] = [];

  constructor() {
    this.initialize();
    this.syncFromSupabase();
    this.setupRealtime();
    this.setupLifecycleSync();
  }

  private async syncToSupabase(key: string, data: any): Promise<{ ok: boolean; error?: string }> {
    if (key === STORAGE_KEYS.CURRENT_USER) return { ok: true };
    if (!supabase || !isSupabaseConfigured) {
      this.syncStatus = 'offline';
      this.syncError = 'Konfigurasi Supabase belum diisi.';
      this.notify();
      return { ok: false, error: this.syncError };
    }

    try {
      const { error } = await supabase.from('syafa_store').upsert(
        {
          key,
          data,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );

      if (error) {
        this.syncStatus = 'error';
        this.syncError = error.message;
        console.warn(`[Supabase Sync] Failed to sync ${key}:`, error.message);
        this.notify();
        return { ok: false, error: error.message };
      }

      this.syncStatus = 'synced';
      this.syncError = null;
      this.lastSyncedAt = new Date().toISOString();
      this.notify();
      return { ok: true };
    } catch (err: any) {
      const message = err?.message || 'Tidak dapat terhubung ke server Supabase.';
      this.syncStatus = 'error';
      this.syncError = message;
      console.warn(`[Supabase Sync] Failed to sync ${key}:`, err);
      this.notify();
      return { ok: false, error: message };
    }
  }

  private saveData<T>(key: string, data: T) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (err) {
      console.error(`Error saving ${key}:`, err);
    }
    void this.syncToSupabase(key, data);
  }

  initialize() {
    const seedTimestamp = '2025-01-01T00:00:00.000Z';
    const defaultAccounts: UserAccount[] = [
      {
        id: 'usr-admin-default',
        email: 'admin@bougenvillecourse.id',
        full_name: 'Bougenville Course',
        role: 'admin',
        is_active: true,
        created_at: seedTimestamp,
        updated_at: seedTimestamp,
        passwordHash: btoa('admin123'),
      },
      {
        id: 'usr-admin-alt',
        email: 'admin@syafacourse.id',
        full_name: 'Bougenville Course',
        role: 'admin',
        is_active: true,
        created_at: seedTimestamp,
        updated_at: seedTimestamp,
        passwordHash: btoa('admin123'),
      },
      {
        id: 'usr-tutor-default',
        email: 'tutor@bougenvillecourse.id',
        full_name: 'Tutor Bougenville Course',
        role: 'tutor',
        is_active: true,
        created_at: seedTimestamp,
        updated_at: seedTimestamp,
        passwordHash: btoa('tutor123'),
      },
      {
        id: 'usr-tutor-alt',
        email: 'aisyah@syafacourse.id',
        full_name: 'Tutor Bougenville Course',
        role: 'tutor',
        is_active: true,
        created_at: seedTimestamp,
        updated_at: seedTimestamp,
        passwordHash: btoa('tutor123'),
      },
    ];

    this.currentUser = loadData<Profile | null>(STORAGE_KEYS.CURRENT_USER, null);
    this.accounts = loadData<UserAccount[]>(STORAGE_KEYS.ACCOUNTS, defaultAccounts);
    this.students = loadData<Student[]>(STORAGE_KEYS.STUDENTS, []);
    this.parents = loadData<Parent[]>(STORAGE_KEYS.PARENTS, []);
    this.programs = loadData<Program[]>(STORAGE_KEYS.PROGRAMS, MOCK_PROGRAMS);
    this.indicators = loadData<LearningIndicator[]>(STORAGE_KEYS.INDICATORS, MOCK_INDICATORS);
    this.schedules = loadData<Schedule[]>(STORAGE_KEYS.SCHEDULES, []);
    this.attendances = loadData<Attendance[]>(STORAGE_KEYS.ATTENDANCES, []);
    this.sessions = loadData<LearningSession[]>(STORAGE_KEYS.SESSIONS, []);
    this.reports = loadData<LearningReport[]>(STORAGE_KEYS.REPORTS, []);
    this.tutorAvailability = loadData<TutorAvailabilitySlot[]>(STORAGE_KEYS.TUTOR_AVAILABILITY, []);
    this.auditLogs = loadData<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, []);
  }

  get tutors(): Profile[] {
    return this.accounts
      .filter((a) => a.role === 'tutor')
      .map(({ passwordHash, ...profile }) => profile);
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((listener) => listener());
  }

  // SUPABASE CLOUD SYNCHRONIZATION
  private handleRemoteUpdate(key: string, val: any) {
    if (val === undefined || val === null || key === STORAGE_KEYS.CURRENT_USER) return;

    if (key === STORAGE_KEYS.ACCOUNTS && Array.isArray(val)) {
      // Preserve locally created accounts if remote only contains default seed accounts
      if (isOnlyDefaultAccounts(val) && !isOnlyDefaultAccounts(this.accounts)) {
        void this.syncToSupabase(STORAGE_KEYS.ACCOUNTS, this.accounts);
        return;
      }

      // Merge any locally created non-default accounts that haven't reached remote yet
      const remoteEmails = new Set(val.map((a: UserAccount) => a.email.toLowerCase()));
      const localUnsynced = this.accounts.filter(
        (a) => !DEFAULT_ACCOUNT_IDS.has(a.id) && !remoteEmails.has(a.email.toLowerCase())
      );

      const merged = localUnsynced.length > 0 ? [...localUnsynced, ...val] : val;
      this.accounts = merged;
      val = merged;

      if (localUnsynced.length > 0) {
        void this.syncToSupabase(STORAGE_KEYS.ACCOUNTS, merged);
      }

      if (this.currentUser) {
        const updatedSelf = merged.find((a: UserAccount) => a.id === this.currentUser?.id);
        if (updatedSelf) {
          const { passwordHash, ...profile } = updatedSelf;
          this.currentUser = profile;
          try {
            localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(profile));
          } catch {
            // ignore
          }
        }
      }
    } else if (key === STORAGE_KEYS.STUDENTS && Array.isArray(val)) {
      this.students = val;
    } else if (key === STORAGE_KEYS.PARENTS && Array.isArray(val)) {
      this.parents = val;
    } else if (key === STORAGE_KEYS.PROGRAMS && Array.isArray(val)) {
      this.programs = val;
    } else if (key === STORAGE_KEYS.INDICATORS && Array.isArray(val)) {
      this.indicators = val;
    } else if (key === STORAGE_KEYS.SCHEDULES && Array.isArray(val)) {
      this.schedules = val;
    } else if (key === STORAGE_KEYS.ATTENDANCES && Array.isArray(val)) {
      this.attendances = val;
    } else if (key === STORAGE_KEYS.SESSIONS && Array.isArray(val)) {
      this.sessions = val;
    } else if (key === STORAGE_KEYS.REPORTS && Array.isArray(val)) {
      this.reports = val;
    } else if (key === STORAGE_KEYS.TUTOR_AVAILABILITY && Array.isArray(val)) {
      this.tutorAvailability = val;
    } else if (key === STORAGE_KEYS.AUDIT_LOGS && Array.isArray(val)) {
      this.auditLogs = val;
    }

    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore
    }
    this.notify();
  }

  async syncFromSupabase(): Promise<boolean> {
    if (!supabase || !isSupabaseConfigured) {
      this.syncStatus = 'offline';
      this.syncError = 'Konfigurasi Supabase belum diisi.';
      this.notify();
      return false;
    }

    if (this.inFlightSync) {
      return this.inFlightSync;
    }

    this.lastSyncAttemptMs = Date.now();
    this.syncStatus = 'syncing';
    this.notify();

    this.inFlightSync = (async () => {
      try {
        const { data, error } = await supabase.from('syafa_store').select('*');
        if (error) {
          this.syncStatus = 'error';
          this.syncError = error.message;
          console.warn('[Supabase Sync] Fetch error:', error.message);
          this.notify();
          return false;
        }

        if (data && data.length > 0) {
          const remoteKeys = new Set(data.map((row: { key: string }) => row.key));
          data.forEach((row: { key: string; data: any }) => {
            this.handleRemoteUpdate(row.key, row.data);
          });
          // Ensure accounts key exists on remote if partial sync happened earlier
          if (!remoteKeys.has(STORAGE_KEYS.ACCOUNTS)) {
            await this.syncToSupabase(STORAGE_KEYS.ACCOUNTS, this.accounts);
          }
        } else {
          // Table exists but empty, push current seed/local data
          await this.pushAllToSupabase();
        }

        this.syncStatus = 'synced';
        this.syncError = null;
        this.lastSyncedAt = new Date().toISOString();
        this.notify();
        return true;
      } catch (err: any) {
        this.syncStatus = 'error';
        this.syncError = err?.message || 'Tidak dapat terhubung ke server Supabase.';
        console.warn('[Supabase Sync] Sync error:', err);
        this.notify();
        return false;
      } finally {
        this.inFlightSync = null;
      }
    })();

    return this.inFlightSync;
  }

  async syncAccountsToCloud(): Promise<{ ok: boolean; error?: string }> {
    return this.syncToSupabase(STORAGE_KEYS.ACCOUNTS, this.accounts);
  }

  async pushAllToSupabase() {
    if (!supabase || !isSupabaseConfigured) return;
    const items = [
      { key: STORAGE_KEYS.ACCOUNTS, data: this.accounts },
      { key: STORAGE_KEYS.STUDENTS, data: this.students },
      { key: STORAGE_KEYS.PARENTS, data: this.parents },
      { key: STORAGE_KEYS.PROGRAMS, data: this.programs },
      { key: STORAGE_KEYS.INDICATORS, data: this.indicators },
      { key: STORAGE_KEYS.SCHEDULES, data: this.schedules },
      { key: STORAGE_KEYS.ATTENDANCES, data: this.attendances },
      { key: STORAGE_KEYS.SESSIONS, data: this.sessions },
      { key: STORAGE_KEYS.REPORTS, data: this.reports },
      { key: STORAGE_KEYS.TUTOR_AVAILABILITY, data: this.tutorAvailability },
      { key: STORAGE_KEYS.AUDIT_LOGS, data: this.auditLogs },
    ];
    for (const item of items) {
      await this.syncToSupabase(item.key, item.data);
    }
  }

  private setupRealtime() {
    if (!supabase || !isSupabaseConfigured) return;
    try {
      supabase
        .channel('public:syafa_store')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'syafa_store' },
          (payload) => {
            const newRow = payload.new as { key: string; data: any } | null;
            if (newRow && newRow.key) {
              this.handleRemoteUpdate(newRow.key, newRow.data);
            }
          }
        )
        .subscribe();
    } catch (err) {
      console.warn('[Supabase Realtime] Setup error:', err);
    }
  }

  private setupLifecycleSync() {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => {
      void this.syncFromSupabase();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - this.lastSyncAttemptMs > 5000) {
          void this.syncFromSupabase();
        }
      });
    }
  }

  // AUTHENTICATION: LOGIN
  login(email: string, password: string): { success: boolean; message: string; user?: Profile } {
    const cleanEmail = email.trim().toLowerCase();
    const account = this.accounts.find((a) => a.email.toLowerCase() === cleanEmail);

    if (!account) {
      return { success: false, message: 'Email tidak ditemukan dalam sistem.' };
    }

    if (account.passwordHash !== btoa(password)) {
      return { success: false, message: 'Kata sandi yang Anda masukkan salah.' };
    }

    if (!account.is_active) {
      return {
        success: false,
        message: 'Akses ditolak: Akun Anda sedang dinonaktifkan oleh Administrator.',
      };
    }

    // Update last sign in
    account.last_sign_in_at = new Date().toISOString();
    this.accounts = this.accounts.map((a) => (a.id === account.id ? account : a));
    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);

    const { passwordHash, ...profile } = account;
    this.setCurrentUser(profile);
    this.logAudit('USER_LOGIN', 'profile', profile.id, { email: profile.email, role: profile.role });
    return { success: true, message: 'Berhasil masuk.', user: profile };
  }

  setCurrentUser(user: Profile | null) {
    this.currentUser = user;
    this.saveData(STORAGE_KEYS.CURRENT_USER, user);
    this.notify();
  }

  logout() {
    this.setCurrentUser(null);
  }

  // AUDIT LOG
  logAudit(action: string, entity_type: string, entity_id?: string, details?: Record<string, any>) {
    const entry: AuditLog = {
      id: generateUUID(),
      actor_id: this.currentUser?.id,
      actor_name: this.currentUser?.full_name || 'System',
      action,
      entity_type,
      entity_id,
      details,
      created_at: new Date().toISOString(),
    };
    this.auditLogs = [entry, ...this.auditLogs];
    this.saveData(STORAGE_KEYS.AUDIT_LOGS, this.auditLogs);
    this.notify();
  }

  // ADMIN METHODS: CREATE REAL TUTOR ACCOUNT
  createTutor(data: {
    full_name: string;
    email: string;
    password: string;
    phone?: string;
  }): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'admin') {
      return { success: false, message: 'Akses ditolak: Hanya admin yang dapat membuat akun tutor.' };
    }

    const cleanEmail = data.email.trim().toLowerCase();
    const existing = this.accounts.find((a) => a.email.toLowerCase() === cleanEmail);
    if (existing) {
      return { success: false, message: 'Alamat email tutor sudah terdaftar di sistem.' };
    }

    const newTutor: UserAccount = {
      id: generateUUID(),
      email: cleanEmail,
      full_name: data.full_name.trim(),
      role: 'tutor',
      phone: data.phone?.trim() || '',
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      passwordHash: btoa(data.password),
    };

    this.accounts = [newTutor, ...this.accounts];
    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
    this.logAudit('CREATE_TUTOR_ACCOUNT', 'profile', newTutor.id, {
      email: cleanEmail,
      name: newTutor.full_name,
    });
    this.notify();
    return { success: true, message: `Akun tutor ${data.full_name} berhasil dibuat dan siap digunakan login.` };
  }

  updateTutor(id: string, updates: Partial<UserAccount>): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'admin') {
      return { success: false, message: 'Akses ditolak: Hanya admin yang dapat mengubah akun tutor.' };
    }

    this.accounts = this.accounts.map((a) =>
      a.id === id ? { ...a, ...updates, updated_at: new Date().toISOString() } : a
    );
    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
    this.logAudit('UPDATE_TUTOR_ACCOUNT', 'profile', id, updates);
    this.notify();
    return { success: true, message: 'Informasi akun tutor berhasil diperbarui.' };
  }

  toggleTutorActive(id: string): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'admin') {
      return { success: false, message: 'Akses ditolak: Hanya admin yang dapat mengubah status tutor.' };
    }

    let newState = true;
    this.accounts = this.accounts.map((a) => {
      if (a.id === id) {
        newState = !a.is_active;
        return { ...a, is_active: newState, updated_at: new Date().toISOString() };
      }
      return a;
    });

    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
    this.logAudit(newState ? 'ACTIVATE_TUTOR_ACCOUNT' : 'DEACTIVATE_TUTOR_ACCOUNT', 'profile', id);
    this.notify();
    return {
      success: true,
      message: `Akun tutor berhasil ${newState ? 'diaktifkan' : 'dinonaktifkan'}.`,
    };
  }

  resetTutorPassword(id: string, newPassword: string): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'admin') {
      return { success: false, message: 'Akses ditolak: Hanya admin yang dapat mereset kata sandi tutor.' };
    }

    const tutor = this.accounts.find((a) => a.id === id);
    if (!tutor) return { success: false, message: 'Tutor tidak ditemukan.' };

    this.accounts = this.accounts.map((a) =>
      a.id === id
        ? { ...a, passwordHash: btoa(newPassword), updated_at: new Date().toISOString() }
        : a
    );
    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
    this.logAudit('RESET_TUTOR_PASSWORD', 'profile', id, { email: tutor.email });
    this.notify();
    return {
      success: true,
      message: `Kata sandi tutor ${tutor.full_name} berhasil diubah.`,
    };
  }

  changePassword(userId: string, currentPassword: string, newPassword: string): { success: boolean; message: string } {
    const account = this.accounts.find((a) => a.id === userId);
    if (!account) {
      return { success: false, message: 'Akun pengguna tidak ditemukan di sistem.' };
    }

    if (account.passwordHash !== btoa(currentPassword)) {
      return { success: false, message: 'Kata sandi saat ini yang Anda masukkan salah.' };
    }

    if (newPassword.length < 6) {
      return { success: false, message: 'Kata sandi baru minimal harus 6 karakter.' };
    }

    if (newPassword === currentPassword) {
      return { success: false, message: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.' };
    }

    this.accounts = this.accounts.map((a) =>
      a.id === userId
        ? { ...a, passwordHash: btoa(newPassword), updated_at: new Date().toISOString() }
        : a
    );
    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
    this.logAudit('CHANGE_PASSWORD', 'profile', userId, { email: account.email, role: account.role });
    this.notify();
    return {
      success: true,
      message: 'Kata sandi akun berhasil diperbarui! Silakan gunakan kata sandi baru untuk login selanjutnya.',
    };
  }

  // SIGNATURE & STAMP MANAGEMENT
  getCourseStamp(): string | null {
    return loadData<string | null>(STORAGE_KEYS.COURSE_STAMP, null);
  }

  setCourseStamp(imageDataUrl: string | null): void {
    if (imageDataUrl) {
      this.saveData(STORAGE_KEYS.COURSE_STAMP, imageDataUrl);
    } else {
      localStorage.removeItem(STORAGE_KEYS.COURSE_STAMP);
    }
    this.logAudit('UPDATE_COURSE_STAMP', 'system', undefined, { updated: !!imageDataUrl });
    this.notify();
  }

  getTutorSignature(tutorId?: string): string | null {
    const id = tutorId || this.currentUser?.id;
    if (!id) return null;
    return loadData<string | null>(`${STORAGE_KEYS.TUTOR_SIGNATURE_PREFIX}${id}`, null);
  }

  setTutorSignature(imageDataUrl: string | null, tutorId?: string): void {
    const id = tutorId || this.currentUser?.id;
    if (!id) return;
    const key = `${STORAGE_KEYS.TUTOR_SIGNATURE_PREFIX}${id}`;
    if (imageDataUrl) {
      this.saveData(key, imageDataUrl);
    } else {
      localStorage.removeItem(key);
    }
    this.logAudit('UPDATE_TUTOR_SIGNATURE', 'profile', id, { updated: !!imageDataUrl });
    this.notify();
  }

  // TUTOR METHODS: STUDENTS CRUD (Filtered by current logged-in tutor)
  getTutorStudents(): Student[] {
    if (this.currentUser?.role !== 'tutor') {
      return [];
    }
    const currentTutorId = this.currentUser.id;
    return this.students.filter((s) => s.tutor_id === currentTutorId);
  }

  getStudentById(id: string): Student | undefined {
    if (this.currentUser?.role !== 'tutor') return undefined;
    const currentTutorId = this.currentUser.id;
    return this.students.find((s) => s.id === id && s.tutor_id === currentTutorId);
  }

  createStudent(data: {
    full_name: string;
    birth_date: string;
    education_level: Student['education_level'];
    school_class?: string;
    learning_needs?: string;
    parent_name: string;
    parent_whatsapp: string;
    parent_relationship: 'Ayah' | 'Ibu' | 'Wali';
  }): Student {
    const currentTutorId = this.currentUser?.id || 'usr-default';
    const newParentId = generateUUID();
    const newStudentId = generateUUID();
    const studentCode = `SYF-${new Date().getFullYear()}-${String(this.students.length + 1).padStart(3, '0')}`;

    const newParent: Parent = {
      id: newParentId,
      tutor_id: currentTutorId,
      full_name: data.parent_name,
      whatsapp_number: data.parent_whatsapp,
      created_at: new Date().toISOString(),
    };

    const newStudent: Student = {
      id: newStudentId,
      tutor_id: currentTutorId,
      student_code: studentCode,
      full_name: data.full_name,
      birth_date: data.birth_date,
      education_level: data.education_level,
      school_class: data.school_class,
      start_date: new Date().toISOString().split('T')[0],
      status: 'active',
      learning_needs: data.learning_needs,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      parent: newParent,
      parent_link: {
        id: generateUUID(),
        student_id: newStudentId,
        parent_id: newParentId,
        relationship: data.parent_relationship,
        report_delivery_pref: 'whatsapp',
        is_primary_contact: true,
        parent: newParent,
      },
    };

    this.parents = [newParent, ...this.parents];
    this.students = [newStudent, ...this.students];
    this.saveData(STORAGE_KEYS.PARENTS, this.parents);
    this.saveData(STORAGE_KEYS.STUDENTS, this.students);
    this.logAudit('CREATE_STUDENT', 'student', newStudentId, { name: data.full_name, code: studentCode });
    this.notify();
    return newStudent;
  }

  updateStudent(id: string, updates: Partial<Student>): boolean {
    const currentTutorId = this.currentUser?.id;
    let found = false;

    this.students = this.students.map((s) => {
      if (s.id === id && s.tutor_id === currentTutorId) {
        found = true;
        return { ...s, ...updates, updated_at: new Date().toISOString() };
      }
      return s;
    });

    if (found) {
      this.saveData(STORAGE_KEYS.STUDENTS, this.students);
      this.logAudit('UPDATE_STUDENT', 'student', id, updates);
      this.notify();
    }
    return found;
  }

  updateStudentWithParent(
    id: string,
    data: {
      full_name: string;
      birth_date: string;
      education_level: Student['education_level'];
      school_class?: string;
      learning_needs?: string;
      parent_name: string;
      parent_whatsapp: string;
      parent_relationship: 'Ayah' | 'Ibu' | 'Wali';
    }
  ): { success: boolean; message: string } {
    const currentTutorId = this.currentUser?.id;
    const existingStudent = this.students.find((s) => s.id === id && s.tutor_id === currentTutorId);
    if (!existingStudent) {
      return { success: false, message: 'Data siswa tidak ditemukan atau bukan hak akses Anda.' };
    }

    const parentId = existingStudent.parent?.id || existingStudent.parent_link?.parent_id;

    // Update parent in parents table
    if (parentId) {
      this.parents = this.parents.map((p) =>
        p.id === parentId
          ? {
              ...p,
              full_name: data.parent_name.trim(),
              whatsapp_number: data.parent_whatsapp.trim(),
              updated_at: new Date().toISOString(),
            }
          : p
      );
      this.saveData(STORAGE_KEYS.PARENTS, this.parents);
    }

    const updatedParent: Parent = {
      id: parentId || generateUUID(),
      tutor_id: currentTutorId || 'usr-default',
      full_name: data.parent_name.trim(),
      whatsapp_number: data.parent_whatsapp.trim(),
      updated_at: new Date().toISOString(),
    };

    // Update student
    this.students = this.students.map((s) => {
      if (s.id === id && s.tutor_id === currentTutorId) {
        return {
          ...s,
          full_name: data.full_name.trim(),
          birth_date: data.birth_date,
          education_level: data.education_level,
          school_class: data.school_class?.trim(),
          learning_needs: data.learning_needs?.trim(),
          updated_at: new Date().toISOString(),
          parent: updatedParent,
          parent_link: s.parent_link
            ? {
                ...s.parent_link,
                relationship: data.parent_relationship,
                parent: updatedParent,
              }
            : {
                id: generateUUID(),
                student_id: s.id,
                parent_id: updatedParent.id,
                relationship: data.parent_relationship,
                report_delivery_pref: 'whatsapp',
                is_primary_contact: true,
                parent: updatedParent,
              },
        };
      }
      return s;
    });

    this.saveData(STORAGE_KEYS.STUDENTS, this.students);
    this.logAudit('UPDATE_STUDENT', 'student', id, {
      name: data.full_name,
      parent: data.parent_name,
    });
    this.notify();
    return { success: true, message: `Data siswa ${data.full_name} & wali berhasil diperbarui.` };
  }

  deleteStudent(id: string): { success: boolean; message: string } {
    const currentTutorId = this.currentUser?.id;
    const student = this.students.find((s) => s.id === id && s.tutor_id === currentTutorId);
    if (!student) {
      return { success: false, message: 'Data siswa tidak ditemukan atau bukan bimbingan Anda.' };
    }

    const parentId = student.parent?.id || student.parent_link?.parent_id;

    // Delete student
    this.students = this.students.filter((s) => s.id !== id);
    this.saveData(STORAGE_KEYS.STUDENTS, this.students);

    // Delete associated parent if no other students share the parent
    if (parentId) {
      const otherChild = this.students.some((s) => s.parent?.id === parentId || s.parent_link?.parent_id === parentId);
      if (!otherChild) {
        this.parents = this.parents.filter((p) => p.id !== parentId);
        this.saveData(STORAGE_KEYS.PARENTS, this.parents);
        const hadParentAccount = this.accounts.some((a) => a.role === 'parent' && a.linked_parent_id === parentId);
        if (hadParentAccount) {
          this.accounts = this.accounts.filter((a) => !(a.role === 'parent' && a.linked_parent_id === parentId));
          this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
        }
      }
    }

    // Delete related records (schedules, attendances, sessions, reports)
    this.schedules = this.schedules.filter((sch) => sch.student_id !== id);
    this.saveData(STORAGE_KEYS.SCHEDULES, this.schedules);

    this.attendances = this.attendances.filter((att) => att.student_id !== id);
    this.saveData(STORAGE_KEYS.ATTENDANCES, this.attendances);

    this.sessions = this.sessions.filter((ses) => ses.student_id !== id);
    this.saveData(STORAGE_KEYS.SESSIONS, this.sessions);

    this.reports = this.reports.filter((rep) => rep.student_id !== id);
    this.saveData(STORAGE_KEYS.REPORTS, this.reports);

    this.logAudit('DELETE_STUDENT', 'student', id, { name: student.full_name, code: student.student_code });
    this.notify();
    return {
      success: true,
      message: `Data siswa ${student.full_name} (${student.student_code}) dan riwayat belajarnya telah dihapus.`,
    };
  }

  archiveStudent(id: string): boolean {
    return this.updateStudent(id, { status: 'archived' });
  }

  restoreStudent(id: string): boolean {
    return this.updateStudent(id, { status: 'active' });
  }

  // SCHEDULES & ATTENDANCE
  getTutorSchedules(): Schedule[] {
    if (this.currentUser?.role !== 'tutor') return [];
    const currentTutorId = this.currentUser.id;
    return this.schedules
      .filter((s) => s.tutor_id === currentTutorId)
      .map((sch) => ({
        ...sch,
        student: this.students.find((s) => s.id === sch.student_id),
        program: this.programs.find((p) => p.id === sch.program_id),
      }))
      .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());
  }

  createSchedule(data: {
    student_id: string;
    program_id?: string;
    start_at: string;
    end_at: string;
    location: string;
    notes?: string;
  }): Schedule {
    const currentTutorId = this.currentUser?.id || 'usr-default';
    const newSchedule: Schedule = {
      id: generateUUID(),
      tutor_id: currentTutorId,
      student_id: data.student_id,
      program_id: data.program_id,
      start_at: data.start_at,
      end_at: data.end_at,
      location: data.location,
      status: 'scheduled',
      notes: data.notes,
      created_at: new Date().toISOString(),
    };

    this.schedules = [newSchedule, ...this.schedules];
    this.saveData(STORAGE_KEYS.SCHEDULES, this.schedules);
    this.logAudit('CREATE_SCHEDULE', 'schedule', newSchedule.id, { student_id: data.student_id });
    this.notify();
    return newSchedule;
  }

  updateScheduleStatus(id: string, status: Schedule['status']): void {
    const currentTutorId = this.currentUser?.id;
    this.schedules = this.schedules.map((s) => (s.id === id && s.tutor_id === currentTutorId ? { ...s, status } : s));
    this.saveData(STORAGE_KEYS.SCHEDULES, this.schedules);
    this.logAudit('UPDATE_SCHEDULE_STATUS', 'schedule', id, { status });
    this.notify();
  }

  recordAttendance(data: {
    schedule_id?: string;
    student_id: string;
    status: Attendance['status'];
    notes?: string;
    date?: string;
  }): Attendance {
    const currentTutorId = this.currentUser?.id || 'usr-default';
    const newAtt: Attendance = {
      id: generateUUID(),
      schedule_id: data.schedule_id,
      student_id: data.student_id,
      tutor_id: currentTutorId,
      date: data.date || new Date().toISOString().split('T')[0],
      status: data.status,
      notes: data.notes,
      created_at: new Date().toISOString(),
    };

    if (data.schedule_id) {
      this.updateScheduleStatus(data.schedule_id, 'completed');
    }

    this.attendances = [newAtt, ...this.attendances];
    this.saveData(STORAGE_KEYS.ATTENDANCES, this.attendances);
    this.logAudit('RECORD_ATTENDANCE', 'attendance', newAtt.id, { student_id: data.student_id, status: data.status });
    this.notify();
    return newAtt;
  }

  getStudentAttendances(student_id: string): Attendance[] {
    return this.attendances.filter((a) => a.student_id === student_id);
  }

  // LEARNING SESSIONS & ASSESSMENTS
  getTutorSessions(): LearningSession[] {
    if (this.currentUser?.role !== 'tutor') return [];
    const currentTutorId = this.currentUser.id;
    return this.sessions
      .filter((s) => s.tutor_id === currentTutorId)
      .map((ses) => ({
        ...ses,
        student: this.students.find((s) => s.id === ses.student_id),
      }))
      .sort((a, b) => new Date(b.session_date).getTime() - new Date(a.session_date).getTime());
  }

  getStudentSessions(student_id: string): LearningSession[] {
    return this.sessions
      .filter((s) => s.student_id === student_id)
      .sort((a, b) => new Date(b.session_date).getTime() - new Date(a.session_date).getTime());
  }

  saveSession(
    sessionData: Omit<LearningSession, 'id' | 'tutor_id' | 'created_at' | 'updated_at'>,
    sessionId?: string
  ): LearningSession {
    const currentTutorId = this.currentUser?.id || 'usr-default';
    const isNew = !sessionId;
    const now = new Date().toISOString();

    let saved: LearningSession;

    if (isNew) {
      saved = {
        ...sessionData,
        id: generateUUID(),
        tutor_id: currentTutorId,
        created_at: now,
        updated_at: now,
        finalized_at: sessionData.status === 'finalized' ? now : undefined,
      };
      this.sessions = [saved, ...this.sessions];
    } else {
      saved = {
        ...sessionData,
        id: sessionId,
        tutor_id: currentTutorId,
        updated_at: now,
        finalized_at: sessionData.status === 'finalized' ? now : undefined,
      };
      this.sessions = this.sessions.map((s) => (s.id === sessionId ? saved : s));
    }

    this.saveData(STORAGE_KEYS.SESSIONS, this.sessions);
    this.logAudit(
      saved.status === 'finalized' ? 'FINALIZE_LEARNING_SESSION' : 'SAVE_DRAFT_SESSION',
      'learning_session',
      saved.id,
      { student_id: saved.student_id, date: saved.session_date }
    );
    this.notify();
    return saved;
  }

  // REPORTS & DELIVERY
  getTutorReports(): LearningReport[] {
    if (this.currentUser?.role !== 'tutor') return [];
    const currentTutorId = this.currentUser.id;
    return this.reports
      .filter((r) => r.tutor_id === currentTutorId)
      .map((r) => ({
        ...r,
        student: this.students.find((s) => s.id === r.student_id),
      }))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  saveReport(report: Omit<LearningReport, 'id' | 'tutor_id' | 'created_at' | 'updated_at'>): LearningReport {
    const currentTutorId = this.currentUser?.id || 'usr-default';
    const now = new Date().toISOString();
    const newReport: LearningReport = {
      ...report,
      id: generateUUID(),
      tutor_id: currentTutorId,
      created_at: now,
      updated_at: now,
    };

    this.reports = [newReport, ...this.reports];
    this.saveData(STORAGE_KEYS.REPORTS, this.reports);
    this.logAudit('CREATE_LEARNING_REPORT', 'learning_report', newReport.id, { student_id: report.student_id });
    this.notify();
    return newReport;
  }

  logReportDelivery(report_id: string, channel: 'whatsapp' | 'email', status: 'prepared' | 'opened' | 'sent', notes?: string) {
    const currentTutorId = this.currentUser?.id || 'usr-default';
    const now = new Date().toISOString();

    this.reports = this.reports.map((r) => {
      if (r.id === report_id) {
        const logs = r.delivery_logs || [];
        const newLog = {
          id: generateUUID(),
          report_id,
          tutor_id: currentTutorId,
          channel,
          status,
          attempted_at: now,
          confirmed_at: status === 'sent' ? now : undefined,
          notes,
        };
        return {
          ...r,
          status: status === 'sent' ? 'sent' : r.status,
          delivery_logs: [newLog, ...logs],
        };
      }
      return r;
    });

    this.saveData(STORAGE_KEYS.REPORTS, this.reports);
    this.logAudit('LOG_REPORT_DELIVERY', 'learning_report', report_id, { channel, status });
    this.notify();
  }

  // PARENT ACCOUNT MANAGEMENT (Tutor / Admin)
  getAdminParentLinks(): Array<{
    parent: Parent;
    studentNames: string[];
    tutorName: string;
    account?: Profile;
  }> {
    if (this.currentUser?.role !== 'admin') return [];
    return this.parents.map((parent) => {
      const linkedStudents = this.students.filter(
        (s) => s.parent?.id === parent.id || s.parent_link?.parent_id === parent.id
      );
      const tutorAcc = this.accounts.find((a) => a.id === parent.tutor_id);
      const account = this.getParentAccountByParentId(parent.id);
      return {
        parent,
        studentNames: linkedStudents.map((s) => `${s.full_name} (${s.education_level})`),
        tutorName: tutorAcc?.full_name || 'Tutor',
        account,
      };
    });
  }

  getParentAccountByParentId(parentId: string): Profile | undefined {
    const acc = this.accounts.find((a) => a.role === 'parent' && a.linked_parent_id === parentId);
    if (!acc) return undefined;
    const { passwordHash, ...profile } = acc;
    return profile;
  }

  upsertParentAccount(data: {
    parent_id: string;
    email: string;
    password?: string;
    full_name?: string;
    phone?: string;
    is_active?: boolean;
  }): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'tutor' && this.currentUser?.role !== 'admin') {
      return { success: false, message: 'Akses ditolak.' };
    }

    const cleanEmail = data.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, message: 'Masukkan alamat email orang tua yang valid.' };
    }

    const parentRecord = this.parents.find((p) => p.id === data.parent_id);
    if (this.currentUser.role === 'tutor' && parentRecord && parentRecord.tutor_id !== this.currentUser.id) {
      return { success: false, message: 'Akses ditolak: Wali bukan bimbingan Anda.' };
    }

    const existingForParent = this.accounts.find(
      (a) => a.role === 'parent' && a.linked_parent_id === data.parent_id
    );
    const emailTaken = this.accounts.find(
      (a) => a.email.toLowerCase() === cleanEmail && a.id !== existingForParent?.id
    );
    if (emailTaken) {
      return { success: false, message: 'Email tersebut sudah digunakan oleh akun lain.' };
    }

    const now = new Date().toISOString();

    if (existingForParent) {
      if (data.password && data.password.length < 6) {
        return { success: false, message: 'Kata sandi baru minimal 6 karakter.' };
      }
      this.accounts = this.accounts.map((a) =>
        a.id === existingForParent.id
          ? {
              ...a,
              email: cleanEmail,
              full_name: data.full_name?.trim() || a.full_name,
              phone: data.phone?.trim() ?? a.phone,
              is_active: data.is_active ?? a.is_active,
              passwordHash: data.password ? btoa(data.password) : a.passwordHash,
              updated_at: now,
            }
          : a
      );
    } else {
      if (!data.password || data.password.length < 6) {
        return { success: false, message: 'Kata sandi minimal 6 karakter untuk membuat akun baru.' };
      }
      const newParentAccount: UserAccount = {
        id: generateUUID(),
        email: cleanEmail,
        full_name: data.full_name?.trim() || parentRecord?.full_name || 'Orang Tua / Wali',
        role: 'parent',
        phone: data.phone?.trim() || parentRecord?.whatsapp_number || '',
        linked_parent_id: data.parent_id,
        is_active: data.is_active ?? true,
        created_at: now,
        updated_at: now,
        passwordHash: btoa(data.password),
      };
      this.accounts = [newParentAccount, ...this.accounts];
    }

    // Keep Parent record email in sync
    this.parents = this.parents.map((p) =>
      p.id === data.parent_id ? { ...p, email: cleanEmail, updated_at: now } : p
    );
    this.students = this.students.map((s) => {
      if (s.parent?.id === data.parent_id || s.parent_link?.parent_id === data.parent_id) {
        return {
          ...s,
          parent: s.parent ? { ...s.parent, email: cleanEmail } : s.parent,
          parent_link: s.parent_link?.parent
            ? { ...s.parent_link, parent: { ...s.parent_link.parent, email: cleanEmail } }
            : s.parent_link,
        };
      }
      return s;
    });

    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
    this.saveData(STORAGE_KEYS.PARENTS, this.parents);
    this.saveData(STORAGE_KEYS.STUDENTS, this.students);
    this.logAudit(existingForParent ? 'UPDATE_PARENT_ACCOUNT' : 'CREATE_PARENT_ACCOUNT', 'profile', data.parent_id, {
      email: cleanEmail,
    });
    this.notify();
    return {
      success: true,
      message: existingForParent
        ? 'Akun portal orang tua berhasil diperbarui.'
        : 'Akun portal orang tua berhasil dibuat dan siap digunakan login.',
    };
  }

  toggleParentAccountActive(parentId: string): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'tutor' && this.currentUser?.role !== 'admin') {
      return { success: false, message: 'Akses ditolak.' };
    }
    const existing = this.accounts.find((a) => a.role === 'parent' && a.linked_parent_id === parentId);
    if (!existing) {
      return { success: false, message: 'Akun portal orang tua belum dibuat.' };
    }
    const nextState = !existing.is_active;
    this.accounts = this.accounts.map((a) =>
      a.id === existing.id ? { ...a, is_active: nextState, updated_at: new Date().toISOString() } : a
    );
    this.saveData(STORAGE_KEYS.ACCOUNTS, this.accounts);
    this.logAudit(nextState ? 'ACTIVATE_PARENT_ACCOUNT' : 'DEACTIVATE_PARENT_ACCOUNT', 'profile', existing.id);
    this.notify();
    return {
      success: true,
      message: `Akun orang tua berhasil ${nextState ? 'diaktifkan' : 'dinonaktifkan'}.`,
    };
  }

  // PARENT PORTAL QUERIES (Strictly scoped to linked children & finalized evaluations)
  getParentChildren(): Student[] {
    if (this.currentUser?.role !== 'parent') return [];
    const linkedParentId = this.currentUser.linked_parent_id;
    const parentEmail = this.currentUser.email.toLowerCase();

    return this.students
      .filter((s) => {
        if (linkedParentId && (s.parent?.id === linkedParentId || s.parent_link?.parent_id === linkedParentId)) {
          return true;
        }
        return s.parent?.email?.toLowerCase() === parentEmail;
      })
      .map((s) => {
        const tutorAcc = this.accounts.find((a) => a.id === s.tutor_id);
        const tutorProfile = tutorAcc
          ? (({ passwordHash, ...rest }) => rest)(tutorAcc)
          : undefined;
        return { ...s, tutor: tutorProfile };
      });
  }

  getParentFinalizedSessions(studentId?: string): LearningSession[] {
    if (this.currentUser?.role !== 'parent') return [];
    const childIds = new Set(this.getParentChildren().map((c) => c.id));
    if (studentId && !childIds.has(studentId)) return [];

    return this.sessions
      .filter((ses) => {
        if (ses.status !== 'finalized') return false;
        if (studentId) return ses.student_id === studentId;
        return childIds.has(ses.student_id);
      })
      .map((ses) => ({
        ...ses,
        student: this.students.find((s) => s.id === ses.student_id),
      }))
      .sort((a, b) => new Date(b.session_date).getTime() - new Date(a.session_date).getTime());
  }

  getParentReports(studentId?: string): LearningReport[] {
    if (this.currentUser?.role !== 'parent') return [];
    const childIds = new Set(this.getParentChildren().map((c) => c.id));
    if (studentId && !childIds.has(studentId)) return [];

    return this.reports
      .filter((rep) => {
        if (rep.status === 'draft') return false;
        if (studentId) return rep.student_id === studentId;
        return childIds.has(rep.student_id);
      })
      .map((r) => ({
        ...r,
        student: this.students.find((s) => s.id === r.student_id),
      }))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  getParentSchedules(studentId?: string): Schedule[] {
    if (this.currentUser?.role !== 'parent') return [];
    const childIds = new Set(this.getParentChildren().map((c) => c.id));
    if (studentId && !childIds.has(studentId)) return [];

    return this.schedules
      .filter((sch) => (studentId ? sch.student_id === studentId : childIds.has(sch.student_id)))
      .map((sch) => {
        const tutorAcc = this.accounts.find((a) => a.id === sch.tutor_id);
        const tutorProfile = tutorAcc ? (({ passwordHash, ...rest }) => rest)(tutorAcc) : undefined;
        return {
          ...sch,
          student: this.students.find((s) => s.id === sch.student_id),
          program: this.programs.find((p) => p.id === sch.program_id),
          tutor: tutorProfile,
        };
      })
      .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());
  }

  getParentAttendances(studentId?: string): Attendance[] {
    if (this.currentUser?.role !== 'parent') return [];
    const childIds = new Set(this.getParentChildren().map((c) => c.id));
    if (studentId && !childIds.has(studentId)) return [];

    return this.attendances.filter((a) =>
      studentId ? a.student_id === studentId : childIds.has(a.student_id)
    );
  }

  // RESCHEDULE REQUESTS (Parent requests -> Tutor approves/rejects)
  requestScheduleReschedule(
    scheduleId: string,
    data: { proposed_start_at: string; proposed_end_at: string; reason: string }
  ): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'parent') {
      return { success: false, message: 'Hanya orang tua/wali yang dapat mengajukan reschedule.' };
    }
    const childIds = new Set(this.getParentChildren().map((c) => c.id));
    const schedule = this.schedules.find((s) => s.id === scheduleId && childIds.has(s.student_id));
    if (!schedule) {
      return { success: false, message: 'Jadwal tidak ditemukan.' };
    }
    if (schedule.status === 'completed' || schedule.status === 'cancelled') {
      return { success: false, message: 'Jadwal yang sudah selesai atau dibatalkan tidak dapat di-reschedule.' };
    }
    if (!data.reason.trim()) {
      return { success: false, message: 'Mohon isi alasan pengajuan perubahan jadwal.' };
    }
    if (new Date(data.proposed_end_at).getTime() <= new Date(data.proposed_start_at).getTime()) {
      return { success: false, message: 'Jam selesai baru harus lebih besar dari jam mulai.' };
    }

    const request = {
      id: generateUUID(),
      requested_by_id: this.currentUser.id,
      requested_by_name: this.currentUser.full_name,
      proposed_start_at: data.proposed_start_at,
      proposed_end_at: data.proposed_end_at,
      reason: data.reason.trim(),
      status: 'pending' as const,
      requested_at: new Date().toISOString(),
    };

    this.schedules = this.schedules.map((s) =>
      s.id === scheduleId ? { ...s, reschedule_request: request } : s
    );
    this.saveData(STORAGE_KEYS.SCHEDULES, this.schedules);
    this.logAudit('REQUEST_RESCHEDULE', 'schedule', scheduleId, {
      proposed_start_at: data.proposed_start_at,
      reason: request.reason,
    });
    this.notify();
    return { success: true, message: 'Pengajuan reschedule berhasil dikirim ke tutor.' };
  }

  respondRescheduleRequest(
    scheduleId: string,
    decision: 'approved' | 'rejected',
    tutorResponse?: string
  ): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'tutor') {
      return { success: false, message: 'Hanya tutor yang dapat merespons pengajuan reschedule.' };
    }
    const schedule = this.schedules.find((s) => s.id === scheduleId && s.tutor_id === this.currentUser?.id);
    if (!schedule || !schedule.reschedule_request) {
      return { success: false, message: 'Pengajuan reschedule tidak ditemukan.' };
    }

    const now = new Date().toISOString();
    const req = schedule.reschedule_request;

    this.schedules = this.schedules.map((s) => {
      if (s.id !== scheduleId) return s;
      return {
        ...s,
        start_at: decision === 'approved' ? req.proposed_start_at : s.start_at,
        end_at: decision === 'approved' ? req.proposed_end_at : s.end_at,
        status: decision === 'approved' ? 'rescheduled' : s.status,
        reschedule_request: {
          ...req,
          status: decision,
          tutor_response: tutorResponse?.trim() || undefined,
          responded_at: now,
        },
      };
    });

    this.saveData(STORAGE_KEYS.SCHEDULES, this.schedules);
    this.logAudit('RESPOND_RESCHEDULE', 'schedule', scheduleId, { decision, tutorResponse });
    this.notify();
    return {
      success: true,
      message:
        decision === 'approved'
          ? 'Reschedule disetujui. Jadwal pertemuan otomatis diperbarui.'
          : 'Pengajuan reschedule ditolak.',
    };
  }

  // TUTOR AVAILABILITY SLOTS
  getTutorAvailability(tutorId?: string, includeInactive = false): TutorAvailabilitySlot[] {
    const targetTutorId = tutorId || (this.currentUser?.role === 'tutor' ? this.currentUser.id : undefined);
    if (!targetTutorId) return [];
    return this.tutorAvailability
      .filter((slot) => slot.tutor_id === targetTutorId && (includeInactive || slot.is_active))
      .sort((a, b) => {
        if (a.day_of_week !== b.day_of_week) return a.day_of_week - b.day_of_week;
        return a.start_time.localeCompare(b.start_time);
      });
  }

  saveTutorAvailabilitySlot(data: {
    id?: string;
    day_of_week: 0 | 1 | 2 | 3 | 4 | 5 | 6;
    start_time: string;
    end_time: string;
    note?: string;
    is_active?: boolean;
  }): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'tutor') {
      return { success: false, message: 'Hanya tutor yang dapat mengatur kesediaan jadwal.' };
    }
    if (!data.start_time || !data.end_time || data.end_time <= data.start_time) {
      return { success: false, message: 'Jam selesai harus lebih besar dari jam mulai.' };
    }

    const now = new Date().toISOString();
    if (data.id) {
      this.tutorAvailability = this.tutorAvailability.map((slot) =>
        slot.id === data.id && slot.tutor_id === this.currentUser?.id
          ? {
              ...slot,
              day_of_week: data.day_of_week,
              start_time: data.start_time,
              end_time: data.end_time,
              note: data.note?.trim() || undefined,
              is_active: data.is_active ?? slot.is_active,
              updated_at: now,
            }
          : slot
      );
    } else {
      const newSlot: TutorAvailabilitySlot = {
        id: generateUUID(),
        tutor_id: this.currentUser.id,
        day_of_week: data.day_of_week,
        start_time: data.start_time,
        end_time: data.end_time,
        note: data.note?.trim() || undefined,
        is_active: data.is_active ?? true,
        updated_at: now,
      };
      this.tutorAvailability = [...this.tutorAvailability, newSlot];
    }

    this.saveData(STORAGE_KEYS.TUTOR_AVAILABILITY, this.tutorAvailability);
    this.logAudit('SAVE_TUTOR_AVAILABILITY', 'tutor_availability', data.id, {
      day_of_week: data.day_of_week,
      start_time: data.start_time,
      end_time: data.end_time,
    });
    this.notify();
    return { success: true, message: 'Slot kesediaan jadwal tutor berhasil disimpan.' };
  }

  deleteTutorAvailabilitySlot(id: string): { success: boolean; message: string } {
    if (this.currentUser?.role !== 'tutor') {
      return { success: false, message: 'Akses ditolak.' };
    }
    this.tutorAvailability = this.tutorAvailability.filter(
      (slot) => !(slot.id === id && slot.tutor_id === this.currentUser?.id)
    );
    this.saveData(STORAGE_KEYS.TUTOR_AVAILABILITY, this.tutorAvailability);
    this.logAudit('DELETE_TUTOR_AVAILABILITY', 'tutor_availability', id);
    this.notify();
    return { success: true, message: 'Slot kesediaan jadwal dihapus.' };
  }
}

export const appStore = new AppStore();

// React Hook to consume store reactively
export function useAppStore() {
  const [, setTick] = useState(0);

  useEffect(() => {
    return appStore.subscribe(() => {
      setTick((t) => t + 1);
    });
  }, []);

  return appStore;
}
