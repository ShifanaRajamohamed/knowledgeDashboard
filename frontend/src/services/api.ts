const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const request = async (method: string, path: string, body?: unknown, token?: string | null) => {
  const headers: Record<string, string> = {};

  if (!(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || 'Request failed');
  return data;
};

export const api = {
  get:    (path: string, token?: string | null) => request('GET', path, undefined, token),
  post:   (path: string, body: unknown, token?: string | null) => request('POST', path, body, token),
  patch:  (path: string, body: unknown, token?: string | null) => request('PATCH', path, body, token),
  delete: (path: string, token?: string | null) => request('DELETE', path, undefined, token),
  upload: (path: string, form: FormData, token?: string | null) => request('POST', path, form, token),
};
