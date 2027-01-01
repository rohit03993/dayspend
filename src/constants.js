export const CATEGORIES = [
  { name: 'CRM Sales', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-400' },
  { name: 'Outreach & Calls', color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', dot: 'bg-cyan-400' },
  { name: 'School Demos', color: 'bg-violet-500/20 text-violet-300 border-violet-500/40', dot: 'bg-violet-400' },
  { name: 'Product Dev', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40', dot: 'bg-amber-400' },
  { name: 'Operations', color: 'bg-blue-500/20 text-blue-300 border-blue-500/40', dot: 'bg-blue-400' },
  { name: 'Learning', color: 'bg-pink-500/20 text-pink-300 border-pink-500/40', dot: 'bg-pink-400' },
  { name: 'Break / Rest', color: 'bg-zinc-700/40 text-zinc-300 border-zinc-600/50', dot: 'bg-zinc-400' },
];

export const QUICK_TEMPLATES = [
  { title: 'School Cold Calls & Outreach', category: 'Outreach & Calls', focus: 5 },
  { title: 'CRM Live School Demo', category: 'School Demos', focus: 5 },
  { title: 'CRM Follow-ups & Closing', category: 'CRM Sales', focus: 5 },
  { title: 'CRM Product Development', category: 'Product Dev', focus: 4 },
  { title: 'Client Onboarding & Support', category: 'Operations', focus: 4 },
];

export const CRM_STAGES = [
  'Lead',
  'Contacted',
  'Demo Scheduled',
  'Demo Done',
  'Negotiation',
  'Closed Won',
  'Lost',
];

export function formatHour(h) {
  const hr = Number(h);
  const period = hr >= 12 ? 'PM' : 'AM';
  const h12 = hr % 12 === 0 ? 12 : hr % 12;
  return `${h12}:00 ${period}`;
}

export function formatHourShort(h) {
  const hr = Number(h);
  const period = hr >= 12 ? 'p' : 'a';
  const h12 = hr % 12 === 0 ? 12 : hr % 12;
  return `${h12}${period}`;
}

export function getTodayStr() {
  const d = new Date();
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dy = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${dy}`;
}

export function shiftDate(dateStr, deltaDays) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}
