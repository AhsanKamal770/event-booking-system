import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ToastContainer } from './components/ToastContainer';
import { SidebarLayout } from './components/SidebarLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { BookingsPage } from './pages/BookingsPage';
import { HallsPage } from './pages/HallsPage';
import { CustomersPage } from './pages/CustomersPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ReportsPage } from './pages/ReportsPage';
import { BackupPage } from './pages/BackupPage';
import { LicensePage } from './pages/LicensePage';
import { UpdatesPage } from './pages/UpdatesPage';
import { SettingsPage } from './pages/SettingsPage';

function AppShell() {
  const { loading, session } = useApp();
  const [activePage, setActivePage] = useState('dashboard');
  const [pendingAction, setPendingAction] = useState(null);

  const handleNavigate = (page, action = null) => {
    setActivePage(page);
    setPendingAction(action);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white text-sm">
        Initializing Event Hall Booking System...
      </div>
    );
  }

  // Protected route gate: must have authenticated owner session
  if (!session) {
    return <LoginPage />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleNavigate} />;
      case 'bookings':
        return (
          <BookingsPage
            autoOpenNew={pendingAction === 'new-booking'}
            onClearAutoOpen={() => setPendingAction(null)}
          />
        );
      case 'halls':
        return <HallsPage />;
      case 'customers':
        return <CustomersPage />;
      case 'payments':
        return <PaymentsPage />;
      case 'reports':
        return <ReportsPage />;
      case 'backup':
        return <BackupPage />;
      case 'license':
        return <LicensePage />;
      case 'updates':
        return <UpdatesPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <SidebarLayout activePage={activePage} onNavigate={handleNavigate}>
      {renderPage()}
    </SidebarLayout>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
      <ToastContainer />
    </AppProvider>
  );
}
