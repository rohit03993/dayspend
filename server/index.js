import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import db, { getAllSettings, updateSettings, getLocalDateStr, getLocalHour } from './db.js';
import { generateProductivityReport } from './gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Optional PIN protection if APP_PIN is set in .env
const APP_PIN = (process.env.APP_PIN || '').trim();
if (APP_PIN) {
  app.use('/api', (req, res, next) => {
    if (req.path === '/health' || req.path === '/auth/verify') return next();
    const pin = req.headers['x-app-pin'];
    if (pin !== APP_PIN) {
      return res.status(401).json({ error: 'Invalid or missing APP_PIN' });
    }
    next();
  });
}

app.post('/api/auth/verify', (req, res) => {
  if (!APP_PIN) return res.json({ required: false, valid: true });
  const { pin } = req.body || {};
  res.json({ required: true, valid: pin === APP_PIN });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString(), pinRequired: Boolean(APP_PIN) });
});

// --- SETTINGS ---
app.get('/api/settings', (_req, res) => {
  const s = getAllSettings();
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  const activeKey = (s.gemini_api_key || envKey).trim();
  res.json({
    ...s,
    gemini_api_key: activeKey ? `••••${activeKey.slice(-4)}` : '',
    has_gemini_key: Boolean(activeKey),
  });
});

app.put('/api/settings', (req, res) => {
  const body = { ...req.body };
  // Do not overwrite actual key with masked placeholder
  if (typeof body.gemini_api_key === 'string' && body.gemini_api_key.startsWith('••••')) {
    delete body.gemini_api_key;
  }
  const updated = updateSettings(body);
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  const activeKey = (updated.gemini_api_key || envKey).trim();
  res.json({
    ...updated,
    gemini_api_key: activeKey ? `••••${activeKey.slice(-4)}` : '',
    has_gemini_key: Boolean(activeKey),
  });
});

// --- HOURLY LOGS (SINGLE & CLUBBED) ---
app.get('/api/logs', (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const rows = db
    .prepare('SELECT * FROM hour_logs WHERE date = ? ORDER BY hour ASC')
    .all(date);
  res.json({ date, logs: rows });
});

