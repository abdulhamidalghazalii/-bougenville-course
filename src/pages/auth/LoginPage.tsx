import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../lib/store';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import {
  GraduationCap,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const store = useAppStore();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Silakan masukkan alamat email dan kata sandi.');
      return;
    }

    setIsLoading(true);

    // Pastikan daftar akun terbaru dari Supabase sudah ditarik sebelum verifikasi login
    const synced = await store.syncFromSupabase();
    const res = store.login(email, password);

    if (res.success && res.user) {
      if (res.user.role === 'admin') {
        navigate('/admin');
      } else if (res.user.role === 'parent') {
        navigate('/parent');
      } else {
        navigate('/tutor');
      }
    } else {
      if (!synced && store.syncError) {
        setError(`${res.message} (Sinkronisasi cloud gagal: ${store.syncError})`);
      } else {
        setError(res.message);
      }
    }

    setIsLoading(false);
  };

  return (
    <div className="min-h-screen bg-slateGray-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-navyInk-700 text-white shadow-subtle mb-3">
          <GraduationCap className="w-8 h-8 text-softBlue-100" />
        </div>
        <h1 className="text-2xl font-bold text-navyInk-700 tracking-tight">Bougenville Course</h1>
        <p className="text-xs text-slateGray-500 mt-1 font-medium">
          Sistem Manajemen Les Privat & Monitoring Belajar Calistung Anak
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-7 px-6 sm:px-8 shadow-card rounded-xl border border-slateGray-200 space-y-5">
          <div>
            <div className="mb-4">
              <h2 className="text-base font-bold text-navyInk-700">Masuk ke Akun Anda</h2>
              <p className="text-xs text-slateGray-500">
                Masukkan email dan kata sandi akun operasional Bougenville Course.
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3.5">
              <Input
                label="Alamat Email"
                type="email"
                placeholder="admin@bougenvillecourse.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4 text-slateGray-400" />}
                autoComplete="email"
                required
              />

              <Input
                label="Kata Sandi"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-slateGray-400" />}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="text-slateGray-400 hover:text-navyInk-700 transition-colors focus:outline-none"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
                autoComplete="current-password"
                required
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full"
                  isLoading={isLoading}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Masuk ke Sistem
                </Button>
              </div>
            </form>
          </div>
        </div>

        <div className="mt-5 text-center text-xs text-slateGray-500 space-y-1">
          <p className="flex items-center justify-center gap-1.5 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-deepSage" />
            <span>Sistem Bimbingan Calistung Terpadu Bougenville Course</span>
          </p>
        </div>
      </div>
    </div>
  );
};
