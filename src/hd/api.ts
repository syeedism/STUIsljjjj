/** Talks to HourDrop. The token comes from a one-time code, or from the URL fragment of a launch link. */
export const HOURDROP_URL: string = (import.meta as any).env?.VITE_HOURDROP_URL || 'https://hourdrop.online';

const KEY = 'hd_studio_token';
let token = '';

export function readToken(): string {
  const fromLink = new URLSearchParams(window.location.hash.slice(1)).get('hd');
  if (fromLink) window.history.replaceState(null, '', window.location.pathname);
  try {
    if (fromLink) sessionStorage.setItem(KEY, fromLink);
    token = fromLink || sessionStorage.getItem(KEY) || '';
  } catch {
    token = fromLink || '';
  }
  return token;
}

export function clearToken(): void {
  token = '';
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // storage unavailable
  }
}

export async function hourdrop<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(HOURDROP_URL + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'HourDrop is unavailable. Check your balance before trying again.');
  return data as T;
}

/** Swaps a one-time code from HourDrop for a studio token, kept for this tab only */
export async function connectWithCode(code: string): Promise<void> {
  const data = await hourdrop<{ token: string }>('/api/studio/connect', { code });
  sessionStorage.setItem(KEY, data.token);
}
