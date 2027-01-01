import React, { useState, useEffect } from 'react';
import {
  Shield,
  Users,
  Eye,
  Ban,
  CheckCircle,
  KeyRound,
  Trash2,
  X,
  Smartphone,
  Clock,
  Building2,
} from 'lucide-react';
import { api } from '../api.js';
import { formatHourShort } from '../constants.js';

export default function AdminPanel({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activityModal, setActivityModal] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await api.getAdminUsers();
      setUsers(res.users || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleToggleActive(u) {
    await api.updateAdminUser(u.id, { is_active: u.is_active ? 0 : 1 });
    loadUsers();
  }

  async function handleToggleRole(u) {
    await api.updateAdminUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' });
    loadUsers();
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 4) return;
    await api.updateAdminUser(resetTarget.id, { new_password: newPassword });
    setResetTarget(null);
    setNewPassword('');
    alert(`Password updated for ${resetTarget.name}`);
  }

  async function handleDeleteUser(u) {
    if (!window.confirm(`Delete ${u.name} (+91 ${u.phone}) and all their data?`)) return;
    await api.deleteAdminUser(u.id);
    loadUsers();
  }

  async function openActivity(u) {
    const res = await api.getAdminUserActivity(u.id);
    setActivityModal(res);
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-indigo-50 via-white to-violet-50 border border-indigo-200 shadow-sm rounded-2xl p-4 flex items-center justify-between">
        <div>
          <h2 className="font-bold text-base flex items-center gap-2 text-indigo-950">
            <Shield className="w-5 h-5 text-indigo-600" />
            Admin Control Center
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Monitor every user&apos;s hours, phone app activity, CRM schools &amp; manage accounts.
          </p>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-xs font-bold text-indigo-700 flex items-center gap-1.5">
          <Users className="w-4 h-4" />
          {users.length} Users
        </div>
      </div>

      {loading ? (
        <div className="text-center py-10 text-slate-400 text-sm">Loading users...</div>
      ) : (
        <div className="space-y-2.5">
          {users.map((u) => {
            const isSelf = u.id === currentUser?.id;
            return (
              <div
                key={u.id}
                className={`bg-white shadow-sm border rounded-2xl p-4 space-y-3 ${
                  u.is_active ? 'border-slate-200' : 'border-red-300 bg-red-50/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-sm text-slate-900">{u.name}</h3>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          u.role === 'admin'
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {u.role}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          u.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">+91 {u.phone}</p>
                  </div>

                  <button
                    onClick={() => openActivity(u)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Activity
                  </button>
                </div>

                {/* User Quick Stats */}
                <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 rounded-xl p-2 border border-slate-100">
                  <div>
                    <p className="text-[10px] text-slate-500">Today</p>
                    <p className="text-xs font-bold text-slate-900">{u.todayHours}h</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">All-Time</p>
                    <p className="text-xs font-bold text-slate-900">{u.totalHours}h</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">CRM Won</p>
                    <p className="text-xs font-bold text-emerald-700">{u.schoolsClosed}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Phone Today</p>
                    <p className="text-xs font-bold text-sky-700">{u.phoneMinsToday}m</p>
                  </div>
                </div>

                {/* Admin Controls */}
                {!isSelf && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => handleToggleActive(u)}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border ${
                        u.is_active
                          ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {u.is_active ? <Ban className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                      {u.is_active ? 'Suspend' : 'Activate'}
                    </button>

                    <button
                      onClick={() => handleToggleRole(u)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                    </button>

                    <button
                      onClick={() => {
                        setResetTarget(u);
                        setNewPassword('');
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Reset PW
                    </button>

                    <button
                      onClick={() => handleDeleteUser(u)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* User Activity Inspector Modal */}
      {activityModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl p-5 pb-7 space-y-4 max-h-[88dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base text-slate-900">
                  {activityModal.user.name} (+91 {activityModal.user.phone})
                </h2>
                <p className="text-xs text-slate-500">Live Activity &amp; Phone Tracking</p>
              </div>
              <button
                onClick={() => setActivityModal(null)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Today's Phone Usage */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase text-sky-700 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                Today&apos;s Phone Apps
              </h3>
              {activityModal.phoneUsage.length === 0 ? (
                <p className="text-xs text-slate-400">No phone usage synced today.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activityModal.phoneUsage.map((p) => (
                    <span
                      key={p.id}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-800"
                    >
                      {p.app_name}: {p.minutes}m
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Hourly Logs */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase text-emerald-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Recent Hourly Work Logs ({activityModal.recentLogs.length})
              </h3>
              {activityModal.recentLogs.length === 0 ? (
                <p className="text-xs text-slate-400">No hours logged yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {activityModal.recentLogs.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{l.title}</p>
                        <p className="text-[10px] text-slate-500">
                          {l.date} • {formatHourShort(l.hour)} • {l.category}
                        </p>
                      </div>
                      <span className="text-amber-600 font-bold shrink-0">★ {l.focus_score}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* CRM Schools */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase text-violet-700 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                CRM Pipeline ({activityModal.schools.length})
              </h3>
              {activityModal.schools.length === 0 ? (
                <p className="text-xs text-slate-400">No schools added yet.</p>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {activityModal.schools.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <span className="font-medium text-slate-800 truncate">{s.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 font-semibold">
                        {s.stage}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="w-full max-w-xs bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900">
              Reset Password for {resetTarget.name}
            </h3>
            <input
              type="text"
              required
              minLength={4}
              placeholder="New password (min 4 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