app.post('/api/logs', (req, res) => {
  const {
    date,
    startHour,
    endHour,
    title,
    category = 'CRM Sales',
    focus_score = 4,
    notes = '',
    schools_contacted = 0,
    schools_closed = 0,
  } = req.body || {};

  if (!date || startHour === undefined || !title?.trim()) {
    return res.status(400).json({ error: 'date, startHour, and title are required' });
  }

  const sHour = Number(startHour);
  const eHour = endHour !== undefined ? Number(endHour) : sHour;

  if (
    !Number.isInteger(sHour) ||
    !Number.isInteger(eHour) ||
    sHour < 0 ||
    eHour > 23 ||
    sHour > eHour
  ) {
    return res.status(400).json({ error: 'Invalid hour range (0-23, startHour <= endHour)' });
  }

  const span = eHour - sHour + 1;
  const blockId = span > 1 ? crypto.randomUUID() : null;

  const upsert = db.prepare(`
    INSERT INTO hour_logs (date, hour, block_id, title, category, focus_score, notes, schools_contacted, schools_closed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(date, hour) DO UPDATE SET
      block_id = excluded.block_id,
      title = excluded.title,
      category = excluded.category,
      focus_score = excluded.focus_score,
      notes = excluded.notes,
      schools_contacted = excluded.schools_contacted,
      schools_closed = excluded.schools_closed,
      updated_at = datetime('now')
  `);

  db.exec('BEGIN');
  try {
    for (let h = sHour; h <= eHour; h++) {
      // Store outreach counts on the first hour of a clubbed block so totals aren't multiplied by span
      const isFirst = h === sHour;
      upsert.run(
        date,
        h,
        blockId,
        title.trim(),
        category,
        Math.min(5, Math.max(1, Number(focus_score) || 4)),
        notes,
        isFirst ? Number(schools_contacted) || 0 : 0,
        isFirst ? Number(schools_closed) || 0 : 0
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updatedRows = db
    .prepare('SELECT * FROM hour_logs WHERE date = ? ORDER BY hour ASC')
    .all(date);
  res.json({ ok: true, blockId, span, logs: updatedRows });
});

app.delete('/api/logs/:date/:hour', (req, res) => {
  const { date, hour } = req.params;
  const { blockId } = req.query;

  if (blockId) {
    db.prepare('DELETE FROM hour_logs WHERE date = ? AND block_id = ?').run(date, blockId);
  } else {
    db.prepare('DELETE FROM hour_logs WHERE date = ? AND hour = ?').run(date, Number(hour));
  }

  const rows = db.prepare('SELECT * FROM hour_logs WHERE date = ? ORDER BY hour ASC').all(date);
  res.json({ ok: true, logs: rows });
});

// --- ANDROID PHONE APP USAGE ---
app.get('/api/phone-usage', (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const rows = db
    .prepare('SELECT * FROM phone_usage WHERE date = ? ORDER BY hour ASC, minutes DESC')
    .all(date);
  res.json({ date, usage: rows });
});

app.post('/api/phone-usage', (req, res) => {
  const now = new Date();
  const defaultDate = getLocalDateStr(now);
  const defaultHour = getLocalHour(now);

  const body = req.body || {};
  const items = Array.isArray(body.items) ? body.items : [body];

  const upsert = db.prepare(`
    INSERT INTO phone_usage (date, hour, app_name, minutes, category, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(date, hour, app_name) DO UPDATE SET
      minutes = excluded.minutes,
      category = excluded.category,
      updated_at = datetime('now')
  `);

  let savedCount = 0;
  db.exec('BEGIN');
  try {
    for (const item of items) {
      if (!item?.app_name?.trim()) continue;
      const d = item.date || defaultDate;
      const h = item.hour !== undefined ? Number(item.hour) : defaultHour;
      const mins = Math.max(0, Number(item.minutes) || 0);
      const cat = item.category || 'Other';
      upsert.run(d, h, item.app_name.trim(), mins, cat);
      savedCount++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (savedCount === 0) {
    return res.status(400).json({ error: 'At least one item with app_name is required' });
  }

  const targetDate = items[0]?.date || defaultDate;
  const rows = db
    .prepare('SELECT * FROM phone_usage WHERE date = ? ORDER BY hour ASC, minutes DESC')
    .all(targetDate);
  res.json({ ok: true, savedCount, usage: rows });
});

app.delete('/api/phone-usage/:id', (req, res) => {
  db.prepare('DELETE FROM phone_usage WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- ANALYTICS & CONSISTENCY ---
function addDays(dateStr, delta) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

app.get('/api/analytics', (req, res) => {
  const settings = getAllSettings();
  const targetHours = Number(settings.daily_target_hours) || 13;
  const range = req.query.range || '7d';
  const endDate = req.query.endDate || getLocalDateStr();

  const daysMap = { '1d': 1, '7d': 7, '10d': 10, '15d': 15, '30d': 30, '365d': 365 };
  const numDays = daysMap[range] || 7;
  const startDate = addDays(endDate, -(numDays - 1));

  const dailyRows = db
    .prepare(
      `SELECT date,
              COUNT(*) as hours,
              ROUND(AVG(focus_score), 2) as avg_focus,
              SUM(schools_contacted) as schools_contacted,
              SUM(schools_closed) as schools_closed
       FROM hour_logs
       WHERE date >= ? AND date <= ?
       GROUP BY date
       ORDER BY date ASC`
    )
    .all(startDate, endDate);

  const categoryRows = db
    .prepare(
      `SELECT category, COUNT(*) as hours, ROUND(AVG(focus_score), 2) as avg_focus
       FROM hour_logs
       WHERE date >= ? AND date <= ?
       GROUP BY category
       ORDER BY hours DESC`
    )
    .all(startDate, endDate);

  // Fill every calendar day in range
  const byDate = new Map(dailyRows.map((r) => [r.date, r]));
  const dailySeries = [];
  let totalHours = 0;
  let daysHitTarget = 0;
  let activeDays = 0;
  let totalSchoolsContacted = 0;
  let totalSchoolsClosed = 0;
  let focusSum = 0;

  for (let i = 0; i < numDays; i++) {
    const d = addDays(startDate, i);
    const row = byDate.get(d);
    const hours = row ? row.hours : 0;
    const avgFocus = row ? row.avg_focus : 0;
    const contacted = row ? row.schools_contacted : 0;
    const closed = row ? row.schools_closed : 0;

    dailySeries.push({
      date: d,
      hours,
      avg_focus: avgFocus,
      schools_contacted: contacted,
      schools_closed: closed,
      hit_target: hours >= targetHours,
    });

    totalHours += hours;
    if (hours > 0) {
      activeDays++;
      focusSum += avgFocus * hours;
    }
    if (hours >= targetHours) daysHitTarget++;
    totalSchoolsContacted += contacted;
    totalSchoolsClosed += closed;
  }

  // Overall all-time streak & 365-day progress
  const allDaily = db
    .prepare('SELECT date, COUNT(*) as hours FROM hour_logs GROUP BY date ORDER BY date DESC')
    .all();
  const allDailyMap = new Map(allDaily.map((r) => [r.date, r.hours]));
  let currentStreak = 0;
  let cursor = getLocalDateStr();
  // Allow streak to continue if today has 0 hours yet but yesterday was logged
  if (!allDailyMap.get(cursor)) {
    cursor = addDays(cursor, -1);
  }
  while ((allDailyMap.get(cursor) || 0) > 0) {
    currentStreak++;
    cursor = addDays(cursor, -1);
  }

  const allTimeHours = allDaily.reduce((acc, r) => acc + r.hours, 0);
  const allTimeActiveDays = allDaily.length;

  res.json({
    range,
    startDate,
    endDate,
    numDays,
    targetHours,
    summary: {
      totalHours,
      activeDays,
      daysHitTarget,
      consistencyPct: Math.round((daysHitTarget / numDays) * 100),
      avgHoursPerDay: Number((totalHours / numDays).toFixed(1)),
      avgHoursPerActiveDay: activeDays > 0 ? Number((totalHours / activeDays).toFixed(1)) : 0,
      avgFocus: totalHours > 0 ? Number((focusSum / totalHours).toFixed(2)) : 0,
      totalSchoolsContacted,
      totalSchoolsClosed,
      currentStreak,
      allTimeHours,
      allTimeActiveDays,
    },
    dailySeries,
    categories: categoryRows,
  });
});

// --- 200-SCHOOL CRM PIPELINE ---
app.get('/api/crm/schools', (_req, res) => {
  const schools = db.prepare('SELECT * FROM crm_schools ORDER BY updated_at DESC, id DESC').all();
  res.json({ schools });
});

app.post('/api/crm/schools', (req, res) => {
  const { name, city = '', contact_person = '', phone = '', stage = 'Lead', notes = '' } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'School name is required' });
  const info = db
    .prepare(
      `INSERT INTO crm_schools (name, city, contact_person, phone, stage, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name.trim(), city.trim(), contact_person.trim(), phone.trim(), stage, notes.trim());
  const created = db.prepare('SELECT * FROM crm_schools WHERE id = ?').get(info.lastInsertRowid);
  res.json({ school: created });
});

app.post('/api/crm/schools/bulk', (req, res) => {
  const list = Array.isArray(req.body?.schools) ? req.body.schools : [];
  if (list.length === 0) return res.status(400).json({ error: 'No schools provided' });

  const insert = db.prepare(
    `INSERT INTO crm_schools (name, city, contact_person, phone, stage, notes)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  let inserted = 0;
  db.exec('BEGIN');
  try {
    for (const s of list) {
      if (!s?.name?.trim()) continue;
      insert.run(
        s.name.trim(),
        (s.city || '').trim(),
        (s.contact_person || '').trim(),
        (s.phone || '').trim(),
        s.stage || 'Lead',
        (s.notes || '').trim()
      );
      inserted++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const schools = db.prepare('SELECT * FROM crm_schools ORDER BY updated_at DESC, id DESC').all();
  res.json({ ok: true, inserted, schools });
});

app.put('/api/crm/schools/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM crm_schools WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'School not found' });

  const {
    name = existing.name,
    city = existing.city,
    contact_person = existing.contact_person,
    phone = existing.phone,
    stage = existing.stage,
    notes = existing.notes,
  } = req.body || {};

  db.prepare(
    `UPDATE crm_schools
     SET name = ?, city = ?, contact_person = ?, phone = ?, stage = ?, notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(name.trim(), city.trim(), contact_person.trim(), phone.trim(), stage, notes.trim(), id);

  const updated = db.prepare('SELECT * FROM crm_schools WHERE id = ?').get(id);
  res.json({ school: updated });
});

app.delete('/api/crm/schools/:id', (req, res) => {
  db.prepare('DELETE FROM crm_schools WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- GEMINI AI REPORTS ---
app.get('/api/ai/reports', (_req, res) => {
  const reports = db
    .prepare('SELECT * FROM ai_reports ORDER BY id DESC LIMIT 20')
    .all();
  res.json({ reports });
});

app.post('/api/ai/report', async (req, res) => {
  try {
    const { periodType = '7d', startDate, endDate } = req.body || {};
    const end = endDate || getLocalDateStr();
    const daysMap = { daily: 1, '7d': 7, '10d': 10, '15d': 15, '30d': 30 };
    const span = daysMap[periodType] || 7;
    const start = startDate || addDays(end, -(span - 1));

    const report = await generateProductivityReport({
      periodType,
      startDate: start,
      endDate: end,
    });
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to generate report' });
  }
});

// --- FULL BACKUP EXPORT ---
app.get('/api/export', (_req, res) => {
  const payload = {
    exportedAt: new Date().toISOString(),
    settings: getAllSettings(),
    hour_logs: db.prepare('SELECT * FROM hour_logs ORDER BY date ASC, hour ASC').all(),
    crm_schools: db.prepare('SELECT * FROM crm_schools ORDER BY id ASC').all(),
    phone_usage: db.prepare('SELECT * FROM phone_usage ORDER BY date ASC, hour ASC').all(),
    ai_reports: db.prepare('SELECT * FROM ai_reports ORDER BY id DESC LIMIT 50').all(),
  };
  res.setHeader('Content-Disposition', `attachment; filename="rohit-365-backup-${getLocalDateStr()}.json"`);
  res.json(payload);
});

// --- APK DOWNLOAD ---
app.get('/365-Tracker.apk', (_req, res) => {
  const apkPath = path.resolve(__dirname, '../365-Tracker.apk');
  if (!fs.existsSync(apkPath)) {
    return res.status(404).send('APK not uploaded on server yet.');
  }
  res.download(apkPath, '365-Tracker.apk');
});

// Serve built frontend in production (or whenever dist exists)
const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`365-Day Tracker server running on http://0.0.0.0:${PORT} (TZ=${process.env.APP_TIMEZONE || 'Asia/Kolkata'})`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down cleanly...`);
  server.close(() => {
    try { db.close(); } catch {}
    process.exit(0);
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
