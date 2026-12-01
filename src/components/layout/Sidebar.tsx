import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAppStore } from '../../lib/store';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  BookOpenCheck,
  TrendingUp,
  FileText,
  UserCog,
  ShieldCheck,
  History,
  Target,
  Sparkles,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const store = useAppStore();
  const currentUser = store.currentUser;
  const isAdmin = currentUser?.role === 'admin';
  const isParent = currentUser?.role === 'parent';

  // Navigation Items
  const tutorNavItems = [
    { to: '/tutor', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/tutor/students', label: 'Data Siswa & Wali', icon: Users },
    { to: '/tutor/programs', label: 'Program & Target', icon: Target },
    { to: '/tutor/schedules', label: 'Jadwal & Kehadiran', icon: CalendarDays },
    { to: '/tutor/sessions', label: 'Monitoring Calistung', icon: BookOpenCheck },
    { to: '/tutor/progress', label: 'Grafik Perkembangan', icon: TrendingUp },
    { to: '/tutor/reports', label: 'Rapor Bulanan & WA', icon: FileText },
  ];

  const adminNavItems = [
    { to: '/admin', label: 'Dashboard Akun', icon: LayoutDashboard, end: true },
    { to: '/admin/tutors', label: 'Kelola Akun Tutor', icon: UserCog },
    { to: '/admin/audit', label: 'Log Aktivitas Akun', icon: History },
  ];

  const parentNavItems = [
    { to: '/parent', label: 'Ringkasan Anak', icon: LayoutDashboard, end: true },
    { to: '/parent/sessions', label: 'Laporan Pertemuan', icon: BookOpenCheck },
    { to: '/parent/schedules', label: 'Jadwal & Reschedule', icon: CalendarDays },
    { to: '/parent/availability', label: 'Kesediaan Tutor', icon: Target },
  ];

  const navItems = isAdmin ? adminNavItems : isParent ? parentNavItems : tutorNavItems;

  return (
    <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slateGray-200 min-h-[calc(100vh-4rem)] p-4">
      {/* Role Notice Card */}
      <div className={`p-3 rounded-lg mb-4 border ${isAdmin ? 'bg-slateGray-100 border-slateGray-200 text-slateGray-800' : isParent ? 'bg-sageGreen/30 border-sageGreen-300 text-navyInk-800' : 'bg-slateGray-50 border-slateGray-200 text-navyInk-800'}`}>
        <div className="flex items-center gap-2">
          {isAdmin ? (
            <ShieldCheck className="w-4 h-4 text-slateGray-600 shrink-0" />
          ) : isParent ? (
            <Users className="w-4 h-4 text-deepSage shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-navyInk-600 shrink-0" />
          )}
          <span className="text-xs font-bold uppercase tracking-wider text-navyInk-800">
            {isAdmin ? 'Portal Admin' : isParent ? 'Portal Orang Tua' : 'Portal Tutor'}
          </span>
        </div>
        <p className="text-[11px] mt-1 text-slateGray-500 line-clamp-2">
          {isAdmin
            ? 'Pengelolaan kredensial akun tutor dan hak akses sistem.'
            : isParent
            ? 'Pantau perkembangan calistung, laporan pertemuan, dan jadwal les anak.'
            : 'Pengelolaan operasional les & evaluasi calistung anak.'}
        </p>
      </div>

      {/* Nav Links */}
      <nav className="space-y-1 flex-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-navyInk-700 text-white shadow-xs'
                    : 'text-slateGray-600 hover:bg-slateGray-100 hover:text-navyInk-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="pt-4 mt-auto border-t border-slateGray-100 text-center">
        <p className="text-[11px] text-slateGray-400 font-medium">Bougenville Course v1.0 • Calistung</p>
        <p className="text-[10px] text-deepSage font-semibold mt-0.5">● Database & RLS Terisolasi</p>
      </div>
    </aside>
  );
};
