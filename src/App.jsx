import React, { useState, useEffect } from 'react';
import {
  Clock,
  BarChart3,
  Building2,
  Sparkles,
  Settings as SettingsIcon,
  Download,
  Shield,
  LogOut,
} from 'lucide-react';
import { api, getAuthToken, setAuthToken } from './api.js';
import { getNativeAppVersion, isNativeAndroid } from './native/phoneUsage.js';
import TodayTracker from './components/TodayTracker.jsx';
import ReviewDashboard from './components/ReviewDashboard.jsx';
import CrmPipeline from './components/CrmPipeline.jsx';
import AiCoach from './components/AiCoach.jsx';
import SettingsPanel from './components/SettingsPanel.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import AdminPanel from './components/AdminPanel.jsx';

const BASE_TABS = [
  { id: 'today', label: 'Today', icon: Clock },
  { id: 'review', label: 'Review', icon: BarChart3 },
  { id: 'crm', label: '200 CRM', icon: Building2 },
  { id: 'ai', label: 'AI Coach', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [tab, setTab] = useState('today');
  const [themeBg, setThemeBg] = useState(() => localStorage.getItem('app_theme_bg') || 'white');
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [settings, setSettings] = useState(null);
  const [apkUpdate, setApkUpdate] = useState(null);

  async function loadUserAndSettings() {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setCheckingAuth(false);
      return;
    }
    try {
      const [meRes, sRes] = await Promise.all([api.me(), api.getSettings()]);
      setUser(meRes.user);
      setSettings(sRes);
    } catch {
      setAuthToken('');
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }

  useEffect(() => {
    loadUserAndSettings();
    if (isNativeAndroid()) {
      Promise.all([getNativeAppVersion(), api.appVersion()])
        .then(([localVer, remoteVer]) => {
          if (localVer && remoteVer && remoteVer.versionCode > localVer.versionCode) {
            setApkUpdate(remoteVer);
          }
        })
        .catch(() => {});
    }
  }, []);

  async function handleAuthenticated(loggedInUser) {
    setUser(loggedInUser);
    try {
      const sRes = await api.getSettings();
      setSettings(sRes);
    } catch {}
  }

  function handleLogout() {
    setAuthToken('');
    setUser(null);
    setSettings(null);
    setTab('today');
  }

  function handleChangeThemeBg(next) {
    localStorage.setItem('app_theme_bg', next);
    setThemeBg(next);
  }

  if (checkingAuth) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading 365 Tracker...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const tabs =
    user.role === 'admin'
      ? [...BASE_TABS, { id: 'admin', label: 'Admin', icon: Shield }]
      : BASE_TABS;

  const bgClass =
    themeBg === 'cream'
      ? 'bg-gradient-to-b from-amber-50/70 via-orange-50/30 to-white text-slate-900'
      : themeBg === 'sky'
        ? 'bg-gradient-to-b from-sky-50 via-indigo-50/30 to-white text-slate-900'
        : 'bg-gradient-to-b from-slate-50 via-white to-emerald-50/40 text-slate-900';

  return (
    <div className={`min-h-[100dvh] ${bgClass} pb-28`}>
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <img
              src="/logo.png"
              alt="Logo"
              className="w-9 h-9 rounded-full object-cover ring-2 ring-emerald-500 shadow-sm shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-bold text-sm leading-tight text-slate-900 whitespace-nowrap">
                  {user.name}
                </h1>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-700 font-bold whitespace-nowrap">
                  365×{settings?.daily_target_hours || 13}h
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
                +91 {user.phone} {user.role === 'admin' ? '• Admin' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) && (
              <a
                href="/365-Tracker.apk"
                download="365-Tracker.apk"
                title="Download Android APK"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold whitespace-nowrap transition"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Get APK</span>
              </a>
            )}

            {/* Desktop Tab Switcher */}
            <nav className="hidden sm:flex items-center gap-1 bg-slate-100/80 p-1 rounded-2xl">
              {tabs.map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </nav>

            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-2 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 transition shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto px-3 sm:px-4 pt-4">
        {apkUpdate && (
          <div className="mb-4 bg-gradient-to-r from-indigo-50 to-emerald-50 border border-indigo-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm">
            <div>
              <p className="text-xs font-bold text-indigo-950">
                🚀 New App Update Available (v{apkUpdate.versionName})
              </p>
              <p className="text-[11px] text-slate-600">
                Tap Update to download the latest Android features.
              </p>
            </div>
            <a
              href={apkUpdate.apkUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
            >
              Update
            </a>
          </div>
        )}
        {tab === 'today' && <TodayTracker settings={settings} />}
        {tab === 'review' && <ReviewDashboard settings={settings} />}
        {tab === 'crm' && <CrmPipeline settings={settings} />}
        {tab === 'ai' && <AiCoach settings={settings} onGoSettings={() => setTab('settings')} />}
        {tab === 'settings' && (
          <SettingsPanel
            settings={settings}
            onUpdated={setSettings}
            themeBg={themeBg}
            onChangeThemeBg={handleChangeThemeBg}
          />
        )}
        {tab === 'admin' && user.role === 'admin' && <AdminPanel currentUser={user} />}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-1 py-2 flex justify-around items-center shadow-lg">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-2xl transition ${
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
