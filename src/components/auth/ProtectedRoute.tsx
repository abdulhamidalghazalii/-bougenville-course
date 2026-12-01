import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAppStore } from '../../lib/store';
import { UserRole } from '../../types';
import { AlertTriangle, LogOut } from 'lucide-react';
import { Button } from '../ui/Button';

interface ProtectedRouteProps {
  allowedRole?: UserRole;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRole }) => {
  const store = useAppStore();
  const currentUser = store.currentUser;

  // 1. Not logged in
  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  // 2. Inactive user (Per Section 4B: "Jika tutor dinonaktifkan, aksesnya harus ditolak oleh backend, bukan hanya disembunyikan")
  if (!currentUser.is_active) {
    return (
      <div className="min-h-screen bg-slateGray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl max-w-md w-full p-8 shadow-card text-center border border-rose-200">
          <div className="w-14 h-14 rounded-xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center mb-4">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-navyInk-900">Akun Anda Dinonaktifkan</h2>
          <p className="text-xs text-slateGray-500 mt-2 mb-6">
            Akses ke sistem Bougenville Course ditangguhkan oleh Administrator. Silakan hubungi admin lembaga untuk mengaktifkan kembali akun Anda.
          </p>
          <Button
            variant="outline"
            leftIcon={<LogOut className="w-4 h-4" />}
            onClick={() => {
              store.logout();
            }}
          >
            Keluar dari Akun
          </Button>
        </div>
      </div>
    );
  }

  // 3. Role mismatch
  if (allowedRole && currentUser.role !== allowedRole) {
    const fallback =
      currentUser.role === 'admin' ? '/admin' : currentUser.role === 'parent' ? '/parent' : '/tutor';
    return <Navigate to={fallback} replace />;
  }

  return <Outlet />;
};
