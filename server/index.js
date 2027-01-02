import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import db, { getAllSettings, updateSettings, getLocalDateStr, getLocalHour } from './db.js';
import { generateProductivityReport } from './gemini.js';
import {
  isValidIndianPhone,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
} from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// --- HEALTH & APP VERSION ---
app.get('/api/health', (_req, res) => {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get()?.c || 0;
  res.json({ ok: true, time: new Date().toISOString(), hasUsers: userCount > 0 });
});

app.get('/api/app-version', (_req, res) => {
  res.json({
    versionCode: 2,
    versionName: '2.0.0',
    apkUrl: 'https://365.paldigital.in/365-Tracker.apk',
  });
});

// --- AUTH (10-digit Indian Mobile + Password) ---
app.post('/api/auth/register', (req, res) => {
  const { name, phone, password } = req.body || {};
  const cleanPhone = String(phone || '').trim().replace(/\D/g, '').slice(-10);

  if (!name?.trim()) {
    return res.status(400).json({ error: 'Full name is required' });
  }
  if (!isValidIndianPhone(cleanPhone)) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number (starts with 6-9)' });
  }
  if (!password || String(password).length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(cleanPhone);
  if (existing) {
    return res.status(409).json({ error: 'This mobile number is already registered. Please login.' });
  }

  const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users').get()?.c || 0;
  const adminPhone = (process.env.ADMIN_PHONE || '').trim();
  const role = totalUsers === 0 || (adminPhone && cleanPhone === adminPhone) ? 'admin' : 'user';
  const pwHash = hashPassword(String(password));

  const info = db
    .prepare(
      `INSERT INTO users (name, phone, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 1)`
    )
    .run(name.trim(), cleanPhone, pwHash, role);

  const userId = Number(info.lastInsertRowid);
  updateSettings(userId, { user_name: name.trim() });

  const user = { id: userId, name: name.trim(), phone: cleanPhone, role, is_active: 1 };
  const token = signToken({ id: userId, phone: cleanPhone, role });
  res.json({ ok: true, token, user });
});

app.post('/api/auth/login', (req, res) => {
  const { phone, password } = req.body || {};
  const cleanPhone = String(phone || '').trim().replace(/\D/g, '').slice(-10);

  if (!isValidIndianPhone(cleanPhone)) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number' });
  }
  if (!password) {
    return res.status(400).json({ error: 'Password is required' });
  }

  const userRow = db
    .prepare('SELECT id, name, phone, password_hash, role, is_active FROM users WHERE phone = ?')
    .get(cleanPhone);

  if (!userRow || !verifyPassword(String(password), userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid mobile number or password' });
  }
  if (!userRow.is_active) {
    return res.status(403).json({ error: 'Your account has been suspended by Admin.' });
  }

  const user = {
    id: userRow.id,
    name: userRow.name,
    phone: userRow.phone,
    role: userRow.role,
    is_active: userRow.is_active,
  };
  const token = signToken({ id: user.id, phone: user.phone, role: user.role });
  res.json({ ok: true, token, user });
});

// --- SINGLE-USER MODE (No login required; keeps user_id schema for future multi-user) ---
const primaryUserRow = db
  .prepare('SELECT id, name, phone, role, is_active FROM users ORDER BY id ASC LIMIT 1')
  .get();
const PRIMARY_USER = primaryUserRow || { id: 1, name: 'Rohit', phone: '', role: 'admin', is_active: 1 };

// Safely merge any data entered under secondary/non-admin accounts into PRIMARY_USER.id
try {
  db.prepare('UPDATE OR IGNORE hour_logs SET user_id = ? WHERE user_id != ?').run(PRIMARY_USER.id, PRIMARY_USER.id);
  db.prepare('UPDATE OR IGNORE phone_usage SET user_id = ? WHERE user_id != ?').run(PRIMARY_USER.id, PRIMARY_USER.id);
  db.prepare('UPDATE crm_schools SET user_id = ? WHERE user_id != ?').run(PRIMARY_USER.id, PRIMARY_USER.id);
  db.prepare('UPDATE ai_reports SET user_id = ? WHERE user_id != ?').run(PRIMARY_USER.id, PRIMARY_USER.id);
} catch {}

