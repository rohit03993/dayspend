import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Trash2,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Sparkles,
  X,
  Mic,
  MicOff,
  AlertTriangle,
  Zap,
  CopyCheck,
  Moon,
  Utensils,
  Smartphone,
  Play,
  Square,
  Share2,
  RefreshCw,
} from 'lucide-react';
import {
  isNativeAndroid,
  hasUsagePermission,
  requestUsagePermission,
  openAppInfo,
  getInstalledApps,
  getTodayHourlyUsage,
} from '../native/phoneUsage.js';
import { api } from '../api.js';
import {
  CATEGORIES,
  QUICK_TEMPLATES,
  formatHour,
  formatHourShort,
  getTodayStr,
  shiftDate,
} from '../constants.js';
import { useVoiceInput } from '../hooks/useVoiceInput.js';

function parseWindow(winStr) {
  if (!winStr || !winStr.includes('-')) return null;
  const [s, e] = winStr.split('-').map((p) => p.trim());
  const [sh, sm] = s.split(':').map(Number);
  const [eh, em] = e.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return null;
  return { startMin: sh * 60 + sm, endMin: eh * 60 + em, label: `${s}–${e}`, startHour: sh };
}

function isRoutineSleepHour(h, sleepStart, sleepEnd) {
  if (sleepStart > sleepEnd) {
    return h >= sleepStart || h < sleepEnd;
  }
  return h >= sleepStart && h < sleepEnd;
}

function findPendingRanges(logs, rangeStart, rangeEnd, skipHoursSet) {
  const loggedSet = new Set(logs.map((l) => l.hour));
  const ranges = [];
  let currentStart = null;

  for (let h = rangeStart; h <= rangeEnd; h++) {
    const shouldSkip = loggedSet.has(h) || (skipHoursSet && skipHoursSet.has(h));
    if (!shouldSkip) {
      if (currentStart === null) currentStart = h;
    } else if (currentStart !== null) {
      ranges.push({ start: currentStart, end: h - 1, span: h - currentStart });
      currentStart = null;
    }
  }
  if (currentStart !== null) {
    ranges.push({ start: currentStart, end: rangeEnd, span: rangeEnd - currentStart + 1 });
  }
  return ranges;
}

