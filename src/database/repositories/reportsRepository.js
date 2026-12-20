import { db, ensureDatabaseSeeded } from '../db';
import { BOOKING_STATUS } from '@shared/constants';

export const reportsRepository = {
  async getBookingReportData(filters = {}) {
    await ensureDatabaseSeeded();
    const [bookings, halls, customers, payments] = await Promise.all([
      db.bookings.orderBy('eventDate').reverse().toArray(),
      db.halls.toArray(),
      db.customers.toArray(),
      db.payments.toArray(),
    ]);

    const hallMap = new Map(halls.map((h) => [h.id, h]));
    const customerMap = new Map(customers.map((c) => [c.id, c]));

    const enrichedBookings = bookings.map((b) => ({
      ...b,
      hallName: hallMap.get(b.hallId)?.name || 'Unknown Hall',
      customerName: customerMap.get(b.customerId)?.name || 'Unknown Customer',
      customerPhone: customerMap.get(b.customerId)?.phone || '',
    }));

    const bookingMap = new Map(enrichedBookings.map((b) => [b.id, b]));
    const enrichedPayments = payments.map((p) => {
      const b = bookingMap.get(p.bookingId);
      return {
        ...p,
        bookingNumber: b ? b.bookingNumber : 'N/A',
        hallId: b ? b.hallId : null,
        hallName: b ? b.hallName : 'Unknown Hall',
        customerName: b ? b.customerName : 'Unknown Customer',
        customerPhone: b ? b.customerPhone : '',
        eventDate: b ? b.eventDate : '',
      };
    });

    const applyBookingFilters = (list) => {
      let res = list;
      if (filters.hallId && filters.hallId !== 'all') {
        res = res.filter((b) => b.hallId === Number(filters.hallId));
      }
      if (filters.startDate) {
        res = res.filter((b) => b.eventDate >= filters.startDate);
      }
      if (filters.endDate) {
        res = res.filter((b) => b.eventDate <= filters.endDate);
      }
      if (filters.search) {
        const q = filters.search.trim().toLowerCase();
        res = res.filter(
          (b) =>
            b.bookingNumber.toLowerCase().includes(q) ||
            b.customerName.toLowerCase().includes(q) ||
            b.customerPhone.toLowerCase().includes(q) ||
            b.eventType.toLowerCase().includes(q)
        );
      }
      return res;
    };

    const filteredBookings = applyBookingFilters(enrichedBookings);
    const confirmedBookings = filteredBookings.filter(
      (b) => b.status === BOOKING_STATUS.CONFIRMED
    );
    const cancelledBookings = filteredBookings.filter(
      (b) => b.status === BOOKING_STATUS.CANCELLED
    );
    const outstandingBookings = confirmedBookings.filter(
      (b) => Number(b.remainingBalance || 0) > 0
    );

    let filteredPayments = enrichedPayments;
    if (filters.hallId && filters.hallId !== 'all') {
      filteredPayments = filteredPayments.filter(
        (p) => p.hallId === Number(filters.hallId)
      );
    }
    if (filters.startDate) {
      filteredPayments = filteredPayments.filter(
        (p) => p.paymentDate.slice(0, 10) >= filters.startDate
      );
    }
    if (filters.endDate) {
      filteredPayments = filteredPayments.filter(
        (p) => p.paymentDate.slice(0, 10) <= filters.endDate
      );
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      filteredPayments = filteredPayments.filter(
        (p) =>
          p.bookingNumber.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q) ||
          p.customerPhone.toLowerCase().includes(q) ||
          (p.reference && p.reference.toLowerCase().includes(q))
      );
    }

    const totalBookedValue = confirmedBookings.reduce(
      (sum, b) => sum + Number(b.totalAmount || 0),
      0
    );
    const totalCollected = filteredPayments.reduce(
      (sum, p) => sum + (p.type === 'refund' ? -Number(p.amount) : Number(p.amount)),
      0
    );
    const totalOutstanding = outstandingBookings.reduce(
      (sum, b) => sum + Number(b.remainingBalance || 0),
      0
    );

    return {
      halls,
      allBookings: filteredBookings,
      confirmedBookings,
      cancelledBookings,
      outstandingBookings,
      payments: filteredPayments,
      summary: {
        totalBookingsCount: filteredBookings.length,
        confirmedCount: confirmedBookings.length,
        cancelledCount: cancelledBookings.length,
        totalBookedValue,
        totalCollected,
        totalOutstanding,
        paymentsCount: filteredPayments.length,
      },
    };
  },
};
