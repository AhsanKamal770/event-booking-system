import { db, ensureDatabaseSeeded, resetSeedCache } from '../db';

const BACKUP_TABLES = [
  'users',
  'halls',
  'customers',
  'bookings',
  'payments',
  'receipts',
  'settings',
  'licenses',
  'appMetadata',
];

export const backupRepository = {
  async exportDatabasePayload() {
    await ensureDatabaseSeeded();
    const tables = {};
    for (const tableName of BACKUP_TABLES) {
      tables[tableName] = await db.table(tableName).toArray();
    }
    return {
      schemaVersion: db.verno,
      exportedAt: new Date().toISOString(),
      tables,
    };
  },

  async restoreDatabasePayload(backupEnvelope) {
    if (!backupEnvelope || !backupEnvelope.tables) {
      throw new Error('Invalid backup data.');
    }

    const { tables } = backupEnvelope;
    for (const requiredTable of ['halls', 'bookings', 'customers', 'payments']) {
      if (!Array.isArray(tables[requiredTable])) {
        throw new Error(`Backup is missing valid "${requiredTable}" table data.`);
      }
    }

    await db.open();
    await db.transaction(
      'rw',
      db.users,
      db.halls,
      db.customers,
      db.bookings,
      db.payments,
      db.receipts,
      db.settings,
      db.licenses,
      db.appMetadata,
      async () => {
        for (const tableName of BACKUP_TABLES) {
          const table = db.table(tableName);
          await table.clear();
          const rows = tables[tableName];
          if (Array.isArray(rows) && rows.length > 0) {
            await table.bulkPut(rows);
          }
        }
        await db.appMetadata.put({
          key: 'lastRestoredAt',
          value: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    );

    resetSeedCache();
    await ensureDatabaseSeeded();
    return true;
  },
};
