import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  db,
  ensureDatabaseSeeded,
  resetSeedCache,
  authRepository,
  hallRepository,
  customerRepository,
  bookingRepository,
  paymentRepository,
  receiptRepository,
  backupRepository,
  licenseRepository,
  dashboardRepository,
} from '../src/database';
import { BOOKING_STATUS, LICENSE_STATUS } from '../src/shared/constants';
import { verifySignedLicense } from '../src/main/license/licenseService';
import {
  buildBackupEnvelope,
  validateBackupEnvelope,
} from '../src/main/backup/backupService';

// Pure Node crypto bridge mimicking Electron Main Process IPC for auth tests
function createTestAuthBridge() {
  let activeSession = null;
  return {
    async hashPassword(password) {
      const salt = crypto.randomBytes(16).toString('hex');
      const derived = crypto.scryptSync(password, salt, 64).toString('hex');
      return `scrypt$${salt}$${derived}`;
    },
    async verifyPassword(password, storedHash) {
      const [, salt, originalHex] = storedHash.split('$');
      const derived = crypto.scryptSync(password, salt, 64);
      const original = Buffer.from(originalHex, 'hex');
      return crypto.timingSafeEqual(derived, original);
    },
    async createSession(user) {
      activeSession = {
        token: 'test-token',
        user: {
          userId: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
        },
      };
      return activeSession;
    },
    async getSession() {
      return activeSession;
    },
    async clearSession() {
      activeSession = null;
      return true;
    },
  };
}

const testLicenseBridge = {
  async verify(key) {
    return verifySignedLicense(key);
  },
};

