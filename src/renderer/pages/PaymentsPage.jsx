import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Printer, FileText, X } from 'lucide-react';
import {
  paymentRepository,
  bookingRepository,
  receiptRepository,
} from '@database';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHODS, PAYMENT_TYPES, BOOKING_STATUS } from '@shared/constants';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { ReceiptModal } from '../components/ReceiptModal';

export function PaymentsPage() {
  const { settings, addToast, isRestricted } = useApp();
  const currency = settings.currency || 'PKR';

  const [payments, setPayments] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    bookingId: '',
    amount: '',
    method: 'Cash',
    type: PAYMENT_TYPES.PARTIAL,
    reference: '',
    notes: '',
  });

  const [activeReceipt, setActiveReceipt] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pList, bList] = await Promise.all([
        paymentRepository.getAllPayments({ search, method: methodFilter }),
        bookingRepository.getAllBookings(),
      ]);
      setPayments(pList);
      setBookings(bList);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, methodFilter, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const payableBookings = bookings.filter(
    (b) => b.status === BOOKING_STATUS.CONFIRMED && Number(b.remainingBalance) > 0
  );

  const openRecordPayment = () => {
    const first = payableBookings[0];
    setForm({
      bookingId: first ? String(first.id) : '',
      amount: first ? String(first.remainingBalance) : '',
      method: 'Cash',
      type: PAYMENT_TYPES.PARTIAL,
      reference: '',
      notes: '',
    });
    setShowModal(true);
  };

  const selectedBooking = bookings.find((b) => b.id === Number(form.bookingId));

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      const res = await paymentRepository.recordPayment({
        bookingId: Number(form.bookingId),
        amount: Number(form.amount),
        method: form.method,
        type: form.type,
        reference: form.reference,
        notes: form.notes,
      });
      addToast(
        `Payment recorded. Remaining balance: ${formatCurrency(
          res.booking.remainingBalance,
          currency
        )}`,
        'success'
      );
      setShowModal(false);
      setActiveReceipt(res.receipt);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handlePrintPaymentReceipt = async (payment) => {
    const receipt = await receiptRepository.getReceiptByPayment(payment.id);
    if (receipt) {
      setActiveReceipt(receipt);
    } else {
      const stmt = await receiptRepository.generateStatementData(payment.bookingId);
      setActiveReceipt(stmt);
    }
  };

  const handlePrintStatement = async (bookingId) => {
    const stmt = await receiptRepository.generateStatementData(bookingId);
    setActiveReceipt(stmt);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Payment Management</h2>
          <p className="text-sm text-slate-500">
            Track partial payments, remaining balances, and generate printable receipts
          </p>
        </div>
        <button
          disabled={isRestricted || bookings.length === 0}
          onClick={openRecordPayment}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Booking ID, customer, phone, reference..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">All Payment Methods</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading payments...</div>
        ) : payments.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No payment transactions found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Date & Time</th>
                  <th className="text-left px-4 py-3">Booking ID</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-left px-4 py-3">Method & Ref</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-right px-4 py-3">Receipts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDateTime(p.paymentDate)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {p.bookingNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.customerName}</div>
                      <div className="text-xs text-slate-500">{p.customerPhone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded-full capitalize ${
                          p.type === 'refund'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {p.type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div>{p.method}</div>
                      {p.reference && (
                        <div className="text-xs text-slate-500">Ref: {p.reference}</div>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${
                        p.type === 'refund' ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {p.type === 'refund' ? '-' : ''}
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => handlePrintPaymentReceipt(p)}
                          title="Print Payment Receipt"
                          className="p-1.5 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handlePrintStatement(p.bookingId)}
                          title="Print Full Payment Statement"
                          className="p-1.5 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Payment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">Record Payment</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Select Booking *
                </label>
                <select
                  required
                  value={form.bookingId}
                  onChange={(e) => {
                    const b = bookings.find((x) => x.id === Number(e.target.value));
                    setForm({
                      ...form,
                      bookingId: e.target.value,
                      amount: b ? String(b.remainingBalance) : '',
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="">-- Choose Booking --</option>
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingNumber} — {b.customerName} (Bal:{' '}
                      {formatCurrency(b.remainingBalance, currency)}) [{b.status}]
                    </option>
                  ))}
                </select>
              </div>

              {selectedBooking && (
                <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500">Total:</span>
                    <p className="font-semibold text-slate-900">
                      {formatCurrency(selectedBooking.totalAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Paid:</span>
                    <p className="font-semibold text-emerald-700">
                      {formatCurrency(selectedBooking.paidAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Remaining:</span>
                    <p className="font-semibold text-amber-700">
                      {formatCurrency(selectedBooking.remainingBalance, currency)}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Payment Type
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value={PAYMENT_TYPES.PARTIAL}>Partial Payment</option>
                    <option value={PAYMENT_TYPES.FINAL}>Final Settlement</option>
                    <option value={PAYMENT_TYPES.ADJUSTMENT}>Approved Adjustment</option>
                    <option value={PAYMENT_TYPES.REFUND}>Approved Refund</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Amount ({currency}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={form.method}
                    onChange={(e) => setForm({ ...form, method: e.target.value })}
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
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Reference
                  </label>
                  <input
                    type="text"
                    value={form.reference}
                    onChange={(e) => setForm({ ...form, reference: e.target.value })}
                    placeholder="Cheque / Txn ID"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium bg-brand-600 text-white rounded-lg hover:bg-brand-700"
                >
                  Save & Generate Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