export default function TodayTracker({ settings }) {
  const [date, setDate] = useState(getTodayStr());
  const [logs, setLogs] = useState([]);
  const [phoneUsage, setPhoneUsage] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAllHours, setShowAllHours] = useState(false);
  const [hourlyPing, setHourlyPing] = useState(() => localStorage.getItem('hourly_ping') === '1');
  const [now, setNow] = useState(() => new Date());

  // Smart post-save clubbing suggestion
  const [lastSavedTask, setLastSavedTask] = useState(null);
  const [pendingSuggestion, setPendingSuggestion] = useState(null);

  // Live 60-min Focus Sprint Timer
  const [sprintRunning, setSprintRunning] = useState(false);
  const [sprintSecondsLeft, setSprintSecondsLeft] = useState(60 * 60);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Android Phone Usage & Installed Apps
  const [usageGranted, setUsageGranted] = useState(false);
  const [syncingPhone, setSyncingPhone] = useState(false);
  const [appsModalOpen, setAppsModalOpen] = useState(false);
  const [installedApps, setInstalledApps] = useState([]);

  // Modal / Drawer state
  const [modalOpen, setModalOpen] = useState(false);
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(9);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('CRM Sales');
  const [focusScore, setFocusScore] = useState(4);
  const [notes, setNotes] = useState('');
  const [schoolsContacted, setSchoolsContacted] = useState(0);
  const [schoolsClosed, setSchoolsClosed] = useState(0);
  const [saving, setSaving] = useState(false);

  const targetHours = Number(settings?.daily_target_hours) || 13;
  const dayStart = showAllHours ? 0 : Number(settings?.start_hour ?? 7);
  const dayEnd = showAllHours ? 23 : Number(settings?.end_hour ?? 22);
  const sleepStart = Number(settings?.sleep_start_hour ?? 23);
  const sleepEnd = Number(settings?.sleep_end_hour ?? 6);
  const yogaHour = Number(settings?.yoga_hour ?? 6);

  const mealWindows = useMemo(() => {
    const list = [];
    const b = parseWindow(settings?.breakfast_window || '08:30-09:00');
    const l = parseWindow(settings?.lunch_window || '13:30-14:00');
    const d = parseWindow(settings?.dinner_window || '20:30-21:00');
    if (b) list.push({ ...b, name: 'Breakfast', icon: '🍳' });
    if (l) list.push({ ...l, name: 'Lunch', icon: '🍽️' });
    if (d) list.push({ ...d, name: 'Dinner', icon: '🍲' });
    return list;
  }, [settings]);

  const todayStr = getTodayStr();
  const tomorrowStr = shiftDate(todayStr, 1);
  const isToday = date === todayStr;
  const isTomorrow = date === tomorrowStr;
  const isFutureDate = date > todayStr;
  const daysOld = Math.floor((Date.parse(`${todayStr}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
  const isLockedPast = daysOld > 3;
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();
  const minutesLeft = 60 - currentMinute;
  const isLateNight = isToday && (currentHour > 22 || (currentHour === 22 && currentMinute >= 30));

  // Voice input for Modal Title
  const titleVoice = useVoiceInput({
    lang: 'en-IN',
    onTranscript: useCallback((text) => {
      setTitle(text);
    }, []),
  });

  // Voice input for Modal Notes
  const notesVoice = useVoiceInput({
    lang: 'en-IN',
    onTranscript: useCallback((text) => {
      setNotes(text);
    }, []),
  });

  const pendingRangesRef = React.useRef([]);

  // Quick Voice Log from Hero Card
  const heroVoice = useVoiceInput({
    lang: 'en-IN',
    onTranscript: useCallback(
      (text, isFinal) => {
        setTitle(text);
        if (isFinal) {
          const ranges = pendingRangesRef.current;
          const latestRange = ranges[ranges.length - 1];
          if (latestRange) {
            setStartHour(latestRange.start);
            setEndHour(latestRange.end);
          } else {
            setStartHour(currentHour);
            setEndHour(currentHour);
          }
          setModalOpen(true);
        }
      },
      [currentHour]
    ),
  });

  async function loadDay(targetDate) {
    setLoading(true);
    try {
      const [logsData, usageData] = await Promise.all([
        api.getLogs(targetDate),
        api.getPhoneUsage(targetDate),
      ]);
      setLogs(logsData.logs || []);
      setPhoneUsage(usageData.usage || []);
      setPendingSuggestion(null);
    } finally {
      setLoading(false);
    }
  }

  async function syncAndroidUsage() {
    if (!isNativeAndroid()) return;
    setSyncingPhone(true);
    try {
      const granted = await hasUsagePermission();
      setUsageGranted(granted);
      if (!granted) return;
      const res = await getTodayHourlyUsage();
      if (res?.items?.length > 0) {
        const saved = await api.addPhoneUsage({ items: res.items, replacePhoneDay: true });
        setPhoneUsage(saved.usage || []);
      }
    } catch {
      // ignore transient sync error
    } finally {
      setSyncingPhone(false);
    }
  }

  async function openInstalledAppsModal() {
    setAppsModalOpen(true);
    if (isNativeAndroid() && installedApps.length === 0) {
      try {
        const res = await getInstalledApps();
        setInstalledApps(res.apps || []);
      } catch {}
    }
  }

  useEffect(() => {
    loadDay(date);
    if (date === getTodayStr()) {
      syncAndroidUsage();
    }
  }, [date]);

  // Auto-recheck Usage Access when user returns from Android Settings
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        syncAndroidUsage();
      }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', syncAndroidUsage);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', syncAndroidUsage);
    };
  }, []);

  useEffect(() => {
    if (!sprintRunning) return;
    const t = setInterval(() => {
      setSprintSecondsLeft((prev) => {
        if (prev <= 1) {
          setSprintRunning(false);
          openModalForSlot(currentHour, currentHour);
          return 60 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [sprintRunning, currentHour]);

  function handleShareSummary() {
    const contacted = logs.reduce((a, b) => a + (b.schools_contacted || 0), 0);
    const closed = logs.reduce((a, b) => a + (b.schools_closed || 0), 0);
    const avgF = logs.length
      ? (logs.reduce((a, b) => a + (b.focus_score || 0), 0) / logs.length).toFixed(1)
      : '0';
    const text = `📊 *${date} Daily Scorecard*\n⏱️ Hours: ${totalLogged}h / ${targetHours}h (${pct}%)\n⭐ Avg Focus: ${avgF}/5\n📞 Schools Contacted: ${contacted}\n🏆 Schools Closed: ${closed}`;
    if (navigator.share) {
      navigator.share({ title: `${date} Scorecard`, text }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    }
  }

  useEffect(() => {
    const interval = setInterval(() => {
      const d = new Date();
      setNow(d);
      if (hourlyPing && d.getMinutes() === 0 && d.getSeconds() < 2) {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('⏰ Hour Complete — Log Your Work!', {
            body: 'Tap to record or club your pending hours.',
            icon: '/icon.svg',
          });
        }
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [hourlyPing]);

  async function togglePing() {
    const isNative = typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.();
    if (!hourlyPing) {
      if (isNative) {
        try {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          const perm = await LocalNotifications.requestPermissions();
          if (perm.display === 'granted') {
            await LocalNotifications.createChannel({
              id: 'hourly-reminders',
              name: 'Hourly & Meal Reminders',
              description: 'Alerts every hour and at Breakfast, Lunch, and Dinner',
              importance: 5,
              visibility: 1,
              vibration: true,
            });
            const pending = await LocalNotifications.getPending();
            if (pending.notifications.length > 0) {
              await LocalNotifications.cancel(pending);
            }
            const schedules = [
              {
                id: 999,
                channelId: 'hourly-reminders',
                title: '🔔 Hourly & Meal Reminders Active!',
                body: 'You will get a sound + alert every hour and at meal times.',
                schedule: { at: new Date(Date.now() + 2000) },
              },
            ];
            for (let h = dayStart; h <= dayEnd; h++) {
              schedules.push({
                id: 100 + h,
                channelId: 'hourly-reminders',
                title: '⏰ Hour Complete — Log Your Work!',
                body: `Record or club what you accomplished (${formatHour(h)}).`,
                schedule: { on: { hour: h, minute: 0 }, repeats: true, allowWhileIdle: true },
              });
            }
            mealWindows.forEach((m, idx) => {
              const mh = Math.floor(m.startMin / 60);
              const mm = m.startMin % 60;
              schedules.push({
                id: 200 + idx,
                channelId: 'hourly-reminders',
                title: `${m.icon} ${m.name} Time (${m.label})`,
                body: 'Step away, eat well, and recharge for your next sprint.',
                schedule: { on: { hour: mh, minute: mm }, repeats: true, allowWhileIdle: true },
              });
            });
            await LocalNotifications.schedule({ notifications: schedules });
          }
        } catch {}
      } else if ('Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      localStorage.setItem('hourly_ping', '1');
      setHourlyPing(true);
    } else {
      if (isNative) {
        try {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          const pending = await LocalNotifications.getPending();
          if (pending.notifications.length > 0) {
            await LocalNotifications.cancel(pending);
          }
        } catch {}
      }
      localStorage.setItem('hourly_ping', '0');
      setHourlyPing(false);
    }
  }

  const logByHour = useMemo(() => {
    const map = new Map();
    for (const l of logs) map.set(l.hour, l);
    return map;
  }, [logs]);

  const usageByHour = useMemo(() => {
    const map = new Map();
    for (const u of phoneUsage) {
      if (!map.has(u.hour)) map.set(u.hour, []);
      map.get(u.hour).push(u);
    }
    return map;
  }, [phoneUsage]);

  const phoneTotals = useMemo(() => {
    const phoneMap = new Map();
    const pcMap = new Map();
    let phoneMins = 0;
    let pcMins = 0;
    for (const u of phoneUsage) {
      const m = u.minutes || 0;
      if (u.app_name?.startsWith('PC:')) {
        pcMins += m;
        const cleanName = u.app_name.replace(/^PC:\s*/, '');
        pcMap.set(cleanName, (pcMap.get(cleanName) || 0) + m);
      } else {
        phoneMins += m;
        phoneMap.set(u.app_name, (phoneMap.get(u.app_name) || 0) + m);
      }
    }
    const phoneApps = Array.from(phoneMap.entries())
      .map(([app_name, minutes]) => ({ app_name, minutes }))
      .sort((a, b) => b.minutes - a.minutes);
    const pcApps = Array.from(pcMap.entries())
      .map(([app_name, minutes]) => ({ app_name, minutes }))
      .sort((a, b) => b.minutes - a.minutes);
    return {
      totalMins: phoneMins + pcMins,
      phoneMins,
      pcMins,
      apps: phoneApps,
      pcApps,
    };
  }, [phoneUsage]);

  const skipRoutineHours = useMemo(() => {
    const set = new Set();
    for (let h = 0; h < 24; h++) {
      if (isRoutineSleepHour(h, sleepStart, sleepEnd) || h === yogaHour) {
        set.add(h);
      }
    }
    return set;
  }, [sleepStart, sleepEnd, yogaHour]);

  const activeHoursList = useMemo(() => {
    const list = [];
    for (let h = dayStart; h <= dayEnd; h++) {
      if (!showAllHours && isRoutineSleepHour(h, sleepStart, sleepEnd)) continue;
      list.push(h);
    }
    return list;
  }, [dayStart, dayEnd, showAllHours, sleepStart, sleepEnd]);

  // Active meal window nudge (if current time is within meal window or 10m before)
  const activeMeal = useMemo(() => {
    if (!isToday) return null;
    const nowMins = currentHour * 60 + currentMinute;
    return mealWindows.find(
      (m) => nowMins >= m.startMin - 10 && nowMins <= m.endMin
    ) || null;
  }, [isToday, currentHour, currentMinute, mealWindows]);

  // Active sleep/yoga notice
  const isSleepOrYogaNow = useMemo(() => {
    if (!isToday) return null;
    if (currentHour === yogaHour) return { label: 'Yoga & Exercise Time', icon: '🧘' };
    if (isRoutineSleepHour(currentHour, sleepStart, sleepEnd)) {
      return { label: 'Sleep & Recovery Window (11 PM – 7 AM)', icon: '🌙' };
    }
    return null;
  }, [isToday, currentHour, yogaHour, sleepStart, sleepEnd]);

  // Pending unlogged hours up to current hour (excluding sleep/yoga)
  const pendingCheckEnd = isToday ? Math.min(dayEnd, currentHour) : dayEnd;
  const pendingRanges = useMemo(() => {
    if (pendingCheckEnd < dayStart) return [];
    return findPendingRanges(logs, dayStart, pendingCheckEnd, skipRoutineHours);
  }, [logs, dayStart, pendingCheckEnd, skipRoutineHours]);
  pendingRangesRef.current = pendingRanges;

  const totalPendingHours = useMemo(
    () => pendingRanges.reduce((acc, r) => acc + r.span, 0),
    [pendingRanges]
  );

  const latestPendingRange = pendingRanges[pendingRanges.length - 1] || null;

  // Build timeline items: group consecutive hours sharing the same block_id
  const timelineItems = useMemo(() => {
    const items = [];
    const seenBlocks = new Set();
    for (let h = dayStart; h <= dayEnd; h++) {
      const entry = logByHour.get(h);
      if (entry && entry.block_id) {
        if (seenBlocks.has(entry.block_id)) continue;
        seenBlocks.add(entry.block_id);
        const blockHours = logs
          .filter((l) => l.block_id === entry.block_id)
          .sort((a, b) => a.hour - b.hour);
        const sH = blockHours[0].hour;
        const eH = blockHours[blockHours.length - 1].hour;
        const totalContacted = blockHours.reduce((a, b) => a + (b.schools_contacted || 0), 0);
        const totalClosed = blockHours.reduce((a, b) => a + (b.schools_closed || 0), 0);
        items.push({
          type: 'block',
          startHour: sH,
          endHour: eH,
          span: blockHours.length,
          entry: { ...entry, schools_contacted: totalContacted, schools_closed: totalClosed },
        });
      } else if (entry) {
        items.push({ type: 'single', startHour: h, endHour: h, span: 1, entry });
      } else {
        items.push({ type: 'empty', startHour: h, endHour: h, span: 1, entry: null });
      }
    }
    return items;
  }, [logByHour, logs, dayStart, dayEnd]);

  const totalLogged = logs.length;
  const pct = Math.min(100, Math.round((totalLogged / targetHours) * 100));

  const paceInfo = useMemo(() => {
    if (!isToday) return null;
    const elapsedActive = activeHoursList.filter((h) => h <= currentHour).length;
    const expectedByNow = Math.min(
      targetHours,
      Math.round((elapsedActive / Math.max(1, activeHoursList.length)) * targetHours)
    );
    const diff = totalLogged - expectedByNow;
    if (totalLogged >= targetHours) {
      return { label: '🏆 Target Hit!', cls: 'bg-emerald-500/20 text-emerald-700 border-emerald-500/40' };
    }
    if (diff >= 1) {
      return { label: `⚡ +${diff}h Ahead`, cls: 'bg-cyan-500/20 text-sky-700 border-cyan-500/40' };
    }
    if (diff === 0) {
      return { label: '🔥 On Pace', cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30' };
    }
    return { label: `⏱️ ${Math.abs(diff)}h Behind Pace`, cls: 'bg-amber-500/15 text-amber-700 border-amber-500/30' };
  }, [isToday, activeHoursList, currentHour, targetHours, totalLogged]);

  function openModalForSlot(sH, eH = sH, existing = null) {
    if (isLockedPast) return;
    setStartHour(sH);
    setEndHour(eH);
    if (existing) {
      setTitle(existing.title);
      setCategory(existing.category);
      setFocusScore(existing.focus_score || 4);
      setNotes(existing.notes || '');
      setSchoolsContacted(existing.schools_contacted || 0);
      setSchoolsClosed(existing.schools_closed || 0);
    } else {
      setTitle('');
      setCategory('CRM Sales');
      setFocusScore(4);
      setNotes('');
      setSchoolsContacted(0);
      setSchoolsClosed(0);
    }
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        date,
        startHour,
        endHour,
        title: title.trim(),
        category,
        focus_score: focusScore,
        notes,
        schools_contacted: schoolsContacted,
        schools_closed: schoolsClosed,
      };
      const res = await api.saveLog(payload);
      const updatedLogs = res.logs || [];
      setLogs(updatedLogs);
      setLastSavedTask(payload);
      setModalOpen(false);

      // Smart check: are there still pending unlogged hours before currentHour?
      const checkUntil = isToday ? Math.min(dayEnd, currentHour) : dayEnd;
      const remaining = findPendingRanges(updatedLogs, dayStart, checkUntil, skipRoutineHours);
      if (remaining.length > 0) {
        // Prefer the largest or most recent pending gap
        const bestGap = remaining.reduce((a, b) => (b.span >= a.span ? b : a), remaining[0]);
        setPendingSuggestion(bestGap);
      } else {
        setPendingSuggestion(null);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleClubWithLastTask(gap) {
    if (!lastSavedTask || !gap) return;
    setSaving(true);
    try {
      const res = await api.saveLog({
        date,
        startHour: gap.start,
        endHour: gap.end,
        title: lastSavedTask.title,
        category: lastSavedTask.category,
        focus_score: lastSavedTask.focus_score,
        notes: lastSavedTask.notes,
        schools_contacted: 0,
        schools_closed: 0,
      });
      setLogs(res.logs || []);
      setPendingSuggestion(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    const res = await api.deleteLog(date, item.startHour, item.entry?.block_id);
    setLogs(res.logs || []);
    setModalOpen(false);
  }

  function getCategoryStyle(catName) {
    return CATEGORIES.find((c) => c.name === catName) || CATEGORIES[0];
  }

  const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-4">
      {/* Top Date & Live Clock Bar */}
      <div className="flex items-center justify-between gap-2 bg-white shadow-sm border border-slate-200 rounded-2xl p-3">
        <button
          onClick={() => setDate(shiftDate(date, -1))}
          className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 transition"
          aria-label="Previous day"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center">
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="bg-transparent text-center font-bold text-base text-slate-900 focus:outline-none cursor-pointer"
          />
          <span className="text-xs text-slate-500 flex items-center gap-1.5">
            {isToday ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Live {timeFormatted} • {minutesLeft}m left in hour</span>
              </>
            ) : isTomorrow ? (
              <span className="text-violet-600 font-semibold">✨ Tomorrow&apos;s Planner</span>
            ) : isFutureDate ? (
              <span className="text-violet-600 font-semibold">📅 Future Planner</span>
            ) : (
              'Viewing Past Day'
            )}
          </span>
        </div>

        <button
          onClick={() => setDate(shiftDate(date, 1))}
          className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 transition"
          aria-label="Next day"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* 3-Day (72h) Past Edit Lock Banner */}
      {isLockedPast && (
        <div className="bg-slate-100 border border-slate-300 rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs text-slate-700">
          <span>
            🔒 <strong>Read-Only Mode:</strong> Past data is locked after 3 days (72h deadline).
          </span>
        </div>
      )}

      {/* Meal Time Nudge */}
      {activeMeal && (
        <div className="bg-gradient-to-r from-sky-50 via-white to-cyan-50 border border-sky-300 shadow-sm rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{activeMeal.icon}</span>
            <div>
              <p className="text-xs font-bold text-sky-700 uppercase tracking-wider">
                {activeMeal.name} Window ({activeMeal.label})
              </p>
              <p className="text-xs text-slate-700">
                Time to step away, eat well, and recharge for your next sprint.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setStartHour(currentHour);
              setEndHour(currentHour);
              setTitle(`${activeMeal.name} Break`);
              setCategory('Break / Rest');
              setFocusScore(4);
              setModalOpen(true);
            }}
            className="shrink-0 px-3 py-2 rounded-xl bg-cyan-500 text-white font-bold text-xs"
          >
            Log Break
          </button>
        </div>
      )}

      {/* Late-Night Smart "Plan Tomorrow" Prompt (after 10:30 PM) */}
      {isLateNight && (
        <div className="bg-gradient-to-br from-violet-50 via-white to-indigo-50 border border-violet-200 shadow-sm rounded-2xl p-4 space-y-3 shadow-lg shadow-violet-950/20">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-700 text-[11px] font-bold">
                🌙 Wind-Down Time ({timeFormatted})
              </span>
              <h2 className="text-base font-bold text-slate-900">
                Ready to plan tomorrow ({tomorrowStr})?
              </h2>
              <p className="text-xs text-slate-500">
                Block your morning calls, CRM demos, and deep dev hours now—they&apos;ll be waiting for you tomorrow morning.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setDate(tomorrowStr)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs active:scale-95 transition"
            >
              <Sparkles className="w-4 h-4" />
              Open Tomorrow&apos;s Planner
            </button>
          </div>
        </div>
      )}

      {/* Sleep / Yoga Window Notice */}
      {isSleepOrYogaNow && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs text-indigo-800">
            <Moon className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>
              <strong>{isSleepOrYogaNow.icon} {isSleepOrYogaNow.label}</strong> — Routine hours are excluded from pending work alerts.
            </span>
          </div>
        </div>
      )}

      {/* Smart Time-Aware Prompt Card */}
      {isToday && latestPendingRange && (
        <div className="bg-gradient-to-br from-amber-50 via-white to-orange-50 border border-amber-300 shadow-sm rounded-2xl p-4 space-y-3 shadow-lg shadow-amber-950/10">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 text-[11px] font-bold">
                  <Zap className="w-3 h-3" />
                  {totalPendingHours}h Pending Today
                </span>
                <span className="text-xs text-slate-500">
                  {formatHourShort(latestPendingRange.start)} – {formatHourShort(latestPendingRange.end + 1)}
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                What did you do from {formatHour(latestPendingRange.start)} to{' '}
                {latestPendingRange.end === currentHour ? 'Now' : formatHour(latestPendingRange.end + 1)}?
              </h2>
              <p className="text-xs text-slate-500">
                Tap the mic to speak in English or club all {latestPendingRange.span} pending hour
                {latestPendingRange.span > 1 ? 's' : ''} at once.
              </p>
            </div>

            <button
              type="button"
              onClick={heroVoice.start}
              title="Voice Log in English"
              className={`shrink-0 p-3 rounded-2xl border transition active:scale-95 ${
                heroVoice.listening
                  ? 'bg-red-500 border-red-400 text-white animate-pulse'
                  : 'bg-slate-100 border-slate-300 text-emerald-600 hover:bg-slate-200'
              }`}
            >
              {heroVoice.listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
          </div>

          {heroVoice.listening && (
            <div className="text-xs text-red-700 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
              Listening in English... Speak what you worked on (e.g., "Called 20 schools and did 2 CRM demos")
            </div>
          )}
          {heroVoice.error && (
            <div className="text-xs text-amber-700 bg-amber-500/10 rounded-xl px-3 py-2">
              {heroVoice.error}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => openModalForSlot(latestPendingRange.start, latestPendingRange.end)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-white font-bold text-xs active:scale-95 transition"
            >
              <Layers className="w-4 h-4" />
              {latestPendingRange.span > 1
                ? `Club ${latestPendingRange.span}h (${formatHourShort(latestPendingRange.start)}–${formatHourShort(latestPendingRange.end + 1)})`
                : `Log ${formatHour(latestPendingRange.start)}`}
            </button>
            <button
              onClick={() => openModalForSlot(currentHour, currentHour)}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs transition"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              Just This Hour ({formatHourShort(currentHour)})
            </button>
          </div>
        </div>
      )}

      {/* Post-Save Smart Pending-Hours Clubbing Prompt */}
      {pendingSuggestion && (
        <div className="bg-emerald-50 border border-emerald-300 shadow-sm rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-emerald-700">
                  Smart Check: {pendingSuggestion.span} pending hour{pendingSuggestion.span > 1 ? 's' : ''} still unlogged (
                  {formatHourShort(pendingSuggestion.start)} – {formatHourShort(pendingSuggestion.end + 1)})
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Want to club those {pendingSuggestion.span} hours now?
                </p>
              </div>
            </div>
            <button
              onClick={() => setPendingSuggestion(null)}
              className="p-1 text-slate-500 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                openModalForSlot(pendingSuggestion.start, pendingSuggestion.end);
                setPendingSuggestion(null);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs"
            >
              <Layers className="w-3.5 h-3.5" />
              Club {formatHourShort(pendingSuggestion.start)}–{formatHourShort(pendingSuggestion.end + 1)}
            </button>
            {lastSavedTask && (
              <button
                onClick={() => handleClubWithLastTask(pendingSuggestion)}
                disabled={saving}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs border border-slate-300"
              >
                <CopyCheck className="w-3.5 h-3.5 text-emerald-600" />
                Same as "{lastSavedTask.title.slice(0, 22)}{lastSavedTask.title.length > 22 ? '…' : ''}"
              </button>
            )}
          </div>
        </div>
      )}

      {/* Daily Progress Card */}
      <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              {isFutureDate ? 'Planned Hours' : 'Daily Target Progress'}
            </p>
            <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
              <span className="text-2xl font-extrabold text-slate-900">{totalLogged}h</span>
              <span className="text-xs text-slate-500">/ {targetHours}h goal ({pct}%)</span>
              {paceInfo && (
                <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${paceInfo.cls}`}>
                  {paceInfo.label}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={togglePing}
              title="Hourly Reminder"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition ${
                hourlyPing
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
            >
              {hourlyPing ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{hourlyPing ? 'Ping On' : 'Ping Off'}</span>
            </button>
            <button
              onClick={() => {
                const firstActive = activeHoursList[0] ?? dayStart;
                const lastActive = activeHoursList[activeHoursList.length - 1] ?? dayEnd;
                const clampedEnd = isToday
                  ? Math.min(lastActive, Math.max(firstActive, currentHour))
                  : Math.min(lastActive, firstActive + 2);
                const clampedStart = Math.max(firstActive, clampedEnd - 2);
                openModalForSlot(clampedStart, clampedEnd);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-white font-bold text-xs active:scale-95 transition"
            >
              <Layers className="w-4 h-4" />
              {isFutureDate ? 'Plan & Club' : 'Club Hours'}
            </button>
          </div>
        </div>

        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              pct >= 100 ? 'bg-emerald-400' : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (sprintRunning) {
                  setSprintRunning(false);
                } else {
                  setSprintSecondsLeft(60 * 60);
                  setSprintRunning(true);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold border transition ${
                sprintRunning
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              {sprintRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {sprintRunning
                ? `Sprint ${Math.floor(sprintSecondsLeft / 60)}:${String(sprintSecondsLeft % 60).padStart(2, '0')}`
                : 'Start 1h Sprint'}
            </button>

            <button
              onClick={handleShareSummary}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
            >
              <Share2 className="w-3 h-3 text-emerald-600" />
              {copiedSummary ? 'Copied!' : 'Share Day'}
            </button>
          </div>

          <button
            onClick={() => setShowAllHours((v) => !v)}
            className="text-emerald-600 hover:underline font-medium"
          >
            {showAllHours ? 'Active Window' : 'Full 24h'}
          </button>
        </div>
      </div>

      {/* Digital Presence Card (Phone + Desktop PC) */}
      {(isNativeAndroid() || phoneTotals.totalMins > 0) && (
        <div className="bg-gradient-to-r from-sky-50 via-white to-indigo-50 border border-sky-200 shadow-sm rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${
                phoneTotals.phoneMins > 0
                  ? 'bg-sky-100/80 border-sky-300 text-sky-900'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}>
                <Smartphone className="w-3.5 h-3.5 text-sky-600" />
                Phone: {Math.floor(phoneTotals.phoneMins / 60)}h {phoneTotals.phoneMins % 60}m
                {phoneTotals.phoneMins > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </span>

              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${
                phoneTotals.pcMins > 0
                  ? 'bg-indigo-100/80 border-indigo-300 text-indigo-900'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}>
                💻 PC: {Math.floor(phoneTotals.pcMins / 60)}h {phoneTotals.pcMins % 60}m
                {phoneTotals.pcMins > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isNativeAndroid() && !usageGranted ? (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={openAppInfo}
                    title="On Android 13+, tap ⋮ -> Allow restricted settings first"
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-sky-200 text-sky-700 font-semibold text-xs"
                  >
                    App Info
                  </button>
                  <button
                    onClick={requestUsagePermission}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
                  >
                    Grant Access
                  </button>
                </div>
              ) : (
                <>
                  {isNativeAndroid() && (
                    <button
                      onClick={syncAndroidUsage}
                      disabled={syncingPhone}
                      className="p-2 rounded-xl bg-white border border-sky-200 text-sky-700 hover:bg-sky-50"
                      title="Sync Phone Usage"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingPhone ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                  <button
                    onClick={openInstalledAppsModal}
                    className="px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-sky-700 font-semibold text-xs hover:bg-sky-50"
                  >
                    All Apps
                  </button>
                </>
              )}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 truncate">
            {phoneTotals.pcApps.length > 0 && (
              <span className="text-indigo-700 font-medium">
                💻 {phoneTotals.pcApps.slice(0, 3).map((a) => `${a.app_name} (${a.minutes}m)`).join(' • ')}
                {phoneTotals.apps.length > 0 ? '  |  ' : ''}
              </span>
            )}
            {phoneTotals.apps.length > 0 && (
              <span>
                📱 {phoneTotals.apps.slice(0, 3).map((a) => `${a.app_name} (${a.minutes}m)`).join(' • ')}
              </span>
            )}
            {phoneTotals.pcApps.length === 0 && phoneTotals.apps.length === 0 &&
              'Waiting for Phone / PC sync...'}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {loading ? (
          <div className="text-center py-10 text-slate-400 text-sm">Loading schedule...</div>
        ) : (
          timelineItems.map((item) => {
            const isCurrent = isToday && currentHour >= item.startHour && currentHour <= item.endHour;
            const isPast = isToday && item.endHour < currentHour;
            const isFuture = isToday && item.startHour > currentHour;
            const isSleep = isRoutineSleepHour(item.startHour, sleepStart, sleepEnd);
            const isYoga = item.startHour === yogaHour;
            const mealTag = mealWindows.find((m) => m.startHour === item.startHour);
            const hourApps = [];
            for (let h = item.startHour; h <= item.endHour; h++) {
              const apps = usageByHour.get(h);
              if (apps) hourApps.push(...apps);
            }

            if (item.type === 'empty') {
              return (
                <button
                  key={item.startHour}
                  onClick={() => openModalForSlot(item.startHour, item.startHour)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl border text-left transition active:scale-[0.99] ${
                    isCurrent
                      ? 'bg-emerald-50 border-emerald-400 shadow-sm ring-1 ring-emerald-500/20'
                      : isSleep || isYoga
                        ? 'bg-indigo-50/50 border-indigo-200 opacity-75'
                        : isPast
                          ? 'bg-amber-50/70 border-amber-200 hover:border-amber-500/50'
                          : 'bg-white/80 border-slate-200 hover:border-slate-300 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`text-xs font-mono w-16 shrink-0 ${
                        isCurrent
                          ? 'text-emerald-600 font-bold'
                          : isSleep || isYoga
                            ? 'text-indigo-700'
                            : isPast
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-400'
                      }`}
                    >
                      {formatHour(item.startHour)}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isCurrent && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 text-[10px] font-bold uppercase">
                            Live Now
                          </span>
                        )}
                        {isSleep && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-700 text-[10px] font-semibold">
                            🌙 Sleep
                          </span>
                        )}
                        {isYoga && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-700 text-[10px] font-semibold">
                            🧘 Yoga / Exercise
                          </span>
                        )}
                        {!isSleep && !isYoga && isPast && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 text-[10px] font-semibold">
                            Pending
                          </span>
                        )}
                        {mealTag && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-sky-700 text-[10px] font-medium">
                            {mealTag.icon} {mealTag.name} ({mealTag.label})
                          </span>
                        )}
                        {!isSleep && !isYoga && (isFuture || isFutureDate) && !mealTag && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-700 text-[10px] font-semibold">
                            Plan
                          </span>
                        )}
                        <span className="text-xs sm:text-sm text-slate-500 truncate">
                          {isCurrent
                            ? `Tap or use mic (${minutesLeft}m left)`
                            : isSleep || isYoga
                              ? 'Routine rest (tap to override)'
                              : isFutureDate
                                ? 'Tap to schedule or club hours'
                                : isPast
                                  ? 'Tap to log or club'
                                  : 'Plan ahead'}
                        </span>
                      </div>
                      {hourApps.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap mt-1 text-[10px] text-slate-500">
                          {hourApps.slice(0, 4).map((a) => {
                            const isPc = a.app_name?.startsWith('PC:');
                            return (
                              <span
                                key={a.id}
                                className={`px-1.5 py-0.5 rounded font-medium ${
                                  isPc
                                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                    : 'bg-sky-50 text-sky-800 border border-sky-200'
                                }`}
                              >
                                {isPc ? '💻 ' : '📱 '}
                                {a.app_name.replace(/^PC:\s*/, '')}: {a.minutes}m
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {isCurrent && (
                        <div className="w-36 h-1 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 rounded-full"
                            style={{ width: `${Math.round((currentMinute / 60) * 100)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  <Plus className={`w-4 h-4 shrink-0 ${isPast && !isSleep && !isYoga ? 'text-amber-600' : 'text-slate-400'}`} />
                </button>
              );
            }

            const cat = getCategoryStyle(item.entry.category);
            return (
              <div
                key={`${item.startHour}-${item.endHour}`}
                onClick={() => openModalForSlot(item.startHour, item.endHour, item.entry)}
                className={`cursor-pointer rounded-2xl border p-3.5 transition active:scale-[0.99] ${
                  item.span > 1
                    ? 'bg-gradient-to-r from-emerald-50 via-white to-teal-50 border-emerald-300 shadow-sm'
                    : isCurrent
                      ? 'bg-white shadow-sm border-emerald-500/60 ring-1 ring-emerald-500/20'
                      : 'bg-white shadow-sm border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex flex-col items-start w-16 shrink-0">
                      <span className="text-xs font-mono text-slate-800 font-bold">
                        {formatHourShort(item.startHour)}
                        {item.span > 1 ? `–${formatHourShort(item.endHour + 1)}` : ''}
                      </span>
                      {item.span > 1 && (
                        <span className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-700 text-[10px] font-bold">
                          <Layers className="w-2.5 h-2.5" />
                          {item.span}h Club
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-sm text-slate-900">{item.entry.title}</h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${cat.color}`}>
                          {item.entry.category}
                        </span>
                      </div>
                      {item.entry.notes && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.entry.notes}</p>
                      )}
                      {(item.entry.schools_contacted > 0 || item.entry.schools_closed > 0) && (
                        <div className="flex items-center gap-3 mt-1.5 text-[11px] text-emerald-700 font-medium">
                          {item.entry.schools_contacted > 0 && (
                            <span>📞 {item.entry.schools_contacted} schools contacted</span>
                          )}
                          {item.entry.schools_closed > 0 && (
                            <span>🏆 {item.entry.schools_closed} closed!</span>
                          )}
                        </div>
                      )}
                      {hourApps.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap mt-1.5 text-[10px] text-slate-500">
                          <Smartphone className="w-3 h-3 text-sky-600" />
                          {hourApps.slice(0, 4).map((a) => (
                            <span key={a.id} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              {a.app_name}: {a.minutes}m
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 text-xs text-amber-600 font-semibold">
                    <span>★ {item.entry.focus_score}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Log / Club Hours Modal with Voice Typing */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-lg bg-white shadow-2xl border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-h-[84dvh] flex flex-col overflow-hidden"
          >
            {/* Sticky Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-white shrink-0">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-600" />
                <h2 className="font-bold text-base text-slate-900">
                  {endHour > startHour
                    ? `Club ${endHour - startHour + 1} Hours (${formatHourShort(startHour)} – ${formatHourShort(endHour + 1)})`
                    : `Log Hour (${formatHour(startHour)})`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  titleVoice.stop();
                  notesVoice.stop();
                  setModalOpen(false);
                }}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Modern Pill-Based Hour & Club Range Picker (No Night Hours) */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                  1. Pick Start Time
                </span>
                <span className="text-xs font-bold text-emerald-600">
                  {formatHour(startHour)} → {formatHour(endHour + 1)} ({endHour - startHour + 1}h)
                </span>
              </div>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {activeHoursList.map((h) => {
                  const isSelected = h === startHour;
                  const isInRange = h >= startHour && h <= endHour;
                  return (
                    <button
                      type="button"
                      key={h}
                      onClick={() => {
                        const span = Math.max(0, endHour - startHour);
                        const maxEnd = activeHoursList[activeHoursList.length - 1] ?? 22;
                        setStartHour(h);
                        setEndHour(Math.min(maxEnd, h + span));
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
                        isSelected
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                          : isInRange
                            ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {formatHourShort(h)}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold block">
                  2. Club Duration
                </span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((hrs) => {
                    const maxEnd = activeHoursList[activeHoursList.length - 1] ?? 22;
                    const targetEnd = Math.min(maxEnd, startHour + hrs - 1);
                    const active = endHour - startHour + 1 === hrs;
                    return (
                      <button
                        type="button"
                        key={hrs}
                        onClick={() => setEndHour(targetEnd)}
                        className={`py-1.5 rounded-xl text-xs font-bold border transition active:scale-95 text-center ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {hrs}h{hrs > 1 ? '+' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Quick Templates */}
            <div>
              <p className="text-[11px] text-slate-500 mb-1.5 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-emerald-600" /> Quick Fill
              </p>
              <div className="flex gap-1.5 flex-wrap">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    type="button"
                    key={tpl.title}
                    onClick={() => {
                      setTitle(tpl.title);
                      setCategory(tpl.category);
                      setFocusScore(tpl.focus);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs text-slate-800 transition"
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
            </div>

            {/* Title with Voice Typing Mic */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">What did you work on?</label>
                <span className="text-[10px] text-slate-400">
                  {titleVoice.listening ? '🔴 Listening (English)...' : 'Tap mic to speak'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Speak or type: e.g., Called 25 CBSE schools..."
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={titleVoice.start}
                  title="Voice typing (English)"
                  className={`p-2.5 rounded-xl border transition active:scale-95 ${
                    titleVoice.listening
                      ? 'bg-red-500 border-red-400 text-white animate-pulse'
                      : 'bg-slate-100 border-slate-300 text-emerald-600 hover:bg-slate-200'
                  }`}
                >
                  {titleVoice.listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              </div>
              {titleVoice.error && (
                <p className="text-[11px] text-amber-700 mt-1">{titleVoice.error}</p>
              )}
            </div>

            {/* Category */}
            <div>
              <label className="text-xs text-slate-500 block mb-1.5">Category</label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    type="button"
                    key={c.name}
                    onClick={() => setCategory(c.name)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                      category === c.name
                        ? c.color
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Focus & CRM Outreach Counters */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Focus (1–5)</label>
                <select
                  value={focusScore}
                  onChange={(e) => setFocusScore(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((s) => (
                    <option key={s} value={s}>
                      ★ {s} {s === 5 ? 'Deep' : s === 1 ? 'Low' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Schools Called</label>
                <input
                  type="number"
                  min="0"
                  value={schoolsContacted}
                  onChange={(e) => setSchoolsContacted(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Closed Won</label>
                <input
                  type="number"
                  min="0"
                  value={schoolsClosed}
                  onChange={(e) => setSchoolsClosed(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            {/* Notes with Voice Typing Mic */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">Notes (optional)</label>
                {notesVoice.listening && (
                  <span className="text-[10px] text-red-600">🔴 Listening...</span>
                )}
              </div>
              <div className="flex items-start gap-2">
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key wins, blockers, or next follow-up..."
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={notesVoice.start}
                  title="Voice typing for notes"
                  className={`p-2.5 rounded-xl border transition active:scale-95 ${
                    notesVoice.listening
                      ? 'bg-red-500 border-red-400 text-white animate-pulse'
                      : 'bg-slate-100 border-slate-300 text-emerald-600 hover:bg-slate-200'
                  }`}
                >
                  {notesVoice.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
            </div>

            </div>

            {/* Sticky Modal Footer */}
            <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-100 bg-white shrink-0">
              {logByHour.has(startHour) ? (
                <button
                  type="button"
                  onClick={() =>
                    handleDelete({
                      startHour,
                      entry: logByHour.get(startHour),
                    })
                  }
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear
                </button>
              ) : (
                <div />
              )}

              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm active:scale-95 transition disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Block'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Phone Screen Time & Installed Apps Modal */}
      {appsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl p-5 pb-7 space-y-4 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base flex items-center gap-2 text-slate-900">
                <Smartphone className="w-5 h-5 text-sky-600" />
                Phone Activity & Installed Apps
              </h2>
              <button
                type="button"
                onClick={() => setAppsModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                💻 Desktop &amp; AI Tools ({Math.floor(phoneTotals.pcMins / 60)}h {phoneTotals.pcMins % 60}m)
              </h3>
              {phoneTotals.pcApps.length === 0 ? (
                <p className="text-xs text-slate-400">No desktop activity synced yet today.</p>
              ) : (
                <div className="space-y-1.5">
                  {phoneTotals.pcApps.map((a) => (
                    <div
                      key={a.app_name}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs"
                    >
                      <span className="font-semibold text-indigo-950">{a.app_name}</span>
                      <span className="font-bold text-indigo-700">{a.minutes} min</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sky-700">
                📱 Phone App Usage ({Math.floor(phoneTotals.phoneMins / 60)}h {phoneTotals.phoneMins % 60}m)
              </h3>
              {phoneTotals.apps.length === 0 ? (
                <p className="text-xs text-slate-400">No phone usage recorded for this day yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {phoneTotals.apps.map((a) => (
                    <div
                      key={a.app_name}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                    >
                      <span className="font-semibold text-slate-800">{a.app_name}</span>
                      <span className="font-bold text-sky-700">{a.minutes} min</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isNativeAndroid() && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  All Installed Apps ({installedApps.length})
                </h3>
                <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
                  {installedApps.map((app) => (
                    <div
                      key={app.packageName}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700 truncate"
                      title={app.packageName}
                    >
                      {app.appName}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
