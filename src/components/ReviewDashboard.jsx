import React, { useState, useEffect } from 'react';
import { Flame, Target, Clock, TrendingUp, Award } from 'lucide-react';
import { api } from '../api.js';
import { CATEGORIES, getTodayStr } from '../constants.js';

const RANGES = [
  { id: '1d', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: '10d', label: '10 Days' },
  { id: '15d', label: '15 Days' },
  { id: '30d', label: '30 Days' },
  { id: '365d', label: '365 Days' },
];

export default function ReviewDashboard({ settings }) {
  const [range, setRange] = useState('7d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAnalytics(range, getTodayStr())
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const workingGoalDays = Number(settings?.working_days_goal) || 265;
  const targetHours = Number(settings?.daily_target_hours) || 13;
  const annualTargetHours = workingGoalDays * targetHours;

  const bestDay = data?.dailySeries?.reduce(
    (best, d) => (d.hours > (best?.hours || 0) ? d : best),
    null
  );

  function getCategoryColor(name) {
    return CATEGORIES.find((c) => c.name === name)?.dot || 'bg-emerald-400';
  }

  return (
    <div className="space-y-4">
      {/* Range Selector */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {RANGES.map((r) => (
          <button
            key={r.id}
            onClick={() => setRange(r.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              range === r.id
                ? 'bg-emerald-600 text-white'
                : 'bg-white shadow-sm border border-slate-200 text-slate-500 hover:text-slate-800'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {loading || !data ? (
        <div className="text-center py-12 text-slate-400 text-sm">Calculating consistency...</div>
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-gradient-to-br from-emerald-50 to-white border border-emerald-200 shadow-sm rounded-2xl p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Total Logged</span>
              </div>
              <p className="text-2xl font-extrabold text-emerald-950 mt-1">{data.summary.totalHours}h</p>
              <p className="text-[11px] text-emerald-700/80">Avg {data.summary.avgHoursPerActiveDay}h / active day</p>
            </div>

            <div className="bg-gradient-to-br from-sky-50 to-white border border-sky-200 shadow-sm rounded-2xl p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-sky-700 font-semibold">
                <Target className="w-3.5 h-3.5 text-sky-600" />
                <span>Consistency</span>
              </div>
              <p className="text-2xl font-extrabold text-sky-950 mt-1">{data.summary.consistencyPct}%</p>
              <p className="text-[11px] text-sky-700/80">
                {data.summary.daysHitTarget}/{data.numDays} days ≥ {data.targetHours}h
              </p>
            </div>

            <div className="bg-gradient-to-br from-amber-50 to-white border border-amber-200 shadow-sm rounded-2xl p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold">
                <Flame className="w-3.5 h-3.5 text-amber-600" />
                <span>Active Streak</span>
              </div>
              <p className="text-2xl font-extrabold text-amber-950 mt-1">{data.summary.currentStreak}d</p>
              <p className="text-[11px] text-amber-700/80">Focus ★ {data.summary.avgFocus}/5</p>
            </div>

            <div className="bg-gradient-to-br from-violet-50 to-white border border-violet-200 shadow-sm rounded-2xl p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-violet-700 font-semibold">
                <Award className="w-3.5 h-3.5 text-violet-600" />
                <span>Outreach</span>
              </div>
              <p className="text-2xl font-extrabold text-violet-950 mt-1">{data.summary.totalSchoolsContacted}</p>
              <p className="text-[11px] text-violet-700/80">{data.summary.totalSchoolsClosed} closed in period</p>
            </div>
          </div>

          {/* 265-Day / 365-Day Annual Challenge Bar */}
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Annual Marathon ({workingGoalDays}d × {targetHours}h = {annualTargetHours}h)
              </span>
              <span className="text-emerald-600 font-bold">
                {data.summary.allTimeHours}h / {annualTargetHours}h
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full"
                style={{
                  width: `${Math.min(100, Math.round((data.summary.allTimeHours / annualTargetHours) * 100))}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {data.summary.allTimeActiveDays} active days logged all-time.
              {bestDay && bestDay.hours > 0 && (
                <span className="ml-2 font-semibold text-emerald-700">
                  🏆 Most Productive Day: {bestDay.date} ({bestDay.hours}h • ★ {bestDay.avg_focus})
                </span>
              )}
            </p>
          </div>

          {/* Daily Hours Bar Chart OR 365-Day Heatmap */}
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4">
            <h3 className="text-sm font-semibold mb-3">
              {range === '365d' ? '365-Day Consistency Heatmap' : `Daily Hours (${data.startDate} → ${data.endDate})`}
            </h3>

            {range === '365d' ? (
              <div className="flex flex-wrap gap-1">
                {data.dailySeries.map((day) => {
                  const ratio = day.hours / data.targetHours;
                  let bg = 'bg-slate-100';
                  if (day.hours > 0 && ratio < 0.4) bg = 'bg-emerald-900/80';
                  else if (ratio >= 0.4 && ratio < 0.8) bg = 'bg-emerald-700';
                  else if (ratio >= 0.8 && ratio < 1) bg = 'bg-emerald-500';
                  else if (ratio >= 1) bg = 'bg-emerald-400';

                  return (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.hours}h`}
                      className={`w-2.5 h-2.5 rounded-[2px] ${bg}`}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="flex items-end gap-1.5 h-36 pt-4 overflow-x-auto">
                {data.dailySeries.map((day) => {
                  const maxH = Math.max(data.targetHours, 15);
                  const hPct = Math.min(100, Math.round((day.hours / maxH) * 100));
                  return (
                    <div key={day.date} className="flex-1 min-w-[20px] flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[10px] text-slate-500 font-mono">
                        {day.hours > 0 ? `${day.hours}` : ''}
                      </span>
                      <div className="w-full bg-slate-100 rounded-t-md h-24 flex items-end overflow-hidden">
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            day.hit_target ? 'bg-emerald-400' : 'bg-emerald-600/80'
                          }`}
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span className="text-[9px] text-slate-400 font-mono">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Category Breakdown */}
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-semibold">Where Your Hours Went</h3>
            {data.categories.length === 0 ? (
              <p className="text-xs text-slate-400">No hours logged in this window yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.categories.map((cat) => {
                  const pct = Math.round((cat.hours / Math.max(1, data.summary.totalHours)) * 100);
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium text-slate-800">
                          <span className={`w-2 h-2 rounded-full ${getCategoryColor(cat.category)}`} />
                          {cat.category}
                        </span>
                        <span className="text-slate-500">
                          {cat.hours}h ({pct}%) • ★ {cat.avg_focus}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getCategoryColor(cat.category)}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
