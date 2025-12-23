import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database file path
const DB_PATH = path.join(__dirname, '../../data/tron.db');

// Ensure data directory exists
import fs from 'fs';
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Initialize database
const db = new Database(DB_PATH);

// Create settings table if it doesn't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )
`);

// Prepare statements for better performance
const getSettingStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
const setSettingStmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
const getAllSettingsStmt = db.prepare('SELECT key, value FROM settings');
const deleteSettingStmt = db.prepare('DELETE FROM settings WHERE key = ?');

export const database = {
  /**
   * Get a setting value by key
   */
  getSetting<T>(key: string, defaultValue: T): T {
    const row = getSettingStmt.get(key) as { value: string } | undefined;
    if (row) {
      try {
        return JSON.parse(row.value) as T;
      } catch {
        return defaultValue;
      }
    }
    return defaultValue;
  },

  /**
   * Set a setting value
   */
  setSetting<T>(key: string, value: T): void {
    setSettingStmt.run(key, JSON.stringify(value));
  },

  /**
   * Get all settings as an object
   */
  getAllSettings(): Record<string, unknown> {
    const rows = getAllSettingsStmt.all() as Array<{ key: string; value: string }>;
    const settings: Record<string, unknown> = {};
    for (const row of rows) {
      try {
        settings[row.key] = JSON.parse(row.value);
      } catch {
        settings[row.key] = row.value;
      }
    }
    return settings;
  },

  /**
   * Delete a setting
   */
  deleteSetting(key: string): void {
    deleteSettingStmt.run(key);
  },

  /**
   * Close the database connection
   */
  close(): void {
    db.close();
  }
};
