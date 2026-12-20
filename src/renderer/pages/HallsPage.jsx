import React, { useEffect, useState, useCallback } from 'react';
import {
  Building2,
  Plus,
  Edit2,
  History,
  CheckCircle2,
  XCircle,
  Calendar,
  X,
} from 'lucide-react';
import { hallRepository } from '@database';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate, getSlotLabel } from '../utils/formatters';

export function HallsPage() {
  const { settings, addToast, isRestricted } = useApp();
  const currency = settings.currency || 'PKR';

  const [halls, setHalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingHall, setEditingHall] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [historyModal, setHistoryModal] = useState({ open: false, hall: null, bookings: [] });
  const [checkDate, setCheckDate] = useState(new Date().toISOString().slice(0, 10));
  const [availability, setAvailability] = useState([]);

  const [form, setForm] = useState({
    name: '',
    code: '',
    capacity: 150,
    afternoonCharge: 50000,
    eveningCharge: 65000,
    description: '',
    isActive: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hList, avail] = await Promise.all([
        hallRepository.getAllHalls(),
        hallRepository.getHallAvailabilityForDate(checkDate),
      ]);
      setHalls(hList);
      setAvailability(avail);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [checkDate, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingHall(null);
    setForm({
      name: '',
      code: `HALL-${halls.length + 1}`,
      capacity: 200,
      afternoonCharge: 60000,
      eveningCharge: 80000,
      description: '',
      isActive: true,
    });
    setShowForm(true);
  };

  const openEdit = (hall) => {
    setEditingHall(hall);
    setForm({
      name: hall.name,
      code: hall.code,
      capacity: hall.capacity,
      afternoonCharge: hall.afternoonCharge,
      eveningCharge: hall.eveningCharge,
      description: hall.description || '',
      isActive: hall.isActive,
    });
    setShowForm(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingHall) {
        await hallRepository.updateHall(editingHall.id, form);
        addToast('Hall updated successfully.', 'success');
      } else {
        await hallRepository.createHall(form);
        addToast('New hall created successfully.', 'success');
      }
      setShowForm(false);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleToggle = async (hall) => {
    try {
      await hallRepository.toggleHallStatus(hall.id, !hall.isActive);
      addToast(
        `${hall.name} ${!hall.isActive ? 'enabled' : 'disabled'}.`,
        'info'
      );
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const openHistory = async (hall) => {
    const bookings = await hallRepository.getHallBookingHistory(hall.id);
    setHistoryModal({ open: true, hall, bookings });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Hall Management</h2>
          <p className="text-sm text-slate-500">
            Configure hall capacities, independent slot charges, and availability
          </p>
        </div>
        <button
          disabled={isRestricted}
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Hall
        </button>
      </div>

      {/* Halls Cards */}
      {loading ? (
        <div className="text-sm text-slate-500">Loading halls...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {halls.map((hall) => (
            <div
              key={hall.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-brand-50 text-brand-600">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{hall.name}</h3>
                      <p className="text-xs text-slate-500">
                        Code: {hall.code} • Capacity: <strong>{hall.capacity} persons</strong>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                      hall.isActive
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {hall.isActive ? 'Active' : 'Disabled'}
                  </span>
                </div>

                {hall.description && (
                  <p className="text-sm text-slate-600 mt-3">{hall.description}</p>
                )}

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <p className="text-xs text-slate-500">Afternoon (12 PM – 4 PM)</p>
                    <p className="text-base font-bold text-slate-900 mt-0.5">
                      {formatCurrency(hall.afternoonCharge, currency)}
                    </p>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <p className="text-xs text-slate-500">Evening (6 PM – 10 PM)</p>
                    <p className="text-base font-bold text-slate-900 mt-0.5">
                      {formatCurrency(hall.eveningCharge, currency)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-slate-100">
                <button
                  onClick={() => openHistory(hall)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <History className="w-3.5 h-3.5" />
                  History
                </button>
                <button
                  disabled={isRestricted}
                  onClick={() => handleToggle(hall)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg"
                >
                  {hall.isActive ? 'Disable' : 'Enable'}
                </button>
                <button
                  disabled={isRestricted}
                  onClick={() => openEdit(hall)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50 rounded-lg"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Date Availability Checker */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-brand-600" />
            <h3 className="text-base font-semibold text-slate-900">
              Hall Availability Checker
            </h3>
          </div>
          <input
            type="date"
            value={checkDate}
            onChange={(e) => setCheckDate(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Hall</th>
                <th className="text-left px-4 py-2.5">Afternoon (12:00 PM – 4:00 PM)</th>
                <th className="text-left px-4 py-2.5">Evening (6:00 PM – 10:00 PM)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {availability.map((row) => (
                <tr key={row.hall.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {row.hall.name} ({row.hall.capacity} guests)
                  </td>
                  <td className="px-4 py-3">
                    {!row.hall.isActive ? (
                      <span className="text-slate-400">Disabled</span>
                    ) : row.afternoon.available ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-4 h-4" /> Available
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                        <XCircle className="w-4 h-4" /> Booked (
                        {row.afternoon.booking?.bookingNumber})
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {!row.hall.isActive ? (
                      <span className="text-slate-400">Disabled</span>
                    ) : row.evening.available ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-4 h-4" /> Available
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                        <XCircle className="w-4 h-4" /> Booked (
                        {row.evening.booking?.bookingNumber})
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Hall Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                {editingHall ? 'Edit Hall' : 'Add New Hall'}
              </h3>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Hall Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Capacity (Persons)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Code</label>
                  <input
                    type="text"
                    disabled={Boolean(editingHall)}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Afternoon Charge ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.afternoonCharge}
                    onChange={(e) => setForm({ ...form, afternoonCharge: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Evening Charge ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.eveningCharge}
                    onChange={(e) => setForm({ ...form, eveningCharge: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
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
                  Save Hall
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hall Booking History Modal */}
      {historyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-3xl w-full max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                Booking History — {historyModal.hall?.name}
              </h3>
              <button
                onClick={() => setHistoryModal({ open: false, hall: null, bookings: [] })}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              {historyModal.bookings.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  No bookings recorded for this hall yet.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Booking ID</th>
                      <th className="text-left px-3 py-2">Date & Slot</th>
                      <th className="text-left px-3 py-2">Customer</th>
                      <th className="text-left px-3 py-2">Event</th>
                      <th className="text-left px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyModal.bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2.5 font-mono text-xs">{b.bookingNumber}</td>
                        <td className="px-3 py-2.5">
                          <div>{formatDate(b.eventDate)}</div>
                          <div className="text-xs text-slate-500">{getSlotLabel(b.timeSlot)}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div>{b.customerName}</div>
                          <div className="text-xs text-slate-500">{b.customerPhone}</div>
                        </td>
                        <td className="px-3 py-2.5">{b.eventType}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 text-xs font-semibold rounded-full capitalize ${
                              b.status === 'confirmed'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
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