function attachOwner(req, _res, next) {
  req.user = PRIMARY_USER;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

app.use('/api', (req, res, next) => {
  if (
    req.path === '/health' ||
    req.path === '/app-version' ||
    req.path === '/auth/login' ||
    req.path === '/auth/register'
  ) {
    return next();
  }
  return attachOwner(req, res, next);
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.user });
});

// --- SETTINGS ---
app.get('/api/settings', (req, res) => {
  const s = getAllSettings(req.user.id);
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
  if (typeof body.gemini_api_key === 'string' && body.gemini_api_key.startsWith('••••')) {
    delete body.gemini_api_key;
  }
  const updated = updateSettings(req.user.id, body);
  if (body.user_name?.trim()) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(body.user_name.trim(), req.user.id);
  }
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  const activeKey = (updated.gemini_api_key || envKey).trim();
  res.json({
    ...updated,
    gemini_api_key: activeKey ? `••••${activeKey.slice(-4)}` : '',
    has_gemini_key: Boolean(activeKey),
  });
});

// --- HOURLY LOGS (SINGLE & CLUBBED) ---
function isPastEditLocked(dateStr) {
  const todayStr = getLocalDateStr();
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const targetMs = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(targetMs)) return false;
  const diffDays = Math.floor((todayMs - targetMs) / 86400000);
  return diffDays > 3;
}

