import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Search,
  Calendar as CalendarIcon,
  List,
  Edit2,
  XCircle,
  Printer,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  bookingRepository,
  hallRepository,
  receiptRepository,
} from '@database';
import { useApp } from '../context/AppContext';
import {
  EVENT_TYPES,
  PAYMENT_METHODS,
  TIME_SLOTS,
  BOOKING_STATUS,
} from '@shared/constants';
import { formatCurrency, formatDate, getSlotLabel } from '../utils/formatters';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ReceiptModal } from '../components/ReceiptModal';

export function BookingsPage({ autoOpenNew = false, onClearAutoOpen }) {
  const { settings, addToast, isRestricted } = useApp();
  const currency = settings.currency || 'PKR';

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'calendar'
  const [bookings, setBookings] = useState([]);
  const [halls, setHalls] = useState([]);
  const [loading, setLoading] = useState(true);

  // List filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [hallFilter, setHallFilter] = useState('all');

  // Calendar state
  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth() + 1);
  const [calendarData, setCalendarData] = useState({ halls: [], bookings: [] });

  // Booking modal state
  const [showModal, setShowModal] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [slotCheck, setSlotCheck] = useState({ checking: false, available: true, msg: '' });
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerAddress: '',
    eventType: EVENT_TYPES[0],
    eventDate: today.toISOString().slice(0, 10),
    hallId: '',
    timeSlot: 'afternoon',
    guestCount: 100,
    totalAmount: 0,
    advancePayment: 0,
    paymentMethod: 'Cash',
    paymentReference: '',
    notes: '',
  });

  // Cancel dialog & Receipt modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [activeReceipt, setActiveReceipt] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hList, bList, cal] = await Promise.all([
        hallRepository.getAllHalls(),
        bookingRepository.getAllBookings({
          search,
          status: statusFilter,
          hallId: hallFilter,
        }),
        bookingRepository.getCalendarMonth(calYear, calMonth),
      ]);
      setHalls(hList);
      setBookings(bList);
      setCalendarData(cal);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, hallFilter, calYear, calMonth, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Close booking modal on Escape key for keyboard ergonomics
  useEffect(() => {
    if (!showModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showModal]);

  // Live slot availability check when modal is open
  useEffect(() => {
    if (!showModal || !form.hallId || !form.eventDate || !form.timeSlot) return;
    let active = true;
    (async () => {
      setSlotCheck({ checking: true, available: true, msg: '' });
      const res = await bookingRepository.checkSlotAvailability({
        hallId: Number(form.hallId),
        eventDate: form.eventDate,
        timeSlot: form.timeSlot,
        excludeBookingId: editingBooking ? editingBooking.id : null,
      });
      if (!active) return;
      if (res.available) {
        setSlotCheck({ checking: false, available: true, msg: 'Slot is available.' });
      } else {
        setSlotCheck({
          checking: false,
          available: false,
          msg: `Already booked (${res.conflictingBooking?.bookingNumber}).`,
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [showModal, form.hallId, form.eventDate, form.timeSlot, editingBooking]);

  const openNewBooking = (prefill = {}) => {
    const activeHalls = halls.filter((h) => h.isActive);
    const defaultHall = prefill.hallId
      ? halls.find((h) => h.id === Number(prefill.hallId))
      : activeHalls[0] || halls[0];
    const slot = prefill.timeSlot || 'afternoon';
    const charge = defaultHall
      ? slot === 'afternoon'
        ? defaultHall.afternoonCharge
        : defaultHall.eveningCharge
      : 0;

    setEditingBooking(null);
    setForm({
      customerName: '',
      customerPhone: '',
      customerAddress: '',
      eventType: EVENT_TYPES[0],
      eventDate: prefill.eventDate || new Date().toISOString().slice(0, 10),
      hallId: defaultHall ? String(defaultHall.id) : '',
      timeSlot: slot,
      guestCount: defaultHall ? Math.min(100, defaultHall.capacity) : 100,
      totalAmount: charge,
      advancePayment: Math.round(charge * 0.25),
      paymentMethod: 'Cash',
      paymentReference: '',
      notes: '',
    });
    setShowModal(true);
  };

  // Auto-open New Booking modal when launched from Dashboard shortcut
  useEffect(() => {
    if (autoOpenNew && !loading && halls.length > 0 && !isRestricted) {
      openNewBooking();
      onClearAutoOpen?.();
    }
  }, [autoOpenNew, loading, halls.length, isRestricted]);

  const openEditBooking = (b) => {
    setEditingBooking(b);
    setForm({
      customerName: b.customerName,
      customerPhone: b.customerPhone,
      customerAddress: b.customerAddress || '',
      eventType: b.eventType,
      eventDate: b.eventDate,
      hallId: String(b.hallId),
      timeSlot: b.timeSlot,
      guestCount: b.guestCount,
      totalAmount: b.totalAmount,
      advancePayment: b.advancePayment,
      paymentMethod: 'Cash',
      paymentReference: '',
      notes: b.notes || '',
    });
    setShowModal(true);
  };

  // Auto-open New Booking modal when launched from Dashboard shortcut
  useEffect(() => {
    if (autoOpenNew && !loading && halls.length > 0 && !isRestricted) {
      openNewBooking();
      onClearAutoOpen?.();
    }
  }, [autoOpenNew, loading, halls.length, isRestricted]);

  const handleHallOrSlotChange = (hallIdVal, slotVal) => {
    const selectedHall = halls.find((h) => h.id === Number(hallIdVal));
    if (selectedHall && !editingBooking) {
      const charge =
        slotVal === 'afternoon'
          ? selectedHall.afternoonCharge
          : selectedHall.eveningCharge;
      setForm((prev) => ({
        ...prev,
        hallId: String(hallIdVal),
        timeSlot: slotVal,
        totalAmount: charge,
        advancePayment: prev.advancePayment > 0 ? prev.advancePayment : Math.round(charge * 0.25),
      }));
    } else {
      setForm((prev) => ({ ...prev, hallId: String(hallIdVal), timeSlot: slotVal }));
    }
  };

  const handleSaveBooking = async (e) => {
    e.preventDefault();
    try {
      if (editingBooking) {
        await bookingRepository.updateBooking(editingBooking.id, form);
        addToast('Booking updated successfully.', 'success');
        setShowModal(false);
      } else {
        const res = await bookingRepository.createBooking(form);
        addToast(`Booking ${res.booking.bookingNumber} confirmed!`, 'success');
        setShowModal(false);
        setActiveReceipt(res.receipt);
      }
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      await bookingRepository.cancelBooking(cancelTarget.id, cancelReason);
      addToast(
        `Booking ${cancelTarget.bookingNumber} cancelled. Payment history preserved.`,
        'info'
      );
      setCancelTarget(null);
      setCancelReason('');
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handlePrintConfirmation = async (booking) => {
    const receipts = await receiptRepository.getReceiptsByBooking(booking.id);
    if (receipts.length > 0) {
      setActiveReceipt(receipts[receipts.length - 1]);
    } else {
      const stmt = await receiptRepository.generateStatementData(booking.id);
      setActiveReceipt(stmt);
    }
  };

  const selectedHallObj = halls.find((h) => h.id === Number(form.hallId));
  const capacityExceeded =
    selectedHallObj && Number(form.guestCount) > selectedHallObj.capacity;

  // Calendar grid computation
  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstDayOfWeek = new Date(calYear, calMonth - 1, 1).getDay();
  const monthLabel = new Date(calYear, calMonth - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const prevMonth = () => {
    if (calMonth === 1) {
      setCalYear((y) => y - 1);
      setCalMonth(12);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (calMonth === 12) {
      setCalYear((y) => y + 1);
      setCalMonth(1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Booking Management & Calendar
          </h2>
          <p className="text-sm text-slate-500">
            Create, edit, reschedule, and track hall bookings with conflict prevention
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'list'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List View
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'calendar'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Visual Calendar
            </button>
          </div>

          <button
            disabled={isRestricted}
            onClick={() => openNewBooking()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Booking
          </button>
        </div>
      </div>

      {viewMode === 'list' ? (
        <>
          {/* Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Booking ID, customer, phone, event..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <select
              value={hallFilter}
              onChange={(e) => setHallFilter(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="all">All Halls</option>
              {halls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Bookings Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading bookings...
              </div>
            ) : bookings.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  No bookings found matching your filters.
                </p>
                {(search || statusFilter !== 'all' || hallFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('all');
                      setHallFilter('all');
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-lg border border-brand-200"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3">Booking ID</th>
                      <th className="text-left px-4 py-3">Customer</th>
                      <th className="text-left px-4 py-3">Hall & Event</th>
                      <th className="text-left px-4 py-3">Date & Slot</th>
                      <th className="text-right px-4 py-3">Total / Paid</th>
                      <th className="text-right px-4 py-3">Balance</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-right px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                          {b.bookingNumber}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{b.customerName}</div>
                          <div className="text-xs text-slate-500">{b.customerPhone}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{b.hallName}</div>
                          <div className="text-xs text-slate-500">
                            {b.eventType} • {b.guestCount} guests
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{formatDate(b.eventDate)}</div>
                          <div className="text-xs text-slate-500">
                            {getSlotLabel(b.timeSlot)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="font-medium">
                            {formatCurrency(b.totalAmount, currency)}
                          </div>
                          <div className="text-xs text-emerald-700">
                            Paid: {formatCurrency(b.paidAmount, currency)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-amber-700">
                          {formatCurrency(b.remainingBalance, currency)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 text-xs font-semibold rounded-full capitalize ${
                              b.status === BOOKING_STATUS.CONFIRMED
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => handlePrintConfirmation(b)}
                              title="Print Receipt"
                              className="p-1.5 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {b.status === BOOKING_STATUS.CONFIRMED && (
                              <>
                                <button
                                  disabled={isRestricted}
                                  onClick={() => openEditBooking(b)}
                                  title="Edit / Reschedule"
                                  className="p-1.5 text-slate-600 hover:text-brand-600 hover:bg-brand-50 disabled:opacity-40 rounded"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  disabled={isRestricted}
                                  onClick={() => setCancelTarget(b)}
                                  title="Cancel Booking"
                                  className="p-1.5 text-slate-600 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 rounded"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Visual Booking Calendar */
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={prevMonth}
                className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h3 className="text-base font-bold text-slate-900 min-w-[160px] text-center">
                {monthLabel}
              </h3>
              <button
                onClick={nextMonth}
                className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400" />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-brand-100 border border-brand-500" />
                Booked
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-red-50 border border-red-300" />
                Cancelled (Slot Free)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-xs font-semibold text-slate-500 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[115px] bg-slate-50/50 rounded-lg" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateStr = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(
                dayNum
              ).padStart(2, '0')}`;
              const dayBookings = calendarData.bookings.filter(
                (b) => b.eventDate === dateStr
              );

              return (
                <div
                  key={dateStr}
                  className="min-h-[115px] border border-slate-200 rounded-lg p-1.5 flex flex-col gap-1 bg-white"
                >
                  <div className="text-xs font-bold text-slate-700 px-1">{dayNum}</div>
                  {calendarData.halls
                    .filter((h) => h.isActive)
                    .map((hall) =>
                      ['afternoon', 'evening'].map((slot) => {
                        const confirmed = dayBookings.find(
                          (b) =>
                            b.hallId === hall.id &&
                            b.timeSlot === slot &&
                            b.status === BOOKING_STATUS.CONFIRMED
                        );
                        const cancelled = !confirmed
                          ? dayBookings.find(
                              (b) =>
                                b.hallId === hall.id &&
                                b.timeSlot === slot &&
                                b.status === BOOKING_STATUS.CANCELLED
                            )
                          : null;
                        const shortHall = hall.code || `H${hall.id}`;
                        const shortSlot = slot === 'afternoon' ? 'Aft' : 'Eve';

                        if (confirmed) {
                          return (
                            <button
                              key={`${hall.id}-${slot}`}
                              onClick={() => openEditBooking(confirmed)}
                              title={`${hall.name} ${slot}: ${confirmed.customerName} (${confirmed.eventType})`}
                              className="w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium bg-brand-100 text-brand-800 border border-brand-300 truncate hover:bg-brand-200"
                            >
                              {shortHall} {shortSlot}: {confirmed.customerName}
                            </button>
                          );
                        }

                        return (
                          <button
                            key={`${hall.id}-${slot}`}
                            disabled={isRestricted}
                            onClick={() =>
                              openNewBooking({
                                eventDate: dateStr,
                                hallId: hall.id,
                                timeSlot: slot,
                              })
                            }
                            title={
                              cancelled
                                ? `Cancelled (${cancelled.bookingNumber}) — Click to book ${hall.name} ${slot}`
                                : `Available — Click to book ${hall.name} ${slot}`
                            }
                            className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium border truncate ${
                              cancelled
                                ? 'bg-red-50 text-red-700 border-red-200 hover:bg-emerald-50'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {shortHall} {shortSlot}: {cancelled ? 'Cancelled (Free)' : 'Free'}
                          </button>
                        );
                      })
                    )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Booking Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full my-auto overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                {editingBooking
                  ? `Edit / Reschedule Booking (${editingBooking.bookingNumber})`
                  : 'New Hall Booking'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Customer Section */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Customer Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.customerName}
                      onChange={(e) =>
                        setForm({ ...form, customerName: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.customerPhone}
                      onChange={(e) =>
                        setForm({ ...form, customerPhone: e.target.value })
                      }
                      placeholder="0300-1234567"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.customerAddress}
                    onChange={(e) =>
                      setForm({ ...form, customerAddress: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              {/* Event Section */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Event & Hall Schedule
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Event Type *
                    </label>
                    <select
                      value={form.eventType}
                      onChange={(e) => setForm({ ...form, eventType: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      {EVENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Event Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={form.eventDate}
                      onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Hall *
                    </label>
                    <select
                      required
                      value={form.hallId}
                      onChange={(e) =>
                        handleHallOrSlotChange(e.target.value, form.timeSlot)
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      {halls
                        .filter((h) => h.isActive || h.id === Number(form.hallId))
                        .map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name} (Max {h.capacity})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Time Slot *
                    </label>
                    <select
                      value={form.timeSlot}
                      onChange={(e) =>
                        handleHallOrSlotChange(form.hallId, e.target.value)
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      <option value={TIME_SLOTS.AFTERNOON.id}>
                        {TIME_SLOTS.AFTERNOON.label} ({TIME_SLOTS.AFTERNOON.timeRange})
                      </option>
                      <option value={TIME_SLOTS.EVENING.id}>
                        {TIME_SLOTS.EVENING.label} ({TIME_SLOTS.EVENING.timeRange})
                      </option>
                    </select>
                  </div>
                </div>

                {/* Live Availability & Capacity Feedback */}
                <div className="mt-3 flex flex-wrap gap-3 text-xs">
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md ${
                      slotCheck.available
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {slotCheck.available ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {slotCheck.checking ? 'Checking availability...' : slotCheck.msg}
                  </div>
                  {capacityExceeded && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 text-red-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Guest count exceeds hall capacity ({selectedHallObj.capacity})!
                    </div>
                  )}
                </div>

                <div className="mt-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Guest Count * (Max: {selectedHallObj?.capacity || 0})
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.guestCount}
                    onChange={(e) =>
                      setForm({ ...form, guestCount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              {/* Financial Section */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Financial Details ({currency})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Total Amount *
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={form.totalAmount}
                      onChange={(e) =>
                        setForm({ ...form, totalAmount: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {editingBooking ? 'Paid to Date' : 'Advance Payment * (> 0)'}
                    </label>
                    <input
                      type="number"
                      min={editingBooking ? 0 : 1}
                      disabled={Boolean(editingBooking)}
                      required={!editingBooking}
                      value={editingBooking ? editingBooking.paidAmount : form.advancePayment}
                      onChange={(e) =>
                        setForm({ ...form, advancePayment: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Remaining Balance
                    </label>
                    <input
                      type="text"
                      disabled
                      value={formatCurrency(
                        Math.max(
                          0,
                          Number(form.totalAmount) -
                            Number(
                              editingBooking
                                ? editingBooking.paidAmount
                                : form.advancePayment
                            )
                        ),
                        currency
                      )}
                      className="w-full px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg text-sm font-semibold text-slate-800"
                    />
                  </div>
                </div>

                {!editingBooking && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Payment Method
                      </label>
                      <select
                        value={form.paymentMethod}
                        onChange={(e) =>
                          setForm({ ...form, paymentMethod: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Payment Reference (Optional)
                      </label>
                      <input
                        type="text"
                        value={form.paymentReference}
                        onChange={(e) =>
                          setForm({ ...form, paymentReference: e.target.value })
                        }
                        placeholder="Cheque / Transfer ID"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                )}

                <div className="mt-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!slotCheck.available || capacityExceeded}
                  className="px-5 py-2 text-sm font-medium bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-50"
                >
                  {editingBooking ? 'Save Changes' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Booking Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Booking"
        message={`Are you sure you want to cancel booking ${cancelTarget?.bookingNumber} for ${cancelTarget?.customerName}? The hall slot will become available immediately, and all payment records will be preserved.`}
        confirmText="Yes, Cancel Booking"
        onConfirm={handleConfirmCancel}
        onCancel={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Cancellation Reason
          </label>
          <input
            type="text"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. Customer requested cancellation"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
      </ConfirmDialog>

      {/* Printable Receipt Modal */}
      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
