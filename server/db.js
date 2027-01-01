import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'tracker.db');
const db = new DatabaseSync(dbPath);

// Enable WAL mode for fast concurrent reads/writes
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS hour_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    hour INTEGER NOT NULL CHECK(hour >= 0 AND hour <= 23),
    block_id TEXT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'CRM Sales',
    focus_score INTEGER NOT NULL DEFAULT 4 CHECK(focus_score >= 1 AND focus_score <= 5),
    notes TEXT DEFAULT '',
    schools_contacted INTEGER NOT NULL DEFAULT 0,
    schools_closed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(date, hour)
  );

  CREATE INDEX IF NOT EXISTS idx_hour_logs_date ON hour_logs(date);
  CREATE INDEX IF NOT EXISTS idx_hour_logs_block ON hour_logs(block_id);

  CREATE TABLE IF NOT EXISTS crm_schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    city TEXT DEFAULT '',
    contact_person TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'Lead',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS ai_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_type TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    summary TEXT NOT NULL,
    model_used TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS phone_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    hour INTEGER NOT NULL CHECK(hour >= 0 AND hour <= 23),
    app_name TEXT NOT NULL,
    minutes INTEGER NOT NULL DEFAULT 0 CHECK(minutes >= 0),
    category TEXT DEFAULT 'Other',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(date, hour, app_name)
  );

  CREATE INDEX IF NOT EXISTS idx_phone_usage_date ON phone_usage(date);
`);

export function getLocalDateStr(date = new Date()) {
  const tz = process.env.APP_TIMEZONE || 'Asia/Kolkata';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getLocalHour(date = new Date()) {
  const tz = process.env.APP_TIMEZONE || 'Asia/Kolkata';
  const hr = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    hour12: false,
  }).format(date);
  return Number(hr) % 24;
}

const todayStr = getLocalDateStr();

const defaultSettings = {
  daily_target_hours: '13',
  start_hour: '7',
  end_hour: '22',
  challenge_days: '365',
  working_days_goal: '265',
  challenge_start_date: todayStr,
  crm_goal_schools: '200',
  gemini_api_key: '',
  gemini_model: 'gemini-2.5-flash',
  user_name: 'Rohit',
  sleep_start_hour: '23',
  sleep_end_hour: '6',
  yoga_hour: '6',
  breakfast_window: '08:30-09:00',
  lunch_window: '13:30-14:00',
  dinner_window: '20:30-21:00',
};

const insertSetting = db.prepare(
  'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
);
for (const [k, v] of Object.entries(defaultSettings)) {
  insertSetting.run(k, v);
}

export function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const result = { ...defaultSettings };
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}

export function updateSettings(updates) {
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined && v !== null) {
      upsert.run(k, String(v));
    }
  }
  return getAllSettings();
}

export default db;
