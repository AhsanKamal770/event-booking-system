import Dexie from 'dexie';
import {
  DEFAULT_HALLS,
  DEFAULT_SETTINGS,
  LICENSE_STATUS,
  TRIAL_DAYS,
} from '@shared/constants';

export const db = new Dexie('EventHallBookingDB');

// Version 1: Initial core schema
db.version(1).stores({
  users: '++id, &username, role, createdAt',
  halls: '++id, &code, name, isActive, capacity',
  customers: '++id, &phone, name, createdAt',
  bookings:
    '++id, &bookingNumber, customerId, hallId, eventDate, timeSlot, status, [hallId+eventDate+timeSlot], createdAt',
  payments: '++id, bookingId, customerId, paymentDate, method, type, createdAt',
  receipts: '++id, &receiptNumber, bookingId, paymentId, type, issuedAt',
  settings: '&key, updatedAt',
  licenses: '++id, &licenseId, status, expiresAt, activatedAt',
  appMetadata: '&key, updatedAt',
});

// Version 2: Add updatedAt index on bookings & cancellation metadata support
db.version(2)
  .stores({
    users: '++id, &username, role, createdAt',
    halls: '++id, &code, name, isActive, capacity',
    customers: '++id, &phone, name, createdAt',
    bookings:
      '++id, &bookingNumber, customerId, hallId, eventDate, timeSlot, status, [hallId+eventDate+timeSlot], createdAt, updatedAt',
    payments: '++id, bookingId, customerId, paymentDate, method, type, createdAt',
    receipts: '++id, &receiptNumber, bookingId, paymentId, type, issuedAt',
    settings: '&key, updatedAt',
    licenses: '++id, &licenseId, status, expiresAt, activatedAt',
    appMetadata: '&key, updatedAt',
  })
  .upgrade(async (tx) => {
    const now = new Date().toISOString();
    await tx
      .table('bookings')
      .toCollection()
      .modify((booking) => {
        if (!booking.updatedAt) {
          booking.updatedAt = booking.createdAt || now;
        }
        if (booking.notes === undefined) {
          booking.notes = '';
        }
      });

    await tx.table('appMetadata').put({
      key: 'schemaVersion',
      value: 2,
      updatedAt: now,
    });
  });

let seedPromise = null;

export async function ensureDatabaseSeeded() {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    await db.open();
    const now = new Date().toISOString();

    await db.transaction(
      'rw',
      db.halls,
      db.settings,
      db.licenses,
      db.appMetadata,
      async () => {
        const hallCount = await db.halls.count();
        if (hallCount === 0) {
          for (const hall of DEFAULT_HALLS) {
            await db.halls.add({
              ...hall,
              createdAt: now,
              updatedAt: now,
            });
          }
        }

        const settingsCount = await db.settings.count();
        if (settingsCount === 0) {
          for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
            await db.settings.put({
              key,
              value,
              updatedAt: now,
            });
          }
        }

        const licenseCount = await db.licenses.count();
        if (licenseCount === 0) {
          const trialEnd = new Date(
            Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000
          ).toISOString();
          await db.licenses.add({
            licenseId: 'TRIAL-LOCAL',
            licensee: 'Evaluation Trial',
            plan: 'Trial',
            status: LICENSE_STATUS.TRIAL,
            licenseKey: '',
            issuedAt: now,
            expiresAt: trialEnd,
            activatedAt: now,
          });
        }

        const metaInit = await db.appMetadata.get('initializedAt');
        if (!metaInit) {
          await db.appMetadata.put({
            key: 'initializedAt',
            value: now,
            updatedAt: now,
          });
        }
        await db.appMetadata.put({
          key: 'schemaVersion',
          value: db.verno,
          updatedAt: now,
        });
      }
    );
  })();

  try {
    await seedPromise;
  } catch (err) {
    seedPromise = null;
    throw err;
  }
}

export function resetSeedCache() {
  seedPromise = null;
}
