export const CATEGORIES = [
  { name: 'CRM Sales', color: 'bg-emerald-100 text-emerald-800 border-emerald-300', dot: 'bg-emerald-500' },
  { name: 'Outreach & Calls', color: 'bg-sky-100 text-sky-800 border-sky-300', dot: 'bg-sky-500' },
  { name: 'School Demos', color: 'bg-violet-100 text-violet-800 border-violet-300', dot: 'bg-violet-500' },
  { name: 'Product Dev', color: 'bg-amber-100 text-amber-800 border-amber-300', dot: 'bg-amber-500' },
  { name: 'Operations', color: 'bg-indigo-100 text-indigo-800 border-indigo-300', dot: 'bg-indigo-500' },
  { name: 'Learning', color: 'bg-pink-100 text-pink-800 border-pink-300', dot: 'bg-pink-500' },
  { name: 'Break / Rest', color: 'bg-slate-100 text-slate-700 border-slate-300', dot: 'bg-slate-400' },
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
