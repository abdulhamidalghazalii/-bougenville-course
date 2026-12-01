import React, { useState } from 'react';
import { useAppStore } from '../../lib/store';
import { Profile } from '../../types';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import {
  UserPlus,
  Search,
  KeyRound,
  Power,
  Edit2,
  Mail,
  Phone,
  CheckCircle2,
  AlertCircle,
  Clock,
  Lock,
} from 'lucide-react';

export const TutorsManagementPage: React.FC = () => {
  const store = useAppStore();
  const tutors = store.tutors;

  const [searchTerm, setSearchTerm] = useState('');
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('all');

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [selectedTutor, setSelectedTutor] = useState<Profile | null>(null);

  // Forms state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('Syafa123!');
  const [newPassword, setNewPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 5000);
  };

  const syncAccountsWithFeedback = async (successText: string) => {
    const syncRes = await store.syncAccountsToCloud();
    if (syncRes.ok) {
      showToast(successText, 'success');
    } else {
      showToast(
        `${successText} Namun sinkronisasi cloud gagal (${syncRes.error}) — akun baru hanya tersimpan di perangkat ini.`,
        'error'
      );
    }
  };

  // Filtered tutors
  const filteredTutors = tutors.filter((t) => {
    const matchesSearch =
      t.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      filterActive === 'all' ||
      (filterActive === 'active' && t.is_active) ||
      (filterActive === 'inactive' && !t.is_active);
    return matchesSearch && matchesStatus;
  });

  const handleCreateTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!fullName.trim() || !email.trim() || !password) {
      setFormError('Nama lengkap, email, dan kata sandi awal wajib diisi.');
      return;
    }

    if (password.length < 6) {
      setFormError('Kata sandi awal minimal 6 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Tarik daftar akun terbaru dulu agar tidak menimpa perubahan dari device lain
      await store.syncFromSupabase();

      const res = store.createTutor({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password: password,
      });

      if (res.success) {
        setIsCreateOpen(false);
        setFullName('');
        setEmail('');
        setPhone('');
        setPassword('Syafa123!');
        await syncAccountsWithFeedback(res.message);
      } else {
        setFormError(res.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEdit = (tutor: Profile) => {
    setSelectedTutor(tutor);
    setFullName(tutor.full_name);
    setPhone(tutor.phone || '');
    setFormError('');
    setIsEditOpen(true);
  };

  const handleUpdateTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTutor) return;

    if (!fullName.trim()) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }

    const res = store.updateTutor(selectedTutor.id, {
      full_name: fullName.trim(),
      phone: phone.trim(),
    });

    if (res.success) {
      setIsEditOpen(false);
      await syncAccountsWithFeedback(res.message);
    } else {
      setFormError(res.message);
    }
  };

  const handleToggleActive = async (tutor: Profile) => {
    const res = store.toggleTutorActive(tutor.id);
    if (res.success) {
      await syncAccountsWithFeedback(res.message);
    } else {
      showToast(res.message, 'error');
    }
  };

  const handleOpenReset = (tutor: Profile) => {
    setSelectedTutor(tutor);
    setNewPassword('');
    setFormError('');
    setIsResetPasswordOpen(true);
  };

  const handleSaveResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTutor) return;

    if (newPassword.length < 6) {
      setFormError('Kata sandi baru minimal harus 6 karakter.');
      return;
    }

    const res = store.resetTutorPassword(selectedTutor.id, newPassword);
    if (res.success) {
      setIsResetPasswordOpen(false);
      await syncAccountsWithFeedback(res.message);
    } else {
      setFormError(res.message);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-20 right-6 z-50 p-4 rounded-2xl shadow-xl border flex items-center gap-3 animate-in slide-in-from-top-5 duration-200 ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="text-sm font-semibold">{toastMessage.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slateNavy-900 tracking-tight">
            Manajemen Akun Tutor
          </h1>
          <p className="text-sm text-slateNavy-500 mt-1">
            Buat akun tutor baru, kelola status aktif/nonaktif, dan atur kata sandi login tutor.
          </p>
        </div>
        <Button
          variant="primary"
          leftIcon={<UserPlus className="w-4 h-4" />}
          onClick={() => {
            setFullName('');
            setEmail('');
            setPhone('');
            setPassword('Syafa123!');
            setFormError('');
            setIsCreateOpen(true);
          }}
        >
          Tambah Tutor Baru
        </Button>
      </div>

      {/* Cloud Sync Warning Banner */}
      {(store.syncStatus === 'error' || store.syncStatus === 'offline') && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Sinkronisasi Cloud Tidak Aktif</span>
              <span>
                Perubahan akun mentor hanya tersimpan di perangkat ini ({store.syncError || 'Supabase offline'}). Pastikan URL/Key Supabase aktif dan skrip <code className="font-mono">supabase/setup_sync.sql</code> sudah dijalankan.
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void store.syncFromSupabase()}
          >
            Coba Sinkronkan
          </Button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="w-full sm:w-72">
            <Input
              placeholder="Cari nama atau email tutor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-xs font-semibold text-slateNavy-500 mr-1">Status:</span>
            {(['all', 'active', 'inactive'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterActive(status)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  filterActive === status
                    ? 'bg-brand-500 text-white shadow-sm shadow-brand-500/20'
                    : 'bg-slateNavy-100 text-slateNavy-600 hover:bg-slateNavy-200'
                }`}
              >
                {status === 'all' ? 'Semua' : status === 'active' ? 'Aktif' : 'Nonaktif'}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Tutor Cards List */}
      {filteredTutors.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <UserPlus className="w-10 h-10 text-brand-400 mx-auto" />
          <h3 className="font-bold text-slateNavy-800">Belum Ada Akun Tutor Terdaftar</h3>
          <p className="text-xs text-slateNavy-500 max-w-sm mx-auto">
            Klik tombol di bawah untuk mendaftarkan tutor pertama yang akan mengajar siswa les di Bougenville Course.
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
          >
            Tambah Akun Tutor Sekarang
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTutors.map((tutor) => (
            <Card key={tutor.id} className="p-5 flex flex-col justify-between" hoverEffect>
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-base shrink-0">
                      {tutor.full_name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slateNavy-900 leading-tight">{tutor.full_name}</h3>
                      <Badge variant={tutor.is_active ? 'green' : 'rose'} size="sm" className="mt-1">
                        {tutor.is_active ? 'Akun Aktif' : 'Dinonaktifkan'}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slateNavy-600 my-4 bg-cream-50/70 p-3 rounded-xl border border-slateNavy-100">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slateNavy-400 shrink-0" />
                    <span className="truncate">{tutor.email}</span>
                  </div>
                  {tutor.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slateNavy-400 shrink-0" />
                      <span>{tutor.phone}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-slateNavy-400 text-[11px] pt-1 border-t border-slateNavy-100">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Login Terakhir:{' '}
                      {tutor.last_sign_in_at
                        ? new Date(tutor.last_sign_in_at).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Belum pernah'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions Toolbar */}
              <div className="pt-3 border-t border-slateNavy-100 flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                  onClick={() => handleOpenEdit(tutor)}
                >
                  Edit
                </Button>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    title="Atur ulang kata sandi tutor"
                    leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                    onClick={() => handleOpenReset(tutor)}
                  >
                    Kata Sandi
                  </Button>

                  <Button
                    variant={tutor.is_active ? 'danger' : 'success'}
                    size="sm"
                    title={tutor.is_active ? 'Nonaktifkan akun tutor' : 'Aktifkan akun tutor'}
                    leftIcon={<Power className="w-3.5 h-3.5" />}
                    onClick={() => handleToggleActive(tutor)}
                  >
                    {tutor.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Tambah Tutor Baru */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Buat Akun Tutor Baru"
        description="Akun tutor akan dapat langsung masuk dan mengelola siswa les binaannya."
      >
        <form onSubmit={handleCreateTutor} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Nama Lengkap & Gelar Tutor *"
            placeholder="Contoh: Siti Nurhaliza, S.Pd"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />

          <Input
            label="Alamat Email Tutor *"
            type="email"
            placeholder="contoh: siti@bougenvillecourse.id"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <Input
            label="Nomor WhatsApp"
            placeholder="081234567890"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          <Input
            label="Kata Sandi Awal Tutor *"
            type="text"
            placeholder="Minimal 6 karakter (contoh: Syafa123!)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />

          <div className="p-3 rounded-2xl bg-brand-50 border border-brand-100 text-xs text-brand-800">
            Berikan alamat email dan kata sandi di atas kepada tutor agar mereka dapat langsung login.
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slateNavy-100">
            <Button variant="outline" type="button" onClick={() => setIsCreateOpen(false)} disabled={isSubmitting}>
              Batal
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
              Simpan & Daftarkan Tutor
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Edit Informasi Tutor */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title="Edit Informasi Tutor"
        description={`Mengubah data akun untuk ${selectedTutor?.email}`}
      >
        <form onSubmit={handleUpdateTutor} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Nama Lengkap & Gelar Tutor *"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />

          <Input
            label="Nomor WhatsApp"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-slateNavy-100">
            <Button variant="outline" type="button" onClick={() => setIsEditOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit">
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Reset Kata Sandi Tutor */}
      <Modal
        isOpen={isResetPasswordOpen}
        onClose={() => setIsResetPasswordOpen(false)}
        title="Atur Ulang Kata Sandi Tutor"
        description={`Ubah kata sandi login untuk ${selectedTutor?.full_name} (${selectedTutor?.email})`}
      >
        <form onSubmit={handleSaveResetPassword} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Kata Sandi Baru *"
            type="text"
            placeholder="Minimal 6 karakter"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-slateNavy-100">
            <Button variant="outline" type="button" onClick={() => setIsResetPasswordOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit">
              Simpan Kata Sandi Baru
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
