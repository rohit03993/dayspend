import React, { useState, useEffect } from 'react';
import { Sparkles, Loader2, Calendar, AlertCircle } from 'lucide-react';
import { api } from '../api.js';
import { getTodayStr } from '../constants.js';

const PERIODS = [
  { id: 'daily', label: 'End of Day' },
  { id: '7d', label: 'Weekly (7d)' },
  { id: '10d', label: '10-Day' },
  { id: '15d', label: '15-Day' },
  { id: '30d', label: 'Monthly (30d)' },
];

export default function AiCoach({ settings, onGoSettings }) {
  const [reports, setReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getReports().then((res) => {
      const list = res.reports || [];
      setReports(list);
      if (list.length > 0) setActiveReport(list[0]);
    });
  }, []);

  async function handleGenerate(periodType) {
    setGenerating(true);
    setError('');
    try {
      const res = await api.generateReport({
        periodType,
        endDate: getTodayStr(),
      });
      setActiveReport(res.report);
      setReports((prev) => [res.report, ...prev]);
    } catch (err) {
      setError(err.message || 'Failed to generate AI report');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-violet-950/50 via-zinc-900 to-zinc-900 border border-violet-500/30 rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2 text-zinc-100">
              <Sparkles className="w-4 h-4 text-violet-400" />
              Gemini AI Productivity Coach
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {settings?.has_gemini_key
                ? `Connected (${settings.gemini_model || 'gemini-2.5-flash'}). Generates personalized coaching from your hourly logs & 200-school CRM pace.`
                : 'Running in Local Analytics mode. Connect your Gemini API key in Settings for deep AI coaching.'}
            </p>
          </div>
          {!settings?.has_gemini_key && (
            <button
              onClick={onGoSettings}
              className="px-3 py-1.5 rounded-xl bg-violet-500/20 border border-violet-500/40 text-violet-300 text-xs font-semibold shrink-0"
            >
              Add Key
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              disabled={generating}
              onClick={() => handleGenerate(p.id)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-violet-500 hover:text-white text-xs font-semibold transition disabled:opacity-50"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {p.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Active Report */}
      {activeReport && (
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-zinc-200 uppercase">{activeReport.period_type}</span>
              <span>
                ({activeReport.start_date} → {activeReport.end_date})
              </span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
              {activeReport.model_used}
            </span>
          </div>

          <div className="prose prose-invert prose-sm max-w-none text-zinc-200 whitespace-pre-wrap leading-relaxed text-sm">
            {activeReport.summary}
          </div>
        </div>
      )}

      {/* Past Reports */}
      {reports.length > 1 && (
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 space-y-2">
          <h3 className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
            Recent Reports
          </h3>
          <div className="space-y-1.5">
            {reports.slice(0, 8).map((r) => (
              <button
                key={r.id}
                onClick={() => setActiveReport(r)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition ${
                  activeReport?.id === r.id
                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                    : 'bg-zinc-950/60 hover:bg-zinc-800 text-zinc-300'
                }`}
              >
                <span className="font-semibold uppercase">{r.period_type}</span>
                <span className="text-zinc-400">
                  {r.start_date} → {r.end_date}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
