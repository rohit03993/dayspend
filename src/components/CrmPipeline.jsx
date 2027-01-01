import React, { useState, useEffect } from 'react';
import { Building2, Plus, Trophy, Phone, MapPin, Trash2, X, Upload } from 'lucide-react';
import { api } from '../api.js';
import { CRM_STAGES } from '../constants.js';

export default function CrmPipeline({ settings }) {
  const [schools, setSchools] = useState([]);
  const [filterStage, setFilterStage] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    city: '',
    contact_person: '',
    phone: '',
    stage: 'Lead',
    notes: '',
  });

  const goal = Number(settings?.crm_goal_schools) || 200;

  async function load() {
    const res = await api.getSchools();
    setSchools(res.schools || []);
  }

  useEffect(() => {
    load();
  }, []);

  const closedCount = schools.filter((s) => s.stage === 'Closed Won').length;
  const pct = Math.min(100, Math.round((closedCount / goal) * 100));

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    await api.addSchool(form);
    setForm({ name: '', city: '', contact_person: '', phone: '', stage: 'Lead', notes: '' });
    setModalOpen(false);
    load();
  }

  async function handleStageChange(school, newStage) {
    await api.updateSchool(school.id, { stage: newStage });
    load();
  }

  async function handleDelete(id) {
    await api.deleteSchool(id);
    load();
  }

  async function handleCsvImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return;

    const parsed = [];
    lines.forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (idx === 0 && cols[0]?.toLowerCase().includes('name')) return;
      if (!cols[0]) return;
      parsed.push({
        name: cols[0],
        city: cols[1] || '',
        contact_person: cols[2] || '',
        phone: cols[3] || '',
        stage: CRM_STAGES.includes(cols[4]) ? cols[4] : 'Lead',
        notes: cols[5] || '',
      });
    });

    if (parsed.length > 0) {
      const res = await api.bulkImportSchools(parsed);
      setSchools(res.schools || []);
    }
    e.target.value = '';
  }

  const visible = filterStage === 'All' ? schools : schools.filter((s) => s.stage === filterStage);

  return (
    <div className="space-y-4">
      {/* 200-School Goal Banner */}
      <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50 border border-emerald-300 shadow-sm rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-600 font-semibold flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              200-School CRM Target
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-extrabold text-slate-900">{closedCount}</span>
              <span className="text-sm text-slate-500">/ {goal} Schools Closed ({pct}%)</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="cursor-pointer flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-emerald-300 text-emerald-700 font-semibold text-xs active:scale-95 transition">
              <Upload className="w-3.5 h-3.5" />
              CSV
              <input type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
            </label>
            <button
              onClick={() => setModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              Add School
            </button>
          </div>
        </div>
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full bg-emerald-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-slate-500">
          {schools.length} total schools in pipeline • {goal - closedCount} remaining to hit target
        </p>
      </div>

      {/* Stage Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {['All', ...CRM_STAGES].map((st) => {
          const count = st === 'All' ? schools.length : schools.filter((s) => s.stage === st).length;
          return (
            <button
              key={st}
              onClick={() => setFilterStage(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                filterStage === st
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'bg-white shadow-sm border border-slate-200 text-slate-500'
              }`}
            >
              {st} ({count})
            </button>
          );
        })}
      </div>

      {/* Schools List */}
      <div className="space-y-2">
        {visible.length === 0 ? (
          <div className="text-center py-10 bg-white/90 border border-slate-200 rounded-2xl text-slate-400 text-sm">
            No schools in this stage yet. Tap "Add School" to start building your 200-school pipeline!
          </div>
        ) : (
          visible.map((s) => (
            <div key={s.id} className="bg-white shadow-sm border border-slate-200 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{s.name}</span>
                  </h3>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1">
                    {s.city && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {s.city}
                      </span>
                    )}
                    {s.phone && (
                      <a href={`tel:${s.phone}`} className="flex items-center gap-1 text-sky-600">
                        <Phone className="w-3 h-3" /> {s.phone}
                      </a>
                    )}
                    {s.contact_person && <span>👤 {s.contact_person}</span>}
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(s.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                  aria-label="Delete school"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {s.notes && <p className="text-xs text-slate-500">{s.notes}</p>}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">Pipeline Stage:</span>
                <select
                  value={s.stage}
                  onChange={(e) => handleStageChange(s, e.target.value)}
                  className={`text-xs font-semibold rounded-lg px-2.5 py-1.5 border bg-slate-50 ${
                    s.stage === 'Closed Won'
                      ? 'border-emerald-500 text-emerald-700'
                      : 'border-slate-300 text-slate-800'
                  }`}
                >
                  {CRM_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add School Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleAdd}
            className="w-full sm:max-w-md bg-white shadow-2xl border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-h-[84dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 shrink-0">
              <h2 className="font-bold text-base text-slate-900">Add School Lead</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            <input
              type="text"
              required
              placeholder="School Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="City"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Principal / Contact"
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
              <select
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              >
                {CRM_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              placeholder="Notes (student count, demo feedback...)"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
            </div>
            <div className="px-5 py-3.5 border-t border-slate-100 bg-white shrink-0">
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
              >
                Save School
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
