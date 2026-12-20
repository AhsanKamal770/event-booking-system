import { db, ensureDatabaseSeeded } from '../db';
import {
  normalizePhone,
  validateBookingInput,
} from '@shared/validators';
import {
  BOOKING_STATUS,
  PAYMENT_TYPES,
  RECEIPT_TYPES,
} from '@shared/constants';

function generateUniqueCode(prefix) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  const timePart = Date.now().toString(36).slice(-2).toUpperCase();
  return `${prefix}-${datePart}-${randPart}${timePart}`;
}

export const bookingRepository = {
  async checkSlotAvailability({ hallId, eventDate, timeSlot, excludeBookingId = null }) {
    await ensureDatabaseSeeded();
    const conflict = await db.bookings
      .where('[hallId+eventDate+timeSlot]')
      .equals([Number(hallId), eventDate, timeSlot])
      .filter(
        (b) =>
          b.status === BOOKING_STATUS.CONFIRMED &&
          (excludeBookingId == null || b.id !== Number(excludeBookingId))
      )
      .first();

    return {
      available: !conflict,
      conflictingBooking: conflict || null,
    };
  },

  async getAllBookings(filters = {}) {
    await ensureDatabaseSeeded();
    const [bookings, halls, customers] = await Promise.all([
      db.bookings.orderBy('eventDate').reverse().toArray(),
      db.halls.toArray(),
      db.customers.toArray(),
    ]);

    const hallMap = new Map(halls.map((h) => [h.id, h]));
    const customerMap = new Map(customers.map((c) => [c.id, c]));

    let result = bookings.map((b) => {
      const hall = hallMap.get(b.hallId);
      const customer = customerMap.get(b.customerId);
      return {
        ...b,
        hallName: hall ? hall.name : 'Unknown Hall',
        hallCapacity: hall ? hall.capacity : 0,
        customerName: customer ? customer.name : 'Unknown Customer',
        customerPhone: customer ? customer.phone : '',
        customerAddress: customer ? customer.address : '',
      };
    });

    if (filters.status && filters.status !== 'all') {
      result = result.filter((b) => b.status === filters.status);
    }
    if (filters.hallId && filters.hallId !== 'all') {
      result = result.filter((b) => b.hallId === Number(filters.hallId));
    }
    if (filters.timeSlot && filters.timeSlot !== 'all') {
      result = result.filter((b) => b.timeSlot === filters.timeSlot);
    }
    if (filters.startDate) {
      result = result.filter((b) => b.eventDate >= filters.startDate);
    }
    if (filters.endDate) {
      result = result.filter((b) => b.eventDate <= filters.endDate);
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (b) =>
          b.bookingNumber.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.customerPhone.toLowerCase().includes(q) ||
          b.eventType.toLowerCase().includes(q) ||
          b.hallName.toLowerCase().includes(q)
      );
    }

    return result;
  },

  async getBookingById(id) {
    await ensureDatabaseSeeded();
    const booking = await db.bookings.get(Number(id));
    if (!booking) return null;

    const [hall, customer, payments, receipts] = await Promise.all([
      db.halls.get(booking.hallId),
      db.customers.get(booking.customerId),
      db.payments.where('bookingId').equals(booking.id).sortBy('createdAt'),
      db.receipts.where('bookingId').equals(booking.id).sortBy('issuedAt'),
    ]);

    return {
      ...booking,
      hallName: hall ? hall.name : 'Unknown Hall',
      hallCapacity: hall ? hall.capacity : 0,
      customerName: customer ? customer.name : 'Unknown Customer',
      customerPhone: customer ? customer.phone : '',
      customerAddress: customer ? customer.address : '',
      payments,
      receipts,
    };
  },

  async createBooking(input) {
    await ensureDatabaseSeeded();
    const hall = await db.halls.get(Number(input.hallId));
    if (!hall) {
      throw new Error('Selected hall does not exist.');
    }

    const validation = validateBookingInput(input, hall, false);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    const normalizedPhone = normalizePhone(input.customerPhone);
    const totalAmount = Number(input.totalAmount);
    const advancePayment = Number(input.advancePayment);
    const remainingBalance = Math.max(0, totalAmount - advancePayment);
    const now = new Date().toISOString();

    return db.transaction(
      'rw',
      db.customers,
      db.bookings,
      db.payments,
      db.receipts,
      db.halls,
      async () => {
        // Re-check slot conflict atomically inside transaction
        const conflict = await db.bookings
          .where('[hallId+eventDate+timeSlot]')
          .equals([hall.id, input.eventDate, input.timeSlot])
          .filter((b) => b.status === BOOKING_STATUS.CONFIRMED)
          .first();

        if (conflict) {
          throw new Error(
            `${hall.name} is already booked on ${input.eventDate} for the ${input.timeSlot} slot (Booking ${conflict.bookingNumber}).`
          );
        }

        // Upsert customer by normalized phone
        let customer = await db.customers.where('phone').equals(normalizedPhone).first();
        if (!customer) {
          const customerId = await db.customers.add({
            name: input.customerName.trim(),
            phone: normalizedPhone,
            address: (input.customerAddress || '').trim(),
            createdAt: now,
            updatedAt: now,
          });
          customer = await db.customers.get(customerId);
        } else {
          // Update name/address if provided
          const updates = { updatedAt: now };
          if (input.customerName && input.customerName.trim()) {
            updates.name = input.customerName.trim();
          }
          if (input.customerAddress !== undefined && input.customerAddress.trim()) {
            updates.address = input.customerAddress.trim();
          }
          await db.customers.update(customer.id, updates);
          customer = await db.customers.get(customer.id);
        }

        const bookingNumber = generateUniqueCode('BK');
        const bookingId = await db.bookings.add({
          bookingNumber,
          customerId: customer.id,
          hallId: hall.id,
          eventType: input.eventType.trim(),
          eventDate: input.eventDate,
          timeSlot: input.timeSlot,
          guestCount: Number(input.guestCount),
          totalAmount,
          advancePayment,
          paidAmount: advancePayment,
          remainingBalance,
          status: BOOKING_STATUS.CONFIRMED,
          notes: (input.notes || '').trim(),
          createdAt: now,
          updatedAt: now,
        });

        const paymentId = await db.payments.add({
          bookingId,
          customerId: customer.id,
          amount: advancePayment,
          method: input.paymentMethod || 'Cash',
          reference: (input.paymentReference || '').trim(),
          type: PAYMENT_TYPES.ADVANCE,
          paymentDate: now,
          notes: 'Initial advance payment upon booking confirmation',
          createdAt: now,
        });

        const receiptNumber = generateUniqueCode('RCP');
        const receiptId = await db.receipts.add({
          receiptNumber,
          type: RECEIPT_TYPES.BOOKING_CONFIRMATION,
          bookingId,
          paymentId,
          bookingNumber,
          customerName: customer.name,
          customerPhone: customer.phone,
          customerAddress: customer.address || '',
          hallName: hall.name,
          eventType: input.eventType.trim(),
          eventDate: input.eventDate,
          timeSlot: input.timeSlot,
          totalAmount,
          advancePayment,
          previousPayments: 0,
          currentPayment: advancePayment,
          remainingBalance,
          paymentMethod: input.paymentMethod || 'Cash',
          issuedAt: now,
        });

        const [booking, payment, receipt] = await Promise.all([
          db.bookings.get(bookingId),
          db.payments.get(paymentId),
          db.receipts.get(receiptId),
        ]);

        return { booking, payment, receipt, customer };
      }
    );
  },

  async updateBooking(id, input) {
    await ensureDatabaseSeeded();
    const bookingId = Number(id);
    const existing = await db.bookings.get(bookingId);
    if (!existing) {
      throw new Error('Booking not found.');
    }
    if (existing.status === BOOKING_STATUS.CANCELLED) {
      throw new Error('Cancelled bookings cannot be edited.');
    }

    const hall = await db.halls.get(Number(input.hallId));
    if (!hall) {
      throw new Error('Selected hall does not exist.');
    }

    const validation = validateBookingInput(input, hall, true);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    const newTotal = Number(input.totalAmount);
    if (newTotal < existing.paidAmount) {
      throw new Error(
        `Total amount (${newTotal}) cannot be less than already paid amount (${existing.paidAmount}).`
      );
    }

    const now = new Date().toISOString();
    const normalizedPhone = normalizePhone(input.customerPhone);

    return db.transaction(
      'rw',
      db.customers,
      db.bookings,
      db.halls,
      async () => {
        const conflict = await db.bookings
          .where('[hallId+eventDate+timeSlot]')
          .equals([hall.id, input.eventDate, input.timeSlot])
          .filter(
            (b) => b.status === BOOKING_STATUS.CONFIRMED && b.id !== bookingId
          )
          .first();

        if (conflict) {
          throw new Error(
            `${hall.name} is already booked on ${input.eventDate} for the ${input.timeSlot} slot (Booking ${conflict.bookingNumber}).`
          );
        }

        // Update customer record if phone matches or if updating details
        const currentCustomer = await db.customers.get(existing.customerId);
        let targetCustomerId = existing.customerId;

        if (currentCustomer && currentCustomer.phone !== normalizedPhone) {
          const otherCustomer = await db.customers
            .where('phone')
            .equals(normalizedPhone)
            .first();
          if (otherCustomer) {
            targetCustomerId = otherCustomer.id;
          } else {
            await db.customers.update(currentCustomer.id, {
              name: input.customerName.trim(),
              phone: normalizedPhone,
              address: (input.customerAddress || '').trim(),
              updatedAt: now,
            });
          }
        } else if (currentCustomer) {
          await db.customers.update(currentCustomer.id, {
            name: input.customerName.trim(),
            address: (input.customerAddress || '').trim(),
            updatedAt: now,
          });
        }

        const remainingBalance = Math.max(0, newTotal - existing.paidAmount);

        await db.bookings.update(bookingId, {
          customerId: targetCustomerId,
          hallId: hall.id,
          eventType: input.eventType.trim(),
          eventDate: input.eventDate,
          timeSlot: input.timeSlot,
          guestCount: Number(input.guestCount),
          totalAmount: newTotal,
          remainingBalance,
          notes: (input.notes || '').trim(),
          updatedAt: now,
        });

        return this.getBookingById(bookingId);
      }
    );
  },

  async cancelBooking(id, reason = '') {
    await ensureDatabaseSeeded();
    const bookingId = Number(id);
    const existing = await db.bookings.get(bookingId);
    if (!existing) {
      throw new Error('Booking not found.');
    }
    if (existing.status === BOOKING_STATUS.CANCELLED) {
      throw new Error('Booking is already cancelled.');
    }

    const now = new Date().toISOString();
    // Note: Payments and receipts are strictly preserved!
    await db.bookings.update(bookingId, {
      status: BOOKING_STATUS.CANCELLED,
      cancellationReason: (reason || '').trim() || 'Cancelled by owner',
      cancelledAt: now,
      updatedAt: now,
    });

    return this.getBookingById(bookingId);
  },

  async getCalendarMonth(year, month) {
    await ensureDatabaseSeeded();
    const monthStr = String(month).padStart(2, '0');
    const prefix = `${year}-${monthStr}-`;
    const [halls, bookings, customers] = await Promise.all([
      db.halls.orderBy('id').toArray(),
      db.bookings.where('eventDate').startsWith(prefix).toArray(),
      db.customers.toArray(),
    ]);
    const customerMap = new Map(customers.map((c) => [c.id, c]));

    const enrichedBookings = bookings.map((b) => ({
      ...b,
      customerName: customerMap.get(b.customerId)?.name || 'Unknown',
      customerPhone: customerMap.get(b.customerId)?.phone || '',
    }));

    return { halls, bookings: enrichedBookings };
  },
};
