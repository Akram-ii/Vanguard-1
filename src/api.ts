import { supabase } from './supabase';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function authHeaders(): Promise<HeadersInit> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'Vous devez être connecté.');
  return { Authorization: `Bearer ${token}` };
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const authHeader = await authHeaders();
  Object.entries(authHeader).forEach(([key, value]) => headers.set(key, value));
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof payload === 'object' && payload && 'error' in payload
        ? String((payload as { error: string }).error)
        : `Erreur ${response.status}`;
    const details =
      typeof payload === 'object' && payload && 'details' in payload
        ? (payload as { details?: unknown }).details
        : undefined;
    throw new ApiError(response.status, message, details);
  }
  return payload as T;
}

export async function downloadWithAuth(path: string, filename: string): Promise<void> {
  const headers = new Headers();
  const authHeader = await authHeaders();
  Object.entries(authHeader).forEach(([key, value]) => headers.set(key, value));
  const response = await fetch(`/api${path}`, { headers });
  if (!response.ok) {
    let message = `Téléchargement impossible (${response.status}).`;
    try {
      const payload = await response.json();
      if (payload?.error) message = payload.error;
    } catch {
      // Keep the default message.
    }
    throw new ApiError(response.status, message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
