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

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function hasColumn(table, column) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((c) => c.name === column);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('admin', 'user')),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_settings (
    user_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
  );
`);

// Create or migrate hour_logs with user_id + UNIQUE(user_id, date, hour)
const hourLogsExists = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='hour_logs'")
  .get();

if (!hourLogsExists) {
  db.exec(`
    CREATE TABLE hour_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL DEFAULT 1,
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
      UNIQUE(user_id, date, hour)
    );
  `);
} else if (!hasColumn('hour_logs', 'user_id')) {
  db.exec(`
    BEGIN;
    CREATE TABLE hour_logs_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL DEFAULT 1,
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
      UNIQUE(user_id, date, hour)
    );
    INSERT INTO hour_logs_new (id, user_id, date, hour, block_id, title, category, focus_score, notes, schools_contacted, schools_closed, created_at, updated_at)
    SELECT id, 1, date, hour, block_id, title, category, focus_score, notes, schools_contacted, schools_closed, created_at, updated_at FROM hour_logs;
    DROP TABLE hour_logs;
    ALTER TABLE hour_logs_new RENAME TO hour_logs;
    COMMIT;
  `);
}

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_hour_logs_user_date ON hour_logs(user_id, date);
  CREATE INDEX IF NOT EXISTS idx_hour_logs_block ON hour_logs(block_id);
`);

// Create or migrate phone_usage with user_id + UNIQUE(user_id, date, hour, app_name)
const phoneUsageExists = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='phone_usage'")
  .get();

if (!phoneUsageExists) {
  db.exec(`
    CREATE TABLE phone_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL DEFAULT 1,
      date TEXT NOT NULL,
      hour INTEGER NOT NULL CHECK(hour >= 0 AND hour <= 23),
      app_name TEXT NOT NULL,
      minutes INTEGER NOT NULL DEFAULT 0 CHECK(minutes >= 0),
      category TEXT DEFAULT 'Other',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, date, hour, app_name)
    );
  `);
} else if (!hasColumn('phone_usage', 'user_id')) {
  db.exec(`
    BEGIN;
    CREATE TABLE phone_usage_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL DEFAULT 1,
      date TEXT NOT NULL,
      hour INTEGER NOT NULL CHECK(hour >= 0 AND hour <= 23),
      app_name TEXT NOT NULL,
      minutes INTEGER NOT NULL DEFAULT 0 CHECK(minutes >= 0),
      category TEXT DEFAULT 'Other',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, date, hour, app_name)
    );
    INSERT INTO phone_usage_new (id, user_id, date, hour, app_name, minutes, category, updated_at)
    SELECT id, 1, date, hour, app_name, minutes, category, updated_at FROM phone_usage;
    DROP TABLE phone_usage;
    ALTER TABLE phone_usage_new RENAME TO phone_usage;
    COMMIT;
  `);
}

db.exec(`CREATE INDEX IF NOT EXISTS idx_phone_usage_user_date ON phone_usage(user_id, date);`);

db.exec(`
  CREATE TABLE IF NOT EXISTS crm_schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL DEFAULT 1,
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
    user_id INTEGER NOT NULL DEFAULT 1,
    period_type TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    summary TEXT NOT NULL,
    model_used TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

if (!hasColumn('crm_schools', 'user_id')) {
  db.exec('ALTER TABLE crm_schools ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;');
}
if (!hasColumn('ai_reports', 'user_id')) {
  db.exec('ALTER TABLE ai_reports ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;');
}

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

export function getAllSettings(userId = 1) {
  const rows = db
    .prepare('SELECT key, value FROM user_settings WHERE user_id = ?')
    .all(userId);
  const result = { ...defaultSettings };
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}

export function updateSettings(userId = 1, updates = {}) {
  const upsert = db.prepare(
    'INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value'
  );
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined && v !== null) {
      upsert.run(userId, k, String(v));
    }
  }
  return getAllSettings(userId);
}

export default db;
