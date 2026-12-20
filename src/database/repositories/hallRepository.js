import { db, ensureDatabaseSeeded } from '../db';
import { validateHallInput } from '@shared/validators';
import { BOOKING_STATUS } from '@shared/constants';

export const hallRepository = {
  async getAllHalls() {
    await ensureDatabaseSeeded();
    return db.halls.orderBy('id').toArray();
  },

  async getActiveHalls() {
    await ensureDatabaseSeeded();
    const halls = await db.halls.orderBy('id').toArray();
    return halls.filter((h) => h.isActive);
  },

  async getHallById(id) {
    await ensureDatabaseSeeded();
    return db.halls.get(Number(id));
  },

  async createHall(input) {
    await ensureDatabaseSeeded();
    const check = validateHallInput(input);
    if (!check.valid) {
      throw new Error(check.errors.join(' '));
    }

    const now = new Date().toISOString();
    const count = await db.halls.count();
    const code = (input.code || `HALL-${count + 1}`).trim().toUpperCase();

    const existingCode = await db.halls.where('code').equals(code).first();
    if (existingCode) {
      throw new Error(`Hall code "${code}" already exists.`);
    }

    const id = await db.halls.add({
      name: input.name.trim(),
      code,
      capacity: Number(input.capacity),
      afternoonCharge: Number(input.afternoonCharge),
      eveningCharge: Number(input.eveningCharge),
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      description: (input.description || '').trim(),
      createdAt: now,
      updatedAt: now,
    });

    return db.halls.get(id);
  },

  async updateHall(id, input) {
    await ensureDatabaseSeeded();
    const hallId = Number(id);
    const existing = await db.halls.get(hallId);
    if (!existing) {
      throw new Error('Hall not found.');
    }

    const merged = { ...existing, ...input };
    const check = validateHallInput(merged);
    if (!check.valid) {
      throw new Error(check.errors.join(' '));
    }

    await db.halls.update(hallId, {
      name: merged.name.trim(),
      capacity: Number(merged.capacity),
      afternoonCharge: Number(merged.afternoonCharge),
      eveningCharge: Number(merged.eveningCharge),
      isActive: Boolean(merged.isActive),
      description: (merged.description || '').trim(),
      updatedAt: new Date().toISOString(),
    });

    return db.halls.get(hallId);
  },

  async toggleHallStatus(id, isActive) {
    await ensureDatabaseSeeded();
    const hallId = Number(id);
    const existing = await db.halls.get(hallId);
    if (!existing) throw new Error('Hall not found.');
    await db.halls.update(hallId, {
      isActive: Boolean(isActive),
      updatedAt: new Date().toISOString(),
    });
    return db.halls.get(hallId);
  },

  async getHallBookingHistory(hallId) {
    await ensureDatabaseSeeded();
    const bookings = await db.bookings
      .where('hallId')
      .equals(Number(hallId))
      .reverse()
      .sortBy('eventDate');

    const customers = await db.customers.toArray();
    const customerMap = new Map(customers.map((c) => [c.id, c]));

    return bookings.map((b) => {
      const cust = customerMap.get(b.customerId);
      return {
        ...b,
        customerName: cust ? cust.name : 'Unknown',
        customerPhone: cust ? cust.phone : '',
      };
    });
  },

  async getHallAvailabilityForDate(eventDate) {
    await ensureDatabaseSeeded();
    const halls = await db.halls.orderBy('id').toArray();
    const bookings = await db.bookings
      .where('eventDate')
      .equals(eventDate)
      .filter((b) => b.status === BOOKING_STATUS.CONFIRMED)
      .toArray();

    return halls.map((hall) => {
      const afternoonBooking = bookings.find(
        (b) => b.hallId === hall.id && b.timeSlot === 'afternoon'
      );
      const eveningBooking = bookings.find(
        (b) => b.hallId === hall.id && b.timeSlot === 'evening'
      );
      return {
        hall,
        afternoon: {
          available: hall.isActive && !afternoonBooking,
          booking: afternoonBooking || null,
        },
        evening: {
          available: hall.isActive && !eveningBooking,
          booking: eveningBooking || null,
        },
      };
    });
  },
};
