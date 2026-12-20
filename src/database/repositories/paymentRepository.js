import { db, ensureDatabaseSeeded } from '../db';
import { validatePaymentInput } from '@shared/validators';
import { PAYMENT_TYPES, RECEIPT_TYPES } from '@shared/constants';

function generateReceiptNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  const timePart = Date.now().toString(36).slice(-2).toUpperCase();
  return `RCP-${datePart}-${randPart}${timePart}`;
}

export const paymentRepository = {
  async getAllPayments(filters = {}) {
    await ensureDatabaseSeeded();
    const [payments, bookings, customers, halls] = await Promise.all([
      db.payments.orderBy('createdAt').reverse().toArray(),
      db.bookings.toArray(),
      db.customers.toArray(),
      db.halls.toArray(),
    ]);

    const bookingMap = new Map(bookings.map((b) => [b.id, b]));
    const customerMap = new Map(customers.map((c) => [c.id, c]));
    const hallMap = new Map(halls.map((h) => [h.id, h]));

    let result = payments.map((p) => {
      const booking = bookingMap.get(p.bookingId);
      const customer = customerMap.get(p.customerId);
      const hall = booking ? hallMap.get(booking.hallId) : null;
      return {
        ...p,
        bookingNumber: booking ? booking.bookingNumber : 'N/A',
        bookingStatus: booking ? booking.status : 'unknown',
        eventDate: booking ? booking.eventDate : '',
        timeSlot: booking ? booking.timeSlot : '',
        hallName: hall ? hall.name : 'Unknown Hall',
        customerName: customer ? customer.name : 'Unknown Customer',
        customerPhone: customer ? customer.phone : '',
      };
    });

    if (filters.method && filters.method !== 'all') {
      result = result.filter((p) => p.method === filters.method);
    }
    if (filters.startDate) {
      result = result.filter((p) => p.paymentDate.slice(0, 10) >= filters.startDate);
    }
    if (filters.endDate) {
      result = result.filter((p) => p.paymentDate.slice(0, 10) <= filters.endDate);
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.bookingNumber.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q) ||
          p.customerPhone.toLowerCase().includes(q) ||
          (p.reference && p.reference.toLowerCase().includes(q))
      );
    }

    return result;
  },

  async getPaymentsByBooking(bookingId) {
    await ensureDatabaseSeeded();
    return db.payments
      .where('bookingId')
      .equals(Number(bookingId))
      .sortBy('createdAt');
  },

  async recordPayment(input) {
    await ensureDatabaseSeeded();
    const bookingId = Number(input.bookingId);
    const isRefundOrAdj =
      input.type === PAYMENT_TYPES.REFUND || input.type === PAYMENT_TYPES.ADJUSTMENT;

    return db.transaction(
      'rw',
      db.bookings,
      db.payments,
      db.receipts,
      db.customers,
      db.halls,
      async () => {
        const booking = await db.bookings.get(bookingId);
        if (!booking) {
          throw new Error('Booking not found.');
        }

        const validation = validatePaymentInput(
          input,
          booking.remainingBalance,
          isRefundOrAdj
        );
        if (!validation.valid) {
          throw new Error(validation.errors.join(' '));
        }

        const amount = Number(input.amount);
        const previousPayments = Number(booking.paidAmount || 0);

        let newPaidAmount;
        if (input.type === PAYMENT_TYPES.REFUND) {
          if (amount > previousPayments) {
            throw new Error(
              `Refund amount (${amount}) cannot exceed total paid amount (${previousPayments}).`
            );
          }
          newPaidAmount = previousPayments - amount;
        } else {
          newPaidAmount = previousPayments + amount;
        }

        const newRemaining = Math.max(0, Number(booking.totalAmount) - newPaidAmount);
        const now = new Date().toISOString();
        const paymentDate = input.paymentDate || now;

        const determinedType =
          input.type ||
          (newRemaining === 0 ? PAYMENT_TYPES.FINAL : PAYMENT_TYPES.PARTIAL);

        const paymentId = await db.payments.add({
          bookingId: booking.id,
          customerId: booking.customerId,
          amount,
          method: input.method,
          reference: (input.reference || '').trim(),
          type: determinedType,
          paymentDate,
          notes: (input.notes || '').trim(),
          createdAt: now,
        });

        await db.bookings.update(booking.id, {
          paidAmount: newPaidAmount,
          remainingBalance: newRemaining,
          updatedAt: now,
        });

        const [customer, hall] = await Promise.all([
          db.customers.get(booking.customerId),
          db.halls.get(booking.hallId),
        ]);

        const receiptNumber = generateReceiptNumber();
        const receiptId = await db.receipts.add({
          receiptNumber,
          type: RECEIPT_TYPES.PAYMENT,
          bookingId: booking.id,
          paymentId,
          bookingNumber: booking.bookingNumber,
          customerName: customer ? customer.name : 'Unknown',
          customerPhone: customer ? customer.phone : '',
          customerAddress: customer ? customer.address || '' : '',
          hallName: hall ? hall.name : 'Unknown Hall',
          eventType: booking.eventType,
          eventDate: booking.eventDate,
          timeSlot: booking.timeSlot,
          totalAmount: booking.totalAmount,
          advancePayment: booking.advancePayment,
          previousPayments,
          currentPayment: input.type === PAYMENT_TYPES.REFUND ? -amount : amount,
          remainingBalance: newRemaining,
          paymentMethod: input.method,
          paymentReference: (input.reference || '').trim(),
          issuedAt: now,
        });

        const [payment, updatedBooking, receipt] = await Promise.all([
          db.payments.get(paymentId),
          db.bookings.get(booking.id),
          db.receipts.get(receiptId),
        ]);

        return { payment, booking: updatedBooking, receipt };
      }
    );
  },
};
