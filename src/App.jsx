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
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <form onSubmit={handleUnlock} className="w-full max-w-xs bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 text-center">
          <Lock className="w-8 h-8 text-emerald-400 mx-auto" />
          <h1 className="font-bold text-lg">Enter App PIN</h1>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN"
            className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 py-2.5 text-center text-lg tracking-widest"
          />
          {pinError && <p className="text-xs text-red-400">{pinError}</p>}
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-sm">
            Unlock
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-zinc-950 text-zinc-100 pb-28">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-zinc-950/85 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Logo"
              className="w-9 h-9 rounded-full object-cover ring-2 ring-emerald-500/50 shadow-sm"
            />
            <div>
              <h1 className="font-bold text-sm leading-tight">
                {settings?.user_name || 'Rohit'} • 365×{settings?.daily_target_hours || 13}h
              </h1>
              <p className="text-[11px] text-emerald-400 font-medium">
                Goal: {settings?.crm_goal_schools || 200}+ Schools CRM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) && (
              <a
                href="/365-Tracker.apk"
                download="365-Tracker.apk"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-semibold transition"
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
                    active ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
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
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800/90 px-2 py-2 flex justify-around items-center">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center gap-1 px-3.5 py-1.5 rounded-2xl transition ${
                active
                  ? 'text-emerald-400 bg-emerald-500/10'
                  : 'text-zinc-500 hover:text-zinc-300'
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
