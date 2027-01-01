import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  CalendarClock,
  DoorOpen,
  Wallet,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { dashboardRepository } from '@database';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate, getSlotLabel } from '../utils/formatters';

const PIE_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

export function DashboardPage({ onNavigate }) {
  const { settings } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardRepository.getDashboardData();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-600 text-sm">
        Loading dashboard analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center space-y-3">
        <p className="text-sm font-medium text-red-800">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;
  const { stats, monthlyTrends, hallStats, paymentStats, todaysEventsList, upcomingEventsList } = data;
  const currency = settings.currency || 'PKR';

  const kpis = [
    {
      label: 'Total Bookings',
      value: stats.totalBookings,
      sub: `${stats.cancelledCount} cancelled`,
      icon: CalendarCheck,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      label: "Today's Events",
      value: stats.todaysEventsCount,
      sub: 'Scheduled today',
      icon: Clock,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Upcoming Events',
      value: stats.upcomingEventsCount,
      sub: 'Confirmed future events',
      icon: CalendarClock,
      color: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'Available Slots Today',
      value: `${stats.availableSlotsToday} / ${stats.totalSlotsToday}`,
      sub: 'Across active halls',
      icon: DoorOpen,
      color: 'bg-teal-50 text-teal-600',
    },
    {
      label: 'Total Received Revenue',
      value: formatCurrency(stats.totalReceivedRevenue, currency),
      sub: 'Net collected payments',
      icon: Wallet,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Outstanding Balances',
      value: formatCurrency(stats.outstandingBalances, currency),
      sub: 'Receivable from bookings',
      icon: AlertCircle,
      color: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Business Overview</h2>
          <p className="text-sm text-slate-500">
            Real-time hall bookings, revenue, and availability from local database
          </p>
        </div>
        <button
          onClick={() => onNavigate('bookings', 'new-booking')}
          className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg shadow-sm"
        >
          + New Booking
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white rounded-xl border border-slate-200 p-5 flex items-start justify-between shadow-sm"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {kpi.label}
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1.5">{kpi.value}</p>
                <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
              </div>
              <div className={`p-2.5 rounded-lg ${kpi.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">
            Monthly Revenue ({currency})
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="revenue" name="Revenue" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">
            Booking Trends (Confirmed vs Cancelled)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="bookings"
                  name="Confirmed"
                  stroke="#10b981"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="cancelled"
                  name="Cancelled"
                  stroke="#ef4444"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">
            Hall-wise Booking Statistics
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hallStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="bookings" name="Confirmed Bookings" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-4">
            Payment Statistics by Method
          </h3>
          {paymentStats.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              No payments recorded yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentStats}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {paymentStats.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Today's & Upcoming Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">Today's Events</h3>
          {todaysEventsList.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No events scheduled for today.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {todaysEventsList.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {b.eventType} — {b.customerName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {b.hallName} • {getSlotLabel(b.timeSlot)}
                    </p>
                  </div>
                  <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                    {b.guestCount} guests
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">Upcoming Events</h3>
          {upcomingEventsList.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No upcoming events booked.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingEventsList.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {b.eventType} — {b.customerName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(b.eventDate)} • {b.hallName}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    Bal: {formatCurrency(b.remainingBalance, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
