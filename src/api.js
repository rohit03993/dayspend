const DEFAULT_APK_SERVER = 'https://365.paldigital.in';

export function getAuthToken() {
  return localStorage.getItem('tracker_auth_token') || '';
}

export function setAuthToken(token) {
  if (token) localStorage.setItem('tracker_auth_token', token);
  else localStorage.removeItem('tracker_auth_token');
}

export function getServerUrl() {
  const saved = (localStorage.getItem('tracker_server_url') || '').replace(/\/+$/, '');
  if (saved) return saved;
  if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
    return DEFAULT_APK_SERVER;
  }
  return '';
}

export function setServerUrl(url) {
  const clean = (url || '').trim().replace(/\/+$/, '');
  if (clean) localStorage.setItem('tracker_server_url', clean);
  else localStorage.removeItem('tracker_server_url');
}

async function request(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const token = getAuthToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const fullUrl = url.startsWith('http') ? url : `${getServerUrl()}${url}`;
  const res = await fetch(fullUrl, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  appVersion: () => request('/api/app-version'),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  getSettings: () => request('/api/settings'),
  updateSettings: (data) => request('/api/settings', { method: 'PUT', body: JSON.stringify(data) }),
  getLogs: (date) => request(`/api/logs?date=${encodeURIComponent(date)}`),
  saveLog: (payload) => request('/api/logs', { method: 'POST', body: JSON.stringify(payload) }),
  deleteLog: (date, hour, blockId) =>
    request(`/api/logs/${date}/${hour}${blockId ? `?blockId=${encodeURIComponent(blockId)}` : ''}`, {
      method: 'DELETE',
    }),
  getPhoneUsage: (date) => request(`/api/phone-usage?date=${encodeURIComponent(date)}`),
  addPhoneUsage: (payload) => request('/api/phone-usage', { method: 'POST', body: JSON.stringify(payload) }),
  deletePhoneUsage: (id) => request(`/api/phone-usage/${id}`, { method: 'DELETE' }),
  getAnalytics: (range, endDate) =>
    request(`/api/analytics?range=${encodeURIComponent(range)}&endDate=${encodeURIComponent(endDate)}`),
  getSchools: () => request('/api/crm/schools'),
  addSchool: (data) => request('/api/crm/schools', { method: 'POST', body: JSON.stringify(data) }),
  bulkImportSchools: (schools) => request('/api/crm/schools/bulk', { method: 'POST', body: JSON.stringify({ schools }) }),
  updateSchool: (id, data) => request(`/api/crm/schools/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSchool: (id) => request(`/api/crm/schools/${id}`, { method: 'DELETE' }),
  getReports: () => request('/api/ai/reports'),
  generateReport: (payload) => request('/api/ai/report', { method: 'POST', body: JSON.stringify(payload) }),
  // Admin
  getAdminUsers: () => request('/api/admin/users'),
  getAdminUserActivity: (id) => request(`/api/admin/users/${id}/activity`),
  updateAdminUser: (id, data) => request(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteAdminUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),
};
