/**
 * Small API client for the authority dashboard. All calls go through the Vite
 * dev proxy so the browser never needs to know the backend port.
 */
async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message ?? `Request failed (${response.status})`;
    const error = new Error(message);
    error.code = body?.error?.code;
    error.status = response.status;
    throw error;
  }
  return body;
}

export const api = {
  alerts: () => request('/api/alerts'),
  stats: () => request('/api/stats'),
  authorityKey: () => request('/api/authority/public-key'),
  simulate: (params) =>
    request('/api/simulate', { method: 'POST', body: JSON.stringify(params) }),
  reset: () => request('/api/admin/reset', { method: 'POST', body: '{}' }),
};
