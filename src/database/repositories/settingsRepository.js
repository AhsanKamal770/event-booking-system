import { db, ensureDatabaseSeeded } from '../db';
import { DEFAULT_SETTINGS } from '@shared/constants';

export const settingsRepository = {
  async getAllSettings() {
    await ensureDatabaseSeeded();
    const rows = await db.settings.toArray();
    const result = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  },

  async updateSettings(updates) {
    await ensureDatabaseSeeded();
    const now = new Date().toISOString();
    await db.transaction('rw', db.settings, async () => {
      for (const [key, value] of Object.entries(updates)) {
        await db.settings.put({
          key,
          value,
          updatedAt: now,
        });
      }
    });
    return this.getAllSettings();
  },
};
