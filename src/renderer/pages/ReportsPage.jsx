import React, { useEffect, useState, useCallback } from 'react';
import { Printer, Download, Search, ArrowUpDown } from 'lucide-react';
import { reportsRepository } from '@database';
import { useApp } from '../context/AppContext';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getSlotLabel,
  exportToCsv,
} from '../utils/formatters';

const REPORT_TABS = [
  { id: 'daily', label: 'Daily Bookings' },
  { id: 'monthly', label: 'Monthly Bookings' },
  { id: 'datewise', label: 'Date-wise Bookings' },
  { id: 'hallwise', label: 'Hall-wise Bookings' },
  { id: 'revenue', label: 'Revenue Report' },
  { id: 'payments', label: 'Payment Report' },
  { id: 'outstanding', label: 'Outstanding Balances' },
  { id: 'cancelled', label: 'Cancelled Bookings' },
];

export function ReportsPage() {
  const { settings, addToast } = useApp();
  const currency = settings.currency || 'PKR';

  const today = new Date().toISOString().slice(0, 10);
  const firstOfMonth = `${today.slice(0, 7)}-01`;

  const [activeTab, setActiveTab] = useState('datewise');
  const [startDate, setStartDate] = useState(firstOfMonth);
  const [endDate, setEndDate] = useState('');
  const [hallId, setHallId] = useState('all');
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const effectiveStart = activeTab === 'daily' ? today : startDate;
      const effectiveEnd = activeTab === 'daily' ? today : endDate;
      const res = await reportsRepository.getBookingReportData({
        startDate: effectiveStart,
        endDate: effectiveEnd,
        hallId,
        search,
      });
      setData(res);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [activeTab, today, startDate, endDate, hallId, search, addToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handlePrint = async () => {
    if (window.electronAPI?.app?.print) {
      await window.electronAPI.app.print();
    } else {
      window.print();
    }
  };

  const getActiveRows = () => {
    if (!data) return [];
    let list;
    switch (activeTab) {
      case 'cancelled':
        list = data.cancelledBookings;
        break;
      case 'outstanding':
        list = data.outstandingBookings;
        break;
      case 'payments':
      case 'revenue':
        list = data.payments;
        break;
      default:
        list = data.allBookings;
    }
    const sorted = [...list].sort((a, b) => {
      const aKey = a.eventDate || a.paymentDate || '';
      const bKey = b.eventDate || b.paymentDate || '';
      return sortAsc ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey);
    });
    return sorted;
  };

  const handleExportCsv = () => {
    const rows = getActiveRows();
    if (activeTab === 'payments' || activeTab === 'revenue') {
      exportToCsv(
        `report-${activeTab}-${today}.csv`,
        ['Date', 'Booking ID', 'Customer', 'Hall', 'Type', 'Method', 'Reference', 'Amount'],
        rows.map((p) => [
          p.paymentDate,
          p.bookingNumber,
          p.customerName,
          p.hallName,
          p.type,
          p.method,
          p.reference || '',
          p.type === 'refund' ? -p.amount : p.amount,
        ])
      );
    } else {
      exportToCsv(
        `report-${activeTab}-${today}.csv`,
        [
          'Booking ID',
          'Event Date',
          'Time Slot',
          'Hall',
          'Customer',
          'Phone',
          'Event Type',
          'Guests',
          'Total',
          'Paid',
          'Balance',
          'Status',
        ],
        rows.map((b) => [
          b.bookingNumber,
          b.eventDate,
          b.timeSlot,
          b.hallName,
          b.customerName,
          b.customerPhone,
          b.eventType,
          b.guestCount,
          b.totalAmount,
          b.paidAmount,
          b.remainingBalance,
          b.status,
        ])
      );
    }
    addToast('CSV exported successfully.', 'success');
  };

  const rows = getActiveRows();
  const isPaymentView = activeTab === 'payments' || activeTab === 'revenue';

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Reports & Analytics</h2>
          <p className="text-sm text-slate-500">
            Generate, filter, print, and export business reports
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg"
          >
            <Printer className="w-4 h-4" />
            Print Report
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 bg-white p-2 rounded-xl border border-slate-200">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              activeTab === t.id
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bookings or payments..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
        {activeTab !== 'daily' && (
          <>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </>
        )}
        <select
          value={hallId}
          onChange={(e) => setHallId(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">All Halls</option>
          {data?.halls?.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
        <button
          onClick={() => setSortAsc((s) => !s)}
          className="inline-flex items-center gap-1 px-3 py-2 border border-slate-300 rounded-lg text-sm hover:bg-slate-50"
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
          {sortAsc ? 'Oldest First' : 'Newest First'}
        </button>
      </div>

      {/* Summary Cards */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Confirmed Bookings</p>
            <p className="text-xl font-bold text-slate-900 mt-1">
              {data.summary.confirmedCount}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Total Booked Value</p>
            <p className="text-xl font-bold text-slate-900 mt-1">
              {formatCurrency(data.summary.totalBookedValue, currency)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Total Collected</p>
            <p className="text-xl font-bold text-emerald-700 mt-1">
              {formatCurrency(data.summary.totalCollected, currency)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Total Outstanding</p>
            <p className="text-xl font-bold text-amber-700 mt-1">
              {formatCurrency(data.summary.totalOutstanding, currency)}
            </p>
          </div>
        </div>
      )}

      {/* Report Table */}
      <div className="print-container bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">
            {REPORT_TABS.find((t) => t.id === activeTab)?.label} ({rows.length} records)
          </h3>
          <span className="text-xs text-slate-500">{settings.businessName}</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading report...</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No records match the selected report criteria.
          </div>
        ) : isPaymentView ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Date</th>
                  <th className="text-left px-4 py-2.5">Booking ID</th>
                  <th className="text-left px-4 py-2.5">Customer</th>
                  <th className="text-left px-4 py-2.5">Hall</th>
                  <th className="text-left px-4 py-2.5">Method</th>
                  <th className="text-right px-4 py-2.5">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 text-xs">{formatDateTime(p.paymentDate)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.bookingNumber}</td>
                    <td className="px-4 py-2.5">{p.customerName}</td>
                    <td className="px-4 py-2.5">{p.hallName}</td>
                    <td className="px-4 py-2.5">{p.method}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {p.type === 'refund' ? '-' : ''}
                      {formatCurrency(p.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Booking ID</th>
                  <th className="text-left px-4 py-2.5">Date & Slot</th>
                  <th className="text-left px-4 py-2.5">Hall</th>
                  <th className="text-left px-4 py-2.5">Customer</th>
                  <th className="text-right px-4 py-2.5">Total</th>
                  <th className="text-right px-4 py-2.5">Paid</th>
                  <th className="text-right px-4 py-2.5">Balance</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{b.bookingNumber}</td>
                    <td className="px-4 py-2.5">
                      <div>{formatDate(b.eventDate)}</div>
                      <div className="text-xs text-slate-500">{getSlotLabel(b.timeSlot)}</div>
                    </td>
                    <td className="px-4 py-2.5">{b.hallName}</td>
                    <td className="px-4 py-2.5">
                      <div>{b.customerName}</div>
                      <div className="text-xs text-slate-500">{b.customerPhone}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {formatCurrency(b.totalAmount, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-emerald-700">
                      {formatCurrency(b.paidAmount, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-amber-700 font-semibold">
                      {formatCurrency(b.remainingBalance, currency)}
                    </td>
                    <td className="px-4 py-2.5 capitalize">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
