import React, { useState, useEffect } from 'react';
import { Clock, BarChart3, Building2, Sparkles, Settings as SettingsIcon, Lock, Download } from 'lucide-react';
import { api, setPin } from './api.js';
import TodayTracker from './components/TodayTracker.jsx';
import ReviewDashboard from './components/ReviewDashboard.jsx';
import CrmPipeline from './components/CrmPipeline.jsx';
import AiCoach from './components/AiCoach.jsx';
import SettingsPanel from './components/SettingsPanel.jsx';

const TABS = [
  { id: 'today', label: 'Today', icon: Clock },
  { id: 'review', label: 'Review', icon: BarChart3 },
  { id: 'crm', label: '200 CRM', icon: Building2 },
  { id: 'ai', label: 'AI Coach', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [tab, setTab] = useState('today');
  const [themeBg, setThemeBg] = useState(() => localStorage.getItem('app_theme_bg') || 'white');
  const [settings, setSettings] = useState(null);
  const [pinLocked, setPinLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  async function init() {
    try {
      const h = await api.health();
      if (h.pinRequired) {
        try {
          const s = await api.getSettings();
          setSettings(s);
          setPinLocked(false);
        } catch (err) {
          if (err.status === 401) setPinLocked(true);
        }
      } else {
        const s = await api.getSettings();
        setSettings(s);
      }
    } catch {
      // ignore transient startup error
    }
  }

  useEffect(() => {
    init();
  }, []);

  async function handleUnlock(e) {
    e.preventDefault();
    const res = await api.verifyPin(pinInput);
    if (res.valid) {
      setPin(pinInput);
      setPinError('');
      setPinLocked(false);
      const s = await api.getSettings();
      setSettings(s);
    } else {
      setPinError('Incorrect PIN');
    }
  }

  if (pinLocked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <form onSubmit={handleUnlock} className="w-full max-w-xs bg-white border border-slate-200 shadow-lg rounded-2xl p-6 space-y-4 text-center">
          <Lock className="w-8 h-8 text-emerald-600 mx-auto" />
          <h1 className="font-bold text-lg text-slate-900">Enter App PIN</h1>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN"
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-center text-lg tracking-widest text-slate-900"
          />
          {pinError && <p className="text-xs text-red-600">{pinError}</p>}
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm">
            Unlock
          </button>
        </form>
      </div>
    );
  }

  const bgClass =
    themeBg === 'cream'
      ? 'bg-gradient-to-b from-amber-50/70 via-orange-50/30 to-white text-slate-900'
      : themeBg === 'sky'
        ? 'bg-gradient-to-b from-sky-50 via-indigo-50/30 to-white text-slate-900'
        : 'bg-gradient-to-b from-slate-50 via-white to-emerald-50/40 text-slate-900';

  function cycleThemeBg() {
    const order = ['white', 'cream', 'sky'];
    const next = order[(order.indexOf(themeBg) + 1) % order.length];
    localStorage.setItem('app_theme_bg', next);
    setThemeBg(next);
  }

  return (
    <div className={`min-h-[100dvh] ${bgClass} pb-28`}>
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Logo"
              className="w-9 h-9 rounded-full object-cover ring-2 ring-emerald-500 shadow-sm"
            />
            <div>
              <h1 className="font-bold text-sm leading-tight text-slate-900">
                {settings?.user_name || 'Rohit'} • 365×{settings?.daily_target_hours || 13}h
              </h1>
              <p className="text-[11px] text-emerald-600 font-semibold">
                Goal: {settings?.crm_goal_schools || 200}+ Schools CRM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={cycleThemeBg}
              title="Switch Background Theme"
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
            >
              {themeBg === 'white' ? '🎨 Light' : themeBg === 'cream' ? '🌻 Cream' : '🩵 Sky'}
            </button>
            {!(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) && (
              <a
                href="/365-Tracker.apk"
                download="365-Tracker.apk"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Get APK</span>
              </a>
            )}

            {/* Desktop Tab Switcher */}
            <nav className="hidden sm:flex items-center gap-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    active ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto px-3 sm:px-4 pt-4">
        {tab === 'today' && <TodayTracker settings={settings} />}
        {tab === 'review' && <ReviewDashboard settings={settings} />}
        {tab === 'crm' && <CrmPipeline settings={settings} />}
        {tab === 'ai' && <AiCoach settings={settings} onGoSettings={() => setTab('settings')} />}
        {tab === 'settings' && <SettingsPanel settings={settings} onUpdated={setSettings} />}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-2 flex justify-around items-center shadow-lg">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center gap-1 px-3.5 py-1.5 rounded-2xl transition ${
                active
                  ? 'text-emerald-700 bg-emerald-50 font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold tracking-tight">{t.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