describe('Event Hall Booking Management System - Full Integration Suite', () => {
  beforeEach(async () => {
    await db.delete();
    resetSeedCache();
    await ensureDatabaseSeeded();
  });

  it('seeds Hall 1 (300 capacity), Hall 2 (150 capacity), settings, and trial license', async () => {
    const halls = await hallRepository.getAllHalls();
    expect(halls).toHaveLength(2);
    expect(halls[0].capacity).toBe(300);
    expect(halls[1].capacity).toBe(150);
    expect(db.verno).toBe(2);
  });

  it('handles owner registration, scrypt login, wrong password rejection, and password change', async () => {
    const bridge = createTestAuthBridge();
    expect(await authRepository.hasOwnerAccount()).toBe(false);

    const session = await authRepository.registerOwner(
      { username: 'owner', fullName: 'Hall Owner', password: 'StrongPassword123' },
      bridge
    );
    expect(session.user.username).toBe('owner');
    expect(await authRepository.hasOwnerAccount()).toBe(true);

    await expect(
      authRepository.login({ username: 'owner', password: 'WrongPassword' }, bridge)
    ).rejects.toThrow();

    const loggedIn = await authRepository.login(
      { username: 'owner', password: 'StrongPassword123' },
      bridge
    );
    expect(loggedIn.user.username).toBe('owner');

    await authRepository.changePassword(
      {
        userId: loggedIn.user.userId,
        currentPassword: 'StrongPassword123',
        newPassword: 'NewPassword456',
      },
      bridge
    );

    await expect(
      authRepository.login({ username: 'owner', password: 'StrongPassword123' }, bridge)
    ).rejects.toThrow();

    const reLogin = await authRepository.login(
      { username: 'owner', password: 'NewPassword456' },
      bridge
    );
    expect(reLogin.user.username).toBe('owner');
  });

  it('enforces booking conflict prevention, simultaneous halls, capacity, advance > 0, and cancellation', async () => {
    const halls = await hallRepository.getAllHalls();
    const hall1 = halls[0]; // 300
    const hall2 = halls[1]; // 150

    // 1. Reject advance payment <= 0
    await expect(
      bookingRepository.createBooking({
        customerName: 'Ali Khan',
        customerPhone: '0300-1112233',
        eventType: 'Wedding / Barat',
        eventDate: '2026-12-25',
        hallId: hall1.id,
        timeSlot: 'evening',
        guestCount: 250,
        totalAmount: 110000,
        advancePayment: 0,
      })
    ).rejects.toThrow(/advance payment/i);

    // 2. Reject guest count exceeding hall capacity
    await expect(
      bookingRepository.createBooking({
        customerName: 'Ali Khan',
        customerPhone: '0300-1112233',
        eventType: 'Wedding / Barat',
        eventDate: '2026-12-25',
        hallId: hall2.id,
        timeSlot: 'evening',
        guestCount: 200, // exceeds 150
        totalAmount: 65000,
        advancePayment: 20000,
      })
    ).rejects.toThrow(/capacity/i);

    // 3. Create valid booking on Hall 1 Evening
    const res1 = await bookingRepository.createBooking({
      customerName: 'Ali Khan',
      customerPhone: '0300-1112233',
      eventType: 'Wedding / Barat',
      eventDate: '2026-12-25',
      hallId: hall1.id,
      timeSlot: 'evening',
      guestCount: 280,
      totalAmount: 110000,
      advancePayment: 30000,
      paymentMethod: 'Cash',
    });
    expect(res1.booking.bookingNumber).toMatch(/^BK-/);
    expect(res1.booking.remainingBalance).toBe(80000);
    expect(res1.receipt.receiptNumber).toMatch(/^RCP-/);

    // 4. Prevent duplicate booking on same hall, date, timeSlot
    await expect(
      bookingRepository.createBooking({
        customerName: 'Bilal Ahmed',
        customerPhone: '0321-9998877',
        eventType: 'Walima',
        eventDate: '2026-12-25',
        hallId: hall1.id,
        timeSlot: 'evening',
        guestCount: 200,
        totalAmount: 110000,
        advancePayment: 25000,
      })
    ).rejects.toThrow(/already booked/i);

    // 5. Allow simultaneous booking on Hall 2 for same date & timeSlot by same customer
    const res2 = await bookingRepository.createBooking({
      customerName: 'Ali Khan',
      customerPhone: '03001112233', // same phone without dash -> no duplicate customer
      eventType: 'Mehndi / Mayo',
      eventDate: '2026-12-25',
      hallId: hall2.id,
      timeSlot: 'evening',
      guestCount: 140,
      totalAmount: 65000,
      advancePayment: 15000,
    });
    expect(res2.booking.customerId).toBe(res1.booking.customerId);
    const customers = await customerRepository.getAllCustomers();
    expect(customers).toHaveLength(1);
    expect(customers[0].totalBookings).toBe(2);

    // 6. Edit booking & verify conflict check prevents moving Hall 2 booking into Hall 1 Evening
    await expect(
      bookingRepository.updateBooking(res2.booking.id, {
        customerName: 'Ali Khan',
        customerPhone: '03001112233',
        eventType: 'Mehndi / Mayo',
        eventDate: '2026-12-25',
        hallId: hall1.id,
        timeSlot: 'evening',
        guestCount: 140,
        totalAmount: 110000,
      })
    ).rejects.toThrow(/already booked/i);

    // 7. Cancel Hall 1 booking -> preserves payment history & frees the slot!
    const cancelled = await bookingRepository.cancelBooking(
      res1.booking.id,
      'Date postponed'
    );
    expect(cancelled.status).toBe(BOOKING_STATUS.CANCELLED);
    const preservedPayments = await paymentRepository.getPaymentsByBooking(res1.booking.id);
    expect(preservedPayments).toHaveLength(1);

    // Now Hall 1 Evening on 2026-12-25 is available again
    const avail = await bookingRepository.checkSlotAvailability({
      hallId: hall1.id,
      eventDate: '2026-12-25',
      timeSlot: 'evening',
    });
    expect(avail.available).toBe(true);
  });

  it('supports multiple partial payments, prevents overpayment, and generates receipts & statements', async () => {
    const halls = await hallRepository.getAllHalls();
    const { booking } = await bookingRepository.createBooking({
      customerName: 'Sara Tariq',
      customerPhone: '0333-4445566',
      eventType: 'Engagement',
      eventDate: '2026-12-28',
      hallId: halls[1].id,
      timeSlot: 'afternoon',
      guestCount: 100,
      totalAmount: 50000,
      advancePayment: 10000,
      paymentMethod: 'Bank Transfer',
    });

    // Partial payment 1
    const p1 = await paymentRepository.recordPayment({
      bookingId: booking.id,
      amount: 25000,
      method: 'Cash',
    });
    expect(p1.booking.paidAmount).toBe(35000);
    expect(p1.booking.remainingBalance).toBe(15000);
    expect(p1.receipt.previousPayments).toBe(10000);
    expect(p1.receipt.currentPayment).toBe(25000);

    // Reject overpayment
    await expect(
      paymentRepository.recordPayment({
        bookingId: booking.id,
        amount: 20000,
        method: 'Cash',
      })
    ).rejects.toThrow(/exceeds remaining balance/i);

    // Final payment
    const p2 = await paymentRepository.recordPayment({
      bookingId: booking.id,
      amount: 15000,
      method: 'Card',
    });
    expect(p2.booking.remainingBalance).toBe(0);

    const stmt = await receiptRepository.generateStatementData(booking.id);
    expect(stmt.payments).toHaveLength(3);
    expect(stmt.paidAmount).toBe(50000);

    const dash = await dashboardRepository.getDashboardData();
    expect(dash.stats.totalReceivedRevenue).toBe(50000);
    expect(dash.stats.outstandingBalances).toBe(0);
  });

  it('prevents unsafe customer deletion when bookings exist and allows safe deletion otherwise', async () => {
    const halls = await hallRepository.getAllHalls();
    const c1 = await customerRepository.createCustomer({
      name: 'Temp Customer',
      phone: '0345-0001112',
    });
    await expect(customerRepository.deleteCustomer(c1.id)).resolves.toBe(true);

    const { booking } = await bookingRepository.createBooking({
      customerName: 'Booked Customer',
      customerPhone: '0345-2223334',
      eventType: 'Birthday Party',
      eventDate: '2026-12-30',
      hallId: halls[0].id,
      timeSlot: 'afternoon',
      guestCount: 50,
      totalAmount: 85000,
      advancePayment: 20000,
    });
    await expect(
      customerRepository.deleteCustomer(booking.customerId)
    ).rejects.toThrow(/existing booking/i);
  });

  it('exports, validates checksum, and atomically restores backups', async () => {
    const halls = await hallRepository.getAllHalls();
    await bookingRepository.createBooking({
      customerName: 'Backup Test',
      customerPhone: '0301-7778899',
      eventType: 'Corporate Event',
      eventDate: '2026-12-29',
      hallId: halls[0].id,
      timeSlot: 'afternoon',
      guestCount: 120,
      totalAmount: 85000,
      advancePayment: 25000,
    });

    const exported = await backupRepository.exportDatabasePayload();
    // Simulate Electron main process envelope
    const envelope = buildBackupEnvelope({
      ...exported,
      appVersion: '1.0.0',
    });
    const rawJson = JSON.stringify(envelope);
    const validated = validateBackupEnvelope(rawJson);
    expect(validated.summary.counts.bookings).toBe(1);

    // Tamper test -> checksum must fail
    const tampered = JSON.parse(rawJson);
    tampered.tables.bookings = [];
    expect(() => validateBackupEnvelope(JSON.stringify(tampered))).toThrow(
      /checksum mismatch/i
    );

    // Wipe DB and restore
    await db.bookings.clear();
    await db.customers.clear();
    expect(await db.bookings.count()).toBe(0);

    await backupRepository.restoreDatabasePayload(validated.backup);
    expect(await db.bookings.count()).toBe(1);
    expect(await db.customers.count()).toBe(1);
  });

  it('verifies Ed25519 signed licenses offline and handles expiry without deleting data', async () => {
    const privKeyPath = path.resolve(__dirname, '../scripts/.dev-private-key.pem');
    const privKey = fs.readFileSync(privKeyPath, 'utf8');

    const signPayload = (payload) => {
      const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
      const sig = crypto.sign(null, Buffer.from(b64, 'utf8'), privKey).toString('base64url');
      return `EHBS-1.${b64}.${sig}`;
    };

    // Valid active license
    const activeKey = signPayload({
      licenseId: 'LIC-TEST01',
      licensee: 'Royal Event Halls',
      plan: 'Pro',
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      maxHalls: 5,
    });
    const activated = await licenseRepository.activateLicense(activeKey, testLicenseBridge);
    expect(activated.status).toBe(LICENSE_STATUS.ACTIVE);
    expect(activated.restrictedMode).toBe(false);

    // Tampered license rejected
    await expect(
      licenseRepository.activateLicense(`${activeKey}tamper`, testLicenseBridge)
    ).rejects.toThrow();

    // Expired license enters restricted mode without deleting data
    const expiredKey = signPayload({
      licenseId: 'LIC-EXPIRED1',
      licensee: 'Royal Event Halls',
      plan: 'Pro',
      issuedAt: new Date(Date.now() - 400 * 86400000).toISOString(),
      expiresAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      maxHalls: 5,
    });
    const expiredLic = await licenseRepository.activateLicense(
      expiredKey,
      testLicenseBridge
    );
    expect(expiredLic.status).toBe(LICENSE_STATUS.EXPIRED);
    expect(expiredLic.restrictedMode).toBe(true);
    expect((await hallRepository.getAllHalls()).length).toBe(2);

    // Lifetime license (expiresAt: null, plan: "Lifetime") never expires or enters restricted mode
    const lifetimeKey = signPayload({
      licenseId: 'LIC-LIFE01',
      licensee: 'Royal Event Halls',
      plan: 'Lifetime',
      issuedAt: new Date().toISOString(),
      expiresAt: null,
      maxHalls: 10,
    });
    const farFutureVerification = verifySignedLicense(
      lifetimeKey,
      new Date('2099-01-01T00:00:00Z')
    );
    expect(farFutureVerification.valid).toBe(true);
    expect(farFutureVerification.status).toBe(LICENSE_STATUS.ACTIVE);
    expect(farFutureVerification.restrictedMode).toBe(false);
    expect(farFutureVerification.isLifetime).toBe(true);

    const activatedLifetime = await licenseRepository.activateLicense(
      lifetimeKey,
      testLicenseBridge
    );
    expect(activatedLifetime.status).toBe(LICENSE_STATUS.ACTIVE);
    expect(activatedLifetime.restrictedMode).toBe(false);
    expect(activatedLifetime.plan).toBe('Lifetime');
    expect(activatedLifetime.expiresAt).toBeNull();
  });
});
