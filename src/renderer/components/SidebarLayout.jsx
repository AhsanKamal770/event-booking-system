import React from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  Building2,
  Users,
  CreditCard,
  BarChart3,
  Settings,
  DatabaseBackup,
  ShieldCheck,
  RefreshCw,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LICENSE_STATUS } from '@shared/constants';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings & Calendar', icon: CalendarDays },
  { id: 'halls', label: 'Halls', icon: Building2 },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
  { id: 'license', label: 'License', icon: ShieldCheck },
  { id: 'updates', label: 'Updates', icon: RefreshCw },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function SidebarLayout({ activePage, onNavigate, children }) {
  const { settings, session, license, isRestricted, appInfo, logout } = useApp();

  const licenseBadge = () => {
    if (isRestricted || license.status === LICENSE_STATUS.EXPIRED) {
      return {
        text: 'Restricted Mode (Expired)',
        cls: 'bg-red-100 text-red-700 border-red-200',
      };
    }
    if (license.status === LICENSE_STATUS.EXPIRING_SOON) {
      return {
        text: `Expiring in ${license.daysRemaining}d`,
        cls: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    }
    if (license.status === LICENSE_STATUS.TRIAL) {
      return {
        text: `Trial (${license.daysRemaining}d left)`,
        cls: 'bg-blue-100 text-blue-700 border-blue-200',
      };
    }
    return {
      text: `Licensed (${license.plan || 'Pro'})`,
      cls: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    };
  };

  const badge = licenseBadge();

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="no-print w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center text-white font-bold text-base shadow">
              EH
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-white truncate">
                {settings.businessName}
              </h1>
              <p className="text-xs text-slate-400">
                Hall Booking System v{appInfo.version}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <div className="px-3 py-2 mb-2 rounded-lg bg-slate-800/70">
            <p className="text-xs text-slate-400">Signed in as</p>
            <p className="text-sm font-semibold text-white truncate">
              {session?.user?.fullName || session?.user?.username}
            </p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-red-600/20 hover:text-red-300 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="no-print h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
            {activePage !== 'dashboard' ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="text-slate-500 hover:text-brand-600 font-medium transition-colors"
                >
                  Dashboard
                </button>
                <span className="text-slate-400" aria-hidden="true">/</span>
                <span className="font-semibold text-slate-800">
                  {NAV_ITEMS.find((n) => n.id === activePage)?.label || 'Dashboard'}
                </span>
              </>
            ) : (
              <span className="font-semibold text-slate-800">Dashboard</span>
            )}
          </nav>
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate('license')}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border ${badge.cls}`}
            >
              {badge.text}
            </button>
            <span className="text-xs text-slate-600 hidden sm:inline">
              Offline Local DB
            </span>
          </div>
        </header>

        {/* License Restriction Banner */}
        {isRestricted && (
          <div className="no-print bg-red-50 border-b border-red-200 px-6 py-2.5 flex items-center justify-between text-sm text-red-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>
                <strong>Restricted Mode:</strong> Your license has expired. Existing
                records, reports, and backups remain accessible, but creating or
                editing bookings and payments is disabled.
              </span>
            </div>
            <button
              onClick={() => onNavigate('license')}
              className="px-3 py-1 bg-red-600 text-white text-xs font-semibold rounded-md hover:bg-red-700 shrink-0"
            >
              Activate License
            </button>
          </div>
        )}

        <main className="flex-1 p-6 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