app.get('/api/logs', (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const rows = db
    .prepare('SELECT * FROM hour_logs WHERE user_id = ? AND date = ? ORDER BY hour ASC')
    .all(req.user.id, date);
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
  if (isPastEditLocked(date)) {
    return res.status(403).json({
      error: `Past data is locked after 3 days (72h deadline). ${date} can no longer be edited.`,
    });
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
    INSERT INTO hour_logs (user_id, date, hour, block_id, title, category, focus_score, notes, schools_contacted, schools_closed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, date, hour) DO UPDATE SET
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
      const isFirst = h === sHour;
      upsert.run(
        req.user.id,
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
    .prepare('SELECT * FROM hour_logs WHERE user_id = ? AND date = ? ORDER BY hour ASC')
    .all(req.user.id, date);
  res.json({ ok: true, blockId, span, logs: updatedRows });
});

app.delete('/api/logs/:date/:hour', (req, res) => {
  const { date, hour } = req.params;
  const { blockId } = req.query;
  if (isPastEditLocked(date)) {
    return res.status(403).json({
      error: `Past data is locked after 3 days (72h deadline). ${date} can no longer be modified.`,
    });
  }

  if (blockId) {
    db.prepare('DELETE FROM hour_logs WHERE user_id = ? AND date = ? AND block_id = ?').run(
      req.user.id,
      date,
      blockId
    );
  } else {
    db.prepare('DELETE FROM hour_logs WHERE user_id = ? AND date = ? AND hour = ?').run(
      req.user.id,
      date,
      Number(hour)
    );
  }

  const rows = db
    .prepare('SELECT * FROM hour_logs WHERE user_id = ? AND date = ? ORDER BY hour ASC')
    .all(req.user.id, date);
  res.json({ ok: true, logs: rows });
});

// --- ANDROID PHONE APP USAGE ---
app.get('/api/phone-usage', (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const rows = db
    .prepare('SELECT * FROM phone_usage WHERE user_id = ? AND date = ? ORDER BY hour ASC, minutes DESC')
    .all(req.user.id, date);
  res.json({ date, usage: rows });
});

app.post('/api/phone-usage', (req, res) => {
  const now = new Date();
  const defaultDate = getLocalDateStr(now);
  const defaultHour = getLocalHour(now);

  const body = req.body || {};
  const items = Array.isArray(body.items) ? body.items : [body];

  const upsert = db.prepare(`
    INSERT INTO phone_usage (user_id, date, hour, app_name, minutes, category, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, date, hour, app_name) DO UPDATE SET
      minutes = excluded.minutes,
      category = excluded.category,
      updated_at = datetime('now')
  `);

  let savedCount = 0;
  db.exec('BEGIN');
  try {
    if (body.replacePhoneDay && items.length > 0) {
      const targetD = items[0]?.date || defaultDate;
      db.prepare("DELETE FROM phone_usage WHERE user_id = ? AND date = ? AND app_name NOT LIKE 'PC:%'").run(
        req.user.id,
        targetD
      );
    }
    for (const item of items) {
      if (!item?.app_name?.trim()) continue;
      const d = item.date || defaultDate;
      const h = item.hour !== undefined ? Number(item.hour) : defaultHour;
      const mins = Math.max(0, Number(item.minutes) || 0);
      const cat = item.category || 'Other';
      upsert.run(req.user.id, d, h, item.app_name.trim(), mins, cat);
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
    .prepare('SELECT * FROM phone_usage WHERE user_id = ? AND date = ? ORDER BY hour ASC, minutes DESC')
    .all(req.user.id, targetDate);
  res.json({ ok: true, savedCount, usage: rows });
});

app.delete('/api/phone-usage/:id', (req, res) => {
  db.prepare('DELETE FROM phone_usage WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user.id
  );
  res.json({ ok: true });
});

// --- ANALYTICS & CONSISTENCY ---
function addDays(dateStr, delta) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

app.get('/api/analytics', (req, res) => {
  const settings = getAllSettings(req.user.id);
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
       WHERE user_id = ? AND date >= ? AND date <= ?
       GROUP BY date
       ORDER BY date ASC`
    )
    .all(req.user.id, startDate, endDate);

  const categoryRows = db
    .prepare(
      `SELECT category, COUNT(*) as hours, ROUND(AVG(focus_score), 2) as avg_focus
       FROM hour_logs
       WHERE user_id = ? AND date >= ? AND date <= ?
       GROUP BY category
       ORDER BY hours DESC`
    )
    .all(req.user.id, startDate, endDate);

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

  const allDaily = db
    .prepare('SELECT date, COUNT(*) as hours FROM hour_logs WHERE user_id = ? GROUP BY date ORDER BY date DESC')
    .all(req.user.id);
  const allDailyMap = new Map(allDaily.map((r) => [r.date, r.hours]));
  let currentStreak = 0;
  let cursor = getLocalDateStr();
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
app.get('/api/crm/schools', (req, res) => {
  const schools = db
    .prepare('SELECT * FROM crm_schools WHERE user_id = ? ORDER BY updated_at DESC, id DESC')
    .all(req.user.id);
  res.json({ schools });
});

app.post('/api/crm/schools', (req, res) => {
  const { name, city = '', contact_person = '', phone = '', stage = 'Lead', notes = '' } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'School name is required' });
  const info = db
    .prepare(
      `INSERT INTO crm_schools (user_id, name, city, contact_person, phone, stage, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(req.user.id, name.trim(), city.trim(), contact_person.trim(), phone.trim(), stage, notes.trim());
  const created = db.prepare('SELECT * FROM crm_schools WHERE id = ?').get(info.lastInsertRowid);
  res.json({ school: created });
});

app.post('/api/crm/schools/bulk', (req, res) => {
  const list = Array.isArray(req.body?.schools) ? req.body.schools : [];
  if (list.length === 0) return res.status(400).json({ error: 'No schools provided' });

  const insert = db.prepare(
    `INSERT INTO crm_schools (user_id, name, city, contact_person, phone, stage, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  let inserted = 0;
  db.exec('BEGIN');
  try {
    for (const s of list) {
      if (!s?.name?.trim()) continue;
      insert.run(
        req.user.id,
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

  const schools = db
    .prepare('SELECT * FROM crm_schools WHERE user_id = ? ORDER BY updated_at DESC, id DESC')
    .all(req.user.id);
  res.json({ ok: true, inserted, schools });
});

app.put('/api/crm/schools/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM crm_schools WHERE id = ? AND user_id = ?')
    .get(id, req.user.id);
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
     WHERE id = ? AND user_id = ?`
  ).run(name.trim(), city.trim(), contact_person.trim(), phone.trim(), stage, notes.trim(), id, req.user.id);

  const updated = db.prepare('SELECT * FROM crm_schools WHERE id = ?').get(id);
  res.json({ school: updated });
});

app.delete('/api/crm/schools/:id', (req, res) => {
  db.prepare('DELETE FROM crm_schools WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user.id
  );
  res.json({ ok: true });
});

// --- GEMINI AI REPORTS ---
app.get('/api/ai/reports', (req, res) => {
  const reports = db
    .prepare('SELECT * FROM ai_reports WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(req.user.id);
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
      userId: req.user.id,
      periodType,
      startDate: start,
      endDate: end,
    });
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to generate report' });
  }
});

// --- ADMIN PANEL ENDPOINTS ---
app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const today = getLocalDateStr();
  const users = db
    .prepare('SELECT id, name, phone, role, is_active, created_at FROM users ORDER BY id ASC')
    .all();

  const enriched = users.map((u) => {
    const totalHours =
      db.prepare('SELECT COUNT(*) as c FROM hour_logs WHERE user_id = ?').get(u.id)?.c || 0;
    const todayHours =
      db.prepare('SELECT COUNT(*) as c FROM hour_logs WHERE user_id = ? AND date = ?').get(u.id, today)?.c || 0;
    const schoolsClosed =
      db.prepare("SELECT COUNT(*) as c FROM crm_schools WHERE user_id = ? AND stage = 'Closed Won'").get(u.id)?.c || 0;
    const phoneMinsToday =
      db.prepare('SELECT COALESCE(SUM(minutes), 0) as m FROM phone_usage WHERE user_id = ? AND date = ?').get(u.id, today)?.m || 0;
    return { ...u, totalHours, todayHours, schoolsClosed, phoneMinsToday };
  });

  res.json({ users: enriched });
});

app.get('/api/admin/users/:id/activity', requireAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  const user = db
    .prepare('SELECT id, name, phone, role, is_active, created_at FROM users WHERE id = ?')
    .get(targetId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const today = getLocalDateStr();
  const recentLogs = db
    .prepare('SELECT * FROM hour_logs WHERE user_id = ? ORDER BY date DESC, hour DESC LIMIT 40')
    .all(targetId);
  const phoneUsage = db
    .prepare('SELECT * FROM phone_usage WHERE user_id = ? AND date = ? ORDER BY minutes DESC')
    .all(targetId, today);
  const schools = db
    .prepare('SELECT * FROM crm_schools WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30')
    .all(targetId);

  res.json({ user, recentLogs, phoneUsage, schools });
});

app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  if (!existing) return res.status(404).json({ error: 'User not found' });

  const { is_active, role, new_password } = req.body || {};

  if (is_active !== undefined) {
    if (targetId === req.user.id && Number(is_active) === 0) {
      return res.status(400).json({ error: 'You cannot suspend your own admin account' });
    }
    db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(Number(is_active) ? 1 : 0, targetId);
  }
  if (role === 'admin' || role === 'user') {
    if (targetId === req.user.id && role !== 'admin') {
      return res.status(400).json({ error: 'You cannot remove your own admin role' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
  }
  if (new_password && String(new_password).length >= 4) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(String(new_password)),
      targetId
    );
  }

  const updated = db
    .prepare('SELECT id, name, phone, role, is_active, created_at FROM users WHERE id = ?')
    .get(targetId);
  res.json({ ok: true, user: updated });
});

app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM hour_logs WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM crm_schools WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM phone_usage WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM ai_reports WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM user_settings WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  res.json({ ok: true });
});

// --- FULL BACKUP EXPORT ---
app.get('/api/export', (req, res) => {
  const payload = {
    exportedAt: new Date().toISOString(),
    user: req.user,
    settings: getAllSettings(req.user.id),
    hour_logs: db
      .prepare('SELECT * FROM hour_logs WHERE user_id = ? ORDER BY date ASC, hour ASC')
      .all(req.user.id),
    crm_schools: db
      .prepare('SELECT * FROM crm_schools WHERE user_id = ? ORDER BY id ASC')
      .all(req.user.id),
    phone_usage: db
      .prepare('SELECT * FROM phone_usage WHERE user_id = ? ORDER BY date ASC, hour ASC')
      .all(req.user.id),
    ai_reports: db
      .prepare('SELECT * FROM ai_reports WHERE user_id = ? ORDER BY id DESC LIMIT 50')
      .all(req.user.id),
  };
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="tracker-backup-${req.user.phone}-${getLocalDateStr()}.json"`
  );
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
