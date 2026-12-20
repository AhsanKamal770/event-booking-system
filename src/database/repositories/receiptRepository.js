import { db, ensureDatabaseSeeded } from '../db';
import { RECEIPT_TYPES } from '@shared/constants';

export const receiptRepository = {
  async getReceiptsByBooking(bookingId) {
    await ensureDatabaseSeeded();
    return db.receipts
      .where('bookingId')
      .equals(Number(bookingId))
      .reverse()
      .sortBy('issuedAt');
  },

  async getReceiptByPayment(paymentId) {
    await ensureDatabaseSeeded();
    return db.receipts.where('paymentId').equals(Number(paymentId)).first();
  },

  async generateStatementData(bookingId) {
    await ensureDatabaseSeeded();
    const booking = await db.bookings.get(Number(bookingId));
    if (!booking) throw new Error('Booking not found.');

    const [customer, hall, payments] = await Promise.all([
      db.customers.get(booking.customerId),
      db.halls.get(booking.hallId),
      db.payments.where('bookingId').equals(booking.id).sortBy('createdAt'),
    ]);

    return {
      receiptNumber: `STMT-${booking.bookingNumber}`,
      type: RECEIPT_TYPES.STATEMENT,
      bookingId: booking.id,
      bookingNumber: booking.bookingNumber,
      bookingStatus: booking.status,
      customerName: customer ? customer.name : 'Unknown',
      customerPhone: customer ? customer.phone : '',
      customerAddress: customer ? customer.address || '' : '',
      hallName: hall ? hall.name : 'Unknown Hall',
      eventType: booking.eventType,
      eventDate: booking.eventDate,
      timeSlot: booking.timeSlot,
      totalAmount: booking.totalAmount,
      advancePayment: booking.advancePayment,
      paidAmount: booking.paidAmount,
      remainingBalance: booking.remainingBalance,
      payments,
      issuedAt: new Date().toISOString(),
    };
  },
};
