import { db, ensureDatabaseSeeded } from '../db';
import { normalizePhone, validateCustomerInput } from '@shared/validators';
import { BOOKING_STATUS } from '@shared/constants';

export const customerRepository = {
  async getAllCustomers() {
    await ensureDatabaseSeeded();
    const [customers, bookings, payments] = await Promise.all([
      db.customers.orderBy('name').toArray(),
      db.bookings.toArray(),
      db.payments.toArray(),
    ]);

    const bookingsByCustomer = new Map();
    for (const b of bookings) {
      if (!bookingsByCustomer.has(b.customerId)) {
        bookingsByCustomer.set(b.customerId, []);
      }
      bookingsByCustomer.get(b.customerId).push(b);
    }

    const paymentsByCustomer = new Map();
    for (const p of payments) {
      const prev = paymentsByCustomer.get(p.customerId) || 0;
      const delta = p.type === 'refund' ? -Number(p.amount) : Number(p.amount);
      paymentsByCustomer.set(p.customerId, prev + delta);
    }

    return customers.map((c) => {
      const custBookings = bookingsByCustomer.get(c.id) || [];
      const activeBookings = custBookings.filter(
        (b) => b.status === BOOKING_STATUS.CONFIRMED
      );
      const outstandingBalance = activeBookings.reduce(
        (sum, b) => sum + Math.max(0, Number(b.remainingBalance || 0)),
        0
      );
      return {
        ...c,
        totalBookings: custBookings.length,
        confirmedBookings: activeBookings.length,
        totalPaid: paymentsByCustomer.get(c.id) || 0,
        outstandingBalance,
      };
    });
  },

  async searchCustomers(query) {
    const all = await this.getAllCustomers();
    const q = (query || '').trim().toLowerCase();
    if (!q) return all;
    const normQ = normalizePhone(q);
    return all.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (normQ && normalizePhone(c.phone).includes(normQ)) ||
        (c.address && c.address.toLowerCase().includes(q))
    );
  },

  async getCustomerById(id) {
    await ensureDatabaseSeeded();
    return db.customers.get(Number(id));
  },

  async getCustomerBookingHistory(customerId) {
    await ensureDatabaseSeeded();
    const cid = Number(customerId);
    const [bookings, halls, payments] = await Promise.all([
      db.bookings.where('customerId').equals(cid).reverse().sortBy('eventDate'),
      db.halls.toArray(),
      db.payments.where('customerId').equals(cid).toArray(),
    ]);
    const hallMap = new Map(halls.map((h) => [h.id, h]));

    return {
      bookings: bookings.map((b) => ({
        ...b,
        hallName: hallMap.get(b.hallId)?.name || 'Unknown Hall',
      })),
      payments,
    };
  },

  async createCustomer(input) {
    await ensureDatabaseSeeded();
    const check = validateCustomerInput(input);
    if (!check.valid) {
      throw new Error(check.errors.join(' '));
    }

    const phone = normalizePhone(input.phone);
    const existing = await db.customers.where('phone').equals(phone).first();
    if (existing) {
      throw new Error(`A customer with phone number "${phone}" already exists (${existing.name}).`);
    }

    const now = new Date().toISOString();
    const id = await db.customers.add({
      name: input.name.trim(),
      phone,
      address: (input.address || '').trim(),
      createdAt: now,
      updatedAt: now,
    });

    return db.customers.get(id);
  },

  async updateCustomer(id, input) {
    await ensureDatabaseSeeded();
    const cid = Number(id);
    const existing = await db.customers.get(cid);
    if (!existing) {
      throw new Error('Customer not found.');
    }

    const check = validateCustomerInput(input);
    if (!check.valid) {
      throw new Error(check.errors.join(' '));
    }

    const newPhone = normalizePhone(input.phone);
    if (newPhone !== existing.phone) {
      const conflict = await db.customers.where('phone').equals(newPhone).first();
      if (conflict && conflict.id !== cid) {
        throw new Error(
          `Phone number "${newPhone}" is already assigned to another customer (${conflict.name}).`
        );
      }
    }

    await db.customers.update(cid, {
      name: input.name.trim(),
      phone: newPhone,
      address: (input.address || '').trim(),
      updatedAt: new Date().toISOString(),
    });

    return db.customers.get(cid);
  },

  async deleteCustomer(id) {
    await ensureDatabaseSeeded();
    const cid = Number(id);
    const existing = await db.customers.get(cid);
    if (!existing) throw new Error('Customer not found.');

    const bookingCount = await db.bookings.where('customerId').equals(cid).count();
    if (bookingCount > 0) {
      throw new Error(
        `Cannot delete "${existing.name}" because they have ${bookingCount} existing booking(s).`
      );
    }

    const paymentCount = await db.payments.where('customerId').equals(cid).count();
    if (paymentCount > 0) {
      throw new Error(
        `Cannot delete "${existing.name}" because they have preserved payment records.`
      );
    }

    await db.customers.delete(cid);
    return true;
  },
};
