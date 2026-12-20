import { db, ensureDatabaseSeeded } from '../db';
import { BOOKING_STATUS } from '@shared/constants';

export const dashboardRepository = {
  async getDashboardData() {
    await ensureDatabaseSeeded();
    const [halls, bookings, payments, customers] = await Promise.all([
      db.halls.orderBy('id').toArray(),
      db.bookings.toArray(),
      db.payments.toArray(),
      db.customers.toArray(),
    ]);

    const today = new Date().toISOString().slice(0, 10);
    const activeHalls = halls.filter((h) => h.isActive);
    const confirmedBookings = bookings.filter(
      (b) => b.status === BOOKING_STATUS.CONFIRMED
    );
    const cancelledBookings = bookings.filter(
      (b) => b.status === BOOKING_STATUS.CANCELLED
    );

    const todaysEvents = confirmedBookings.filter((b) => b.eventDate === today);
    const upcomingEvents = confirmedBookings
      .filter((b) => b.eventDate > today)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

    const totalSlotsToday = activeHalls.length * 2;
    const bookedSlotsToday = todaysEvents.filter((b) =>
      activeHalls.some((h) => h.id === b.hallId)
    ).length;
    const availableSlotsToday = Math.max(0, totalSlotsToday - bookedSlotsToday);

    const totalReceivedRevenue = payments.reduce((sum, p) => {
      return sum + (p.type === 'refund' ? -Number(p.amount) : Number(p.amount));
    }, 0);

    const outstandingBalances = confirmedBookings.reduce(
      (sum, b) => sum + Math.max(0, Number(b.remainingBalance || 0)),
      0
    );

    // Monthly Revenue & Booking Trends (last 6 months)
    const monthlyMap = new Map();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      monthlyMap.set(key, {
        month: label,
        key,
        revenue: 0,
        bookings: 0,
        cancelled: 0,
      });
    }

    for (const p of payments) {
      const key = (p.paymentDate || p.createdAt || '').slice(0, 7);
      if (monthlyMap.has(key)) {
        const entry = monthlyMap.get(key);
        entry.revenue += p.type === 'refund' ? -Number(p.amount) : Number(p.amount);
      }
    }

    for (const b of bookings) {
      const key = (b.eventDate || '').slice(0, 7);
      if (monthlyMap.has(key)) {
        const entry = monthlyMap.get(key);
        if (b.status === BOOKING_STATUS.CONFIRMED) {
          entry.bookings += 1;
        } else {
          entry.cancelled += 1;
        }
      }
    }

    // Hall-wise booking statistics
    const hallStats = halls.map((h) => {
      const hallBookings = confirmedBookings.filter((b) => b.hallId === h.id);
      const bookedRevenue = hallBookings.reduce(
        (sum, b) => sum + Number(b.totalAmount || 0),
        0
      );
      const collected = hallBookings.reduce(
        (sum, b) => sum + Number(b.paidAmount || 0),
        0
      );
      return {
        name: h.name,
        bookings: hallBookings.length,
        bookedRevenue,
        collected,
        outstanding: Math.max(0, bookedRevenue - collected),
      };
    });

    // Payment method breakdown
    const methodMap = new Map();
    for (const p of payments) {
      if (p.type === 'refund') continue;
      methodMap.set(p.method, (methodMap.get(p.method) || 0) + Number(p.amount));
    }
    const paymentStats = Array.from(methodMap.entries()).map(([name, value]) => ({
      name,
      value,
    }));

    const hallMap = new Map(halls.map((h) => [h.id, h]));
    const customerMap = new Map(customers.map((c) => [c.id, c]));
    const enrich = (b) => ({
      ...b,
      hallName: hallMap.get(b.hallId)?.name || 'Unknown Hall',
      customerName: customerMap.get(b.customerId)?.name || 'Unknown',
      customerPhone: customerMap.get(b.customerId)?.phone || '',
    });

    return {
      stats: {
        totalBookings: confirmedBookings.length,
        cancelledCount: cancelledBookings.length,
        todaysEventsCount: todaysEvents.length,
        upcomingEventsCount: upcomingEvents.length,
        availableSlotsToday,
        totalSlotsToday,
        totalReceivedRevenue,
        outstandingBalances,
        totalCustomers: customers.length,
      },
      monthlyTrends: Array.from(monthlyMap.values()),
      hallStats,
      paymentStats,
      todaysEventsList: todaysEvents.map(enrich),
      upcomingEventsList: upcomingEvents.slice(0, 6).map(enrich),
    };
  },
};
