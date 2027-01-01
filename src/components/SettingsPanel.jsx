import React, { useState } from 'react';
import { Save, CheckCircle2, KeyRound, Smartphone, Server, Download } from 'lucide-react';
import { api, getAuthToken, getServerUrl, setServerUrl } from '../api.js';
import { formatHour } from '../constants.js';

export default function SettingsPanel({ settings, onUpdated, themeBg = 'white', onChangeThemeBg }) {
  const [form, setForm] = useState({
    user_name: settings?.user_name || 'Rohit',
    daily_target_hours: settings?.daily_target_hours || '13',
    working_days_goal: settings?.working_days_goal || '265',
    challenge_days: settings?.challenge_days || '365',
    start_hour: settings?.start_hour || '7',
    end_hour: settings?.end_hour || '22',
    crm_goal_schools: settings?.crm_goal_schools || '200',
    sleep_start_hour: settings?.sleep_start_hour || '23',
    sleep_end_hour: settings?.sleep_end_hour || '6',
    yoga_hour: settings?.yoga_hour || '6',
    breakfast_window: settings?.breakfast_window || '08:30-09:00',
    lunch_window: settings?.lunch_window || '13:30-14:00',
    dinner_window: settings?.dinner_window || '20:30-21:00',
    gemini_api_key: settings?.gemini_api_key || '',
    gemini_model: settings?.gemini_model || 'gemini-2.5-flash',
  });
  const [serverUrlInput, setServerUrlInput] = useState(() => getServerUrl());
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setServerUrl(serverUrlInput);
    const updated = await api.updateSettings(form);
    onUpdated(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-4">
        <h2 className="font-bold text-base">Challenge & AI Settings</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-500 block mb-1">Your Name</label>
            <input
              type="text"
              value={form.user_name}
              onChange={(e) => setForm({ ...form, user_name: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Daily Target Hours (12–15h)</label>
            <input
              type="number"
              min="1"
              max="24"
              value={form.daily_target_hours}
              onChange={(e) => setForm({ ...form, daily_target_hours: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Working Days Goal (e.g. 265)</label>
            <input
              type="number"
              min="1"
              max="366"
              value={form.working_days_goal}
              onChange={(e) => setForm({ ...form, working_days_goal: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">CRM School Sales Goal</label>
            <input
              type="number"
              min="1"
              value={form.crm_goal_schools}
              onChange={(e) => setForm({ ...form, crm_goal_schools: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Active Day Start Hour</label>
            <select
              value={form.start_hour}
              onChange={(e) => setForm({ ...form, start_hour: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            >
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i}>
                  {formatHour(i)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Active Day End Hour</label>
            <select
              value={form.end_hour}
              onChange={(e) => setForm({ ...form, end_hour: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            >
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i}>
                  {formatHour(i)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3 space-y-3">
          <h3 className="text-sm font-semibold text-sky-700">
            🌙 Sleep, Yoga & Meal Routine
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-500 block mb-1">Sleep Start Hour</label>
              <select
                value={form.sleep_start_hour}
                onChange={(e) => setForm({ ...form, sleep_start_hour: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>{formatHour(i)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Wake / Sleep End</label>
              <select
                value={form.sleep_end_hour}
                onChange={(e) => setForm({ ...form, sleep_end_hour: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>{formatHour(i)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Yoga / Exercise Hour</label>
              <select
                value={form.yoga_hour}
                onChange={(e) => setForm({ ...form, yoga_hour: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>{formatHour(i)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Breakfast (HH:MM-HH:MM)</label>
              <input
                type="text"
                value={form.breakfast_window}
                onChange={(e) => setForm({ ...form, breakfast_window: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Lunch (HH:MM-HH:MM)</label>
              <input
                type="text"
                value={form.lunch_window}
                onChange={(e) => setForm({ ...form, lunch_window: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Dinner (HH:MM-HH:MM)</label>
              <input
                type="text"
                value={form.dinner_window}
                onChange={(e) => setForm({ ...form, dinner_window: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-1.5 text-violet-700">
            <KeyRound className="w-4 h-4" />
            Gemini AI Connection
          </h3>
          <div>
            <label className="text-xs text-slate-500 block mb-1">
              Gemini API Key (from Google AI Studio)
            </label>
            <input
              type="password"
              placeholder="AIza..."
              value={form.gemini_api_key}
              onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Gemini Model</label>
            <select
              value={form.gemini_model}
              onChange={(e) => setForm({ ...form, gemini_model: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            >
              <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast & Free-tier friendly)</option>
              <option value="gemini-2.5-pro">Gemini 2.5 Pro (Deepest Strategic Coaching)</option>
            </select>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3 space-y-2">
          <h3 className="text-sm font-semibold text-slate-800">
            🎨 App Theme
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'white', label: '🎨 Clean White' },
              { id: 'cream', label: '🌻 Warm Cream' },
              { id: 'sky', label: '🩵 Sky Blue' },
            ].map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => onChangeThemeBg && onChangeThemeBg(t.id)}
                className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition ${
                  themeBg === t.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3 space-y-2">
          <h3 className="text-sm font-semibold flex items-center gap-1.5 text-emerald-700">
            <Server className="w-4 h-4" />
            Android App Server / VPS URL
          </h3>
          <input
            type="url"
            placeholder="Auto: https://365.paldigital.in (leave blank)"
            value={serverUrlInput}
            onChange={(e) => setServerUrlInput(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
          <p className="text-[11px] text-slate-500">
            Already auto-connected to <strong>https://365.paldigital.in</strong> inside the Android APK. Leave blank unless moving to another server.
          </p>
        </div>

        <button
          type="submit"
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-white font-bold text-sm"
        >
          {saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          {saved ? 'Settings Saved!' : 'Save Settings'}
        </button>
      </form>

      <div className="bg-gradient-to-r from-emerald-50 via-white to-teal-50 border border-emerald-300 shadow-sm rounded-2xl p-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-xs text-emerald-800 flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-emerald-600" />
            Download Android App (.apk)
          </h3>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Install the native Android app connected to 365.paldigital.in.
          </p>
        </div>
        <a
          href={`${getServerUrl()}/365-Tracker.apk`}
          download="365-Tracker.apk"
          className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
        >
          <Download className="w-3.5 h-3.5" />
          Download
        </a>
      </div>

      <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-xs text-slate-800">Data Backup (JSON)</h3>
          <p className="text-[11px] text-slate-500">
            Download all hourly logs, CRM schools, and AI reports.
          </p>
        </div>
        <a
          href={`${getServerUrl()}/api/export?token=${encodeURIComponent(getAuthToken())}`}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-900 border border-slate-300"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" />
          Export
        </a>
      </div>

      <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-2 text-xs text-slate-500">
        <h3 className="font-semibold text-slate-800 flex items-center gap-1.5">
          <Smartphone className="w-4 h-4 text-emerald-600" />
          Connect Android App Usage (MacroDroid Webhook)
        </h3>
        <p>
          To automatically log which Android apps you used each hour, install <strong>MacroDroid</strong> on your phone and send an HTTP POST every hour to:
        </p>
        <code className="block bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-[11px] text-emerald-700 overflow-x-auto">
          {typeof window !== 'undefined' ? window.location.origin : 'https://your-vps-domain'}/api/phone-usage
        </code>
        <pre className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-700 overflow-x-auto">
{`{
  "app_name": "WhatsApp Business",
  "minutes": 25
}`}
        </pre>
      </div>

      <div className="bg-gradient-to-r from-emerald-50 via-white to-teal-50 border border-emerald-300 shadow-sm rounded-2xl p-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-xs text-emerald-800 flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-emerald-600" />
            Download Android App (.apk)
          </h3>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Install the native Android app connected to 365.paldigital.in.
          </p>
        </div>
        <a
          href={`${getServerUrl()}/365-Tracker.apk`}
          download="365-Tracker.apk"
          className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
        >
          <Download className="w-3.5 h-3.5" />
          Download
        </a>
      </div>

      <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-xs text-slate-800">Data Backup (JSON)</h3>
          <p className="text-[11px] text-slate-500">
            Download all hourly logs, CRM schools, and AI reports.
          </p>
        </div>
        <a
          href={`${getServerUrl()}/api/export?token=${encodeURIComponent(getAuthToken())}`}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-900 border border-slate-300"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" />
          Export
        </a>
      </div>

      <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-2 text-xs text-slate-500">
        <h3 className="font-semibold text-slate-800 flex items-center gap-1.5">
          <Smartphone className="w-4 h-4 text-emerald-600" />
          Install on Android Phone
        </h3>
        <p>
          Open this app in <strong>Chrome on Android</strong>, tap the <strong>⋮ menu</strong>, and select{' '}
          <strong>"Add to Home screen"</strong> or <strong>"Install app"</strong>. It will run full-screen like a native Android app!
        </p>
      </div>
    </div>
  );
}
