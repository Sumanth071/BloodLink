const API_BASE = '/api';

export function getStoredToken() {
  return localStorage.getItem('bloodlink_token') || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('bloodlink_token', token);
  else localStorage.removeItem('bloodlink_token');
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  demoLogin: (role, email) =>
    request('/auth/demo-login', { method: 'POST', body: JSON.stringify({ role, email }) }),
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),

  getStats: () => request('/dashboard/stats'),
  getDonors: () => request('/donors'),
  updateDonorProfile: (payload) =>
    request('/donors/me', { method: 'PUT', body: JSON.stringify(payload) }),
  getDonorInbox: () => request('/donors/me/inbox'),

  getRequests: () => request('/requests'),
  createRequest: (payload) =>
    request('/requests', { method: 'POST', body: JSON.stringify(payload) }),
  getRequestCandidates: (id, radiusKm = 20) =>
    request(`/requests/${id}/candidates?radiusKm=${radiusKm}`),
  expandRequest: (id) => request(`/requests/${id}/expand`, { method: 'POST' }),
  escalateRequest: (id, reason) =>
    request(`/requests/${id}/escalate`, { method: 'POST', body: JSON.stringify({ reason }) }),

  respondNotification: (notifId, decision, note = '') =>
    request(`/notifications/${notifId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  getDonations: () => request('/donations'),
  verifyDonation: (donationId, notes = '') =>
    request(`/donations/${donationId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  getAdminUsers: () => request('/admin/users'),
  toggleAdminUser: (userId, payload) =>
    request(`/admin/users/${userId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  verifyRequest: (reqId) =>
    request(`/admin/requests/${reqId}/verify`, { method: 'POST' }),
  resolveEscalation: (escId, adminNotes) =>
    request(`/admin/escalations/${escId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ adminNotes }),
    }),

  resetDemo: () => request('/demo/reset', { method: 'POST' }),
};
