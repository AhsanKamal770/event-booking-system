import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Edit2, Trash2, History, X } from 'lucide-react';
import { customerRepository } from '@database';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate, getSlotLabel } from '../utils/formatters';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function CustomersPage() {
  const { settings, addToast, isRestricted } = useApp();
  const currency = settings.currency || 'PKR';

  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', address: '' });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [historyModal, setHistoryModal] = useState({
    open: false,
    customer: null,
    bookings: [],
    payments: [],
  });

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await customerRepository.searchCustomers(search);
      setCustomers(list);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, addToast]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCreate = () => {
    setEditingCustomer(null);
    setForm({ name: '', phone: '', address: '' });
    setShowForm(true);
  };

  const openEdit = (c) => {
    setEditingCustomer(c);
    setForm({ name: c.name, phone: c.phone, address: c.address || '' });
    setShowForm(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingCustomer) {
        await customerRepository.updateCustomer(editingCustomer.id, form);
        addToast('Customer updated successfully.', 'success');
      } else {
        await customerRepository.createCustomer(form);
        addToast('Customer added successfully.', 'success');
      }
      setShowForm(false);
      loadCustomers();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await customerRepository.deleteCustomer(deleteTarget.id);
      addToast('Customer deleted.', 'info');
      setDeleteTarget(null);
      loadCustomers();
    } catch (err) {
      addToast(err.message, 'error');
      setDeleteTarget(null);
    }
  };

  const openHistory = async (customer) => {
    const data = await customerRepository.getCustomerBookingHistory(customer.id);
    setHistoryModal({ open: true, customer, ...data });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Customer Management</h2>
          <p className="text-sm text-slate-500">
            Track customer profiles, booking counts, payments, and outstanding balances
          </p>
        </div>
        <button
          disabled={isRestricted}
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, or address..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading customers...</div>
        ) : customers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No customers found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Phone</th>
                  <th className="text-left px-4 py-3">Address</th>
                  <th className="text-center px-4 py-3">Total Bookings</th>
                  <th className="text-right px-4 py-3">Total Paid</th>
                  <th className="text-right px-4 py-3">Outstanding</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{c.phone}</td>
                    <td className="px-4 py-3 text-slate-600">{c.address || '—'}</td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700">
                        {c.totalBookings}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-medium">
                      {formatCurrency(c.totalPaid, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-700">
                      {formatCurrency(c.outstandingBalance, currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openHistory(c)}
                          title="View Booking History"
                          className="p-1.5 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          disabled={isRestricted}
                          onClick={() => openEdit(c)}
                          title="Edit Customer"
                          className="p-1.5 text-slate-600 hover:text-brand-600 hover:bg-brand-50 disabled:opacity-40 rounded"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          disabled={isRestricted || c.totalBookings > 0}
                          onClick={() => setDeleteTarget(c)}
                          title={
                            c.totalBookings > 0
                              ? 'Cannot delete customer with bookings'
                              : 'Delete Customer'
                          }
                          className="p-1.5 text-slate-600 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Add/Edit Customer Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                {editingCustomer ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  type="text"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Address
                </label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium bg-brand-600 text-white rounded-lg hover:bg-brand-700"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer"
        message={`Delete customer "${deleteTarget?.name}" (${deleteTarget?.phone})? This action cannot be undone.`}
        confirmText="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Customer History Modal */}
      {historyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-3xl w-full max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {historyModal.customer?.name} — Booking History
                </h3>
                <p className="text-xs text-slate-500">
                  Phone: {historyModal.customer?.phone}
                </p>
              </div>
              <button
                onClick={() =>
                  setHistoryModal({ open: false, customer: null, bookings: [], payments: [] })
                }
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              {historyModal.bookings.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  No bookings for this customer.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Booking ID</th>
                      <th className="text-left px-3 py-2">Date & Hall</th>
                      <th className="text-right px-3 py-2">Total</th>
                      <th className="text-right px-3 py-2">Paid</th>
                      <th className="text-right px-3 py-2">Balance</th>
                      <th className="text-left px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyModal.bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono text-xs">{b.bookingNumber}</td>
                        <td className="px-3 py-2">
                          <div>{formatDate(b.eventDate)}</div>
                          <div className="text-xs text-slate-500">
                            {b.hallName} • {getSlotLabel(b.timeSlot)}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatCurrency(b.totalAmount, currency)}
                        </td>
                        <td className="px-3 py-2 text-right text-emerald-700">
                          {formatCurrency(b.paidAmount, currency)}
                        </td>
                        <td className="px-3 py-2 text-right text-amber-700 font-medium">
                          {formatCurrency(b.remainingBalance, currency)}
                        </td>
                        <td className="px-3 py-2 capitalize">{b.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
