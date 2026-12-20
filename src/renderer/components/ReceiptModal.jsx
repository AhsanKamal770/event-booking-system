import React from 'react';
import { Printer, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getSlotLabel,
} from '../utils/formatters';
import { RECEIPT_TYPES } from '@shared/constants';

export function ReceiptModal({ receipt, onClose }) {
  const { settings } = useApp();
  if (!receipt) return null;

  const currency = settings.currency || 'PKR';
  const isStatement = receipt.type === RECEIPT_TYPES.STATEMENT;
  const isConfirmation = receipt.type === RECEIPT_TYPES.BOOKING_CONFIRMATION;

  const title = isStatement
    ? 'COMPLETE PAYMENT STATEMENT'
    : isConfirmation
    ? 'BOOKING CONFIRMATION RECEIPT'
    : 'PAYMENT RECEIPT';

  const handlePrint = async () => {
    if (window.electronAPI?.app?.print) {
      await window.electronAPI.app.print();
    } else {
      window.print();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="print-container bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden my-auto">
        {/* Modal Action Bar (hidden on print) */}
        <div className="no-print flex items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium bg-brand-600 text-white rounded-lg hover:bg-brand-700"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="p-8 text-slate-900 space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {settings.businessName}
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                {settings.businessAddress}
              </p>
              <p className="text-sm text-slate-600">
                Tel: {settings.contactNumber}
              </p>
            </div>
            <div className="text-right">
              <span className="inline-block px-3 py-1 text-xs font-bold uppercase tracking-wider bg-slate-900 text-white rounded">
                {title}
              </span>
              <p className="text-xs text-slate-600 mt-2">
                <span className="font-semibold">Receipt #:</span>{' '}
                {receipt.receiptNumber}
              </p>
              <p className="text-xs text-slate-600">
                <span className="font-semibold">Receipt Date:</span>{' '}
                {formatDateTime(receipt.issuedAt)}
              </p>
              <p className="text-xs text-slate-600">
                <span className="font-semibold">Booking ID:</span>{' '}
                {receipt.bookingNumber}
              </p>
            </div>
          </div>

          {/* Customer & Event Info */}
          <div className="grid grid-cols-2 gap-6 text-sm">
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Customer Details
              </h4>
              <p className="font-semibold text-slate-900">{receipt.customerName}</p>
              <p className="text-slate-700 mt-0.5">Phone: {receipt.customerPhone}</p>
              {receipt.customerAddress && (
                <p className="text-slate-600 mt-0.5">
                  Address: {receipt.customerAddress}
                </p>
              )}
            </div>

            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Event Details
              </h4>
              <p className="font-semibold text-slate-900">{receipt.hallName}</p>
              <p className="text-slate-700 mt-0.5">
                Event: {receipt.eventType}
              </p>
              <p className="text-slate-700 mt-0.5">
                Date: {formatDate(receipt.eventDate)}
              </p>
              <p className="text-slate-700 mt-0.5">
                Slot: {getSlotLabel(receipt.timeSlot)}
              </p>
            </div>
          </div>

          {/* Financial Summary */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Description</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="px-4 py-2.5">Total Booking Amount</td>
                  <td className="px-4 py-2.5 text-right font-medium">
                    {formatCurrency(receipt.totalAmount, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5">Initial Advance Payment</td>
                  <td className="px-4 py-2.5 text-right">
                    {formatCurrency(receipt.advancePayment, currency)}
                  </td>
                </tr>
                {!isStatement && (
                  <>
                    <tr>
                      <td className="px-4 py-2.5">Previous Payments</td>
                      <td className="px-4 py-2.5 text-right">
                        {formatCurrency(receipt.previousPayments, currency)}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50/60 font-semibold">
                      <td className="px-4 py-2.5">
                        Current Payment ({receipt.paymentMethod || 'Cash'})
                        {receipt.paymentReference
                          ? ` — Ref: ${receipt.paymentReference}`
                          : ''}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-700">
                        {formatCurrency(receipt.currentPayment, currency)}
                      </td>
                    </tr>
                  </>
                )}
                {isStatement && (
                  <tr>
                    <td className="px-4 py-2.5 font-semibold">
                      Total Paid to Date
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                      {formatCurrency(receipt.paidAmount, currency)}
                    </td>
                  </tr>
                )}
                <tr className="bg-slate-50 font-bold text-base">
                  <td className="px-4 py-3">Remaining Balance</td>
                  <td className="px-4 py-3 text-right text-slate-900">
                    {formatCurrency(receipt.remainingBalance, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Payment History Table for Full Statement */}
          {isStatement && Array.isArray(receipt.payments) && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Transaction History
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="text-left px-3 py-2">Date</th>
                      <th className="text-left px-3 py-2">Type</th>
                      <th className="text-left px-3 py-2">Method</th>
                      <th className="text-left px-3 py-2">Reference</th>
                      <th className="text-right px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {receipt.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2">{formatDateTime(p.paymentDate)}</td>
                        <td className="px-3 py-2 capitalize">{p.type}</td>
                        <td className="px-3 py-2">{p.method}</td>
                        <td className="px-3 py-2">{p.reference || '—'}</td>
                        <td className="px-3 py-2 text-right font-medium">
                          {p.type === 'refund' ? '-' : ''}
                          {formatCurrency(p.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-end justify-between text-xs text-slate-500">
            <p className="max-w-md">{settings.receiptFooter}</p>
            <div className="text-right">
              <div className="w-36 border-t border-slate-400 pt-1 text-slate-700 font-medium">
                Authorized Signature
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
