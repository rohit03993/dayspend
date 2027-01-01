import React, { useState, useEffect } from 'react';
import { Building2, Plus, Trophy, Phone, MapPin, Trash2, X } from 'lucide-react';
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

  const visible = filterStage === 'All' ? schools : schools.filter((s) => s.stage === filterStage);

  return (
    <div className="space-y-4">
      {/* 200-School Goal Banner */}
      <div className="bg-gradient-to-br from-emerald-950/60 via-zinc-900 to-zinc-900 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              200-School CRM Target
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-extrabold text-white">{closedCount}</span>
              <span className="text-sm text-zinc-400">/ {goal} Schools Closed ({pct}%)</span>
            </div>
          </div>
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            Add School
          </button>
        </div>
        <div className="w-full h-2.5 bg-zinc-800 rounded-full overflow-hidden">
          <div className="h-full bg-emerald-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-zinc-400">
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
                  ? 'bg-emerald-500 text-zinc-950 font-semibold'
                  : 'bg-zinc-900 border border-zinc-800 text-zinc-400'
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
          <div className="text-center py-10 bg-zinc-900/50 border border-zinc-800 rounded-2xl text-zinc-500 text-sm">
            No schools in this stage yet. Tap "Add School" to start building your 200-school pipeline!
          </div>
        ) : (
          visible.map((s) => (
            <div key={s.id} className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm text-zinc-100 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">{s.name}</span>
                  </h3>
                  <div className="flex flex-wrap gap-3 text-xs text-zinc-400 mt-1">
                    {s.city && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {s.city}
                      </span>
                    )}
                    {s.phone && (
                      <a href={`tel:${s.phone}`} className="flex items-center gap-1 text-cyan-400">
                        <Phone className="w-3 h-3" /> {s.phone}
                      </a>
                    )}
                    {s.contact_person && <span>👤 {s.contact_person}</span>}
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(s.id)}
                  className="p-1.5 text-zinc-500 hover:text-red-400"
                  aria-label="Delete school"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {s.notes && <p className="text-xs text-zinc-400">{s.notes}</p>}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-zinc-500">Pipeline Stage:</span>
                <select
                  value={s.stage}
                  onChange={(e) => handleStageChange(s, e.target.value)}
                  className={`text-xs font-semibold rounded-lg px-2.5 py-1.5 border bg-zinc-950 ${
                    s.stage === 'Closed Won'
                      ? 'border-emerald-500 text-emerald-300'
                      : 'border-zinc-700 text-zinc-200'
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleAdd}
            className="w-full sm:max-w-md bg-zinc-900 border-t sm:border border-zinc-800 rounded-t-3xl sm:rounded-2xl p-5 pb-7 space-y-3 max-h-[88dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base">Add School Lead</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="School Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="City"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Principal / Contact"
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-sm"
              />
              <select
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-sm"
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
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm"
            >
              Save School
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
