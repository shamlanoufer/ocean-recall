/**
 * @fileoverview Centralized HTTP client for the Ocean Recall REST API.
 * Encapsulates cookie-based session credentials (`credentials: 'include'`),
 * automatic `X-CSRF-Token` injection on mutations, single-retry CSRF recovery,
 * and typed `ApiError` propagation.
 */
import type {
  AdminLeaderboardEntry,
  AdminStatsResponse,
  AdminUserSummary,
  AttemptStartResponse,
  AuthUser,
  LeaderboardResponse,
  LevelConfig,
  ProgressSnapshot,
  RoundAnswerResponse,
  RoundStartResponse,
  UserLogEntry,
} from '../types/game';

/** Structured client-side error wrapping HTTP status codes and server error codes. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string = 'API_ERROR'
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// In-memory cache used as a fallback when embedded iframe privacy rules block reading document.cookie.
let csrfTokenCache: string | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Retrieves an HMAC-signed CSRF token from the `or_csrf` cookie, memory cache,
 * or `/api/auth/csrf` endpoint.
 */
export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const fromCookie = readCookie('or_csrf');
    if (fromCookie) {
      csrfTokenCache = fromCookie;
      return fromCookie;
    }
    if (csrfTokenCache) return csrfTokenCache;
  }

  const res = await fetch('/api/auth/csrf', {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    throw new ApiError('Failed to initialize security token.', res.status, 'CSRF_FETCH_FAILED');
  }
  const data = (await res.json()) as { csrfToken: string };
  csrfTokenCache = data.csrfToken;
  return data.csrfToken;
}

/**
 * Internal fetch wrapper that attaches cookies, CSRF headers for writes,
 * and refreshes the CSRF token once if a 403 CSRF mismatch occurs.
 */
async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    retryOnCsrf?: boolean;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET') {
    headers['X-CSRF-Token'] = await ensureCsrfToken();
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError('Network connection lost. Please check your connection.', 0, 'NETWORK_ERROR');
  }

  if (res.status === 403 && method !== 'GET' && options.retryOnCsrf !== false) {
    let shouldRetry = true;
    try {
      const payload = (await res.clone().json()) as { error?: string };
      if (payload?.error && payload.error !== 'CSRF_INVALID') {
        shouldRetry = false;
      }
    } catch {
      // Proxy (e.g. nginx error_page 403) may intercept body; refresh CSRF and retry once.
      shouldRetry = true;
    }

    if (shouldRetry) {
      await ensureCsrfToken(true);
      return request<T>(path, { ...options, retryOnCsrf: false });
    }
  }

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    throw new ApiError(
      data?.message ||
        (res.status === 403
          ? 'Access denied (403). Please refresh the page and ensure cookies are enabled.'
          : `Request failed (${res.status}).`),
      res.status,
      data?.error || 'API_ERROR'
    );
  }

  return data as T;
}

/** Typed REST API facade grouped by domain (Auth, Progression, Gameplay, Admin). */
export const api = {
  getLevels: () => request<{ levels: LevelConfig[] }>('/api/levels'),
  getMe: () => request<{ user: AuthUser }>('/api/auth/me'),
  register: (username: string, password: string) =>
    request<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: { username, password },
    }),
  login: (username: string, password: string) =>
    request<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getProgress: () => request<ProgressSnapshot>('/api/progress'),
  getLog: () => request<{ entries: UserLogEntry[] }>('/api/me/log'),
  getLeaderboard: (level: number) => request<LeaderboardResponse>(`/api/leaderboard/${level}`),

  startAttempt: (level: number) =>
    request<AttemptStartResponse>('/api/attempts', {
      method: 'POST',
      body: { level },
    }),
  startRound: (attemptId: number) =>
    request<RoundStartResponse>(`/api/attempts/${attemptId}/rounds`, {
      method: 'POST',
    }),
  submitAnswer: (attemptId: number, roundNumber: number, fish: number, chests?: number) =>
    request<RoundAnswerResponse>(`/api/attempts/${attemptId}/rounds/${roundNumber}/answer`, {
      method: 'POST',
      body: chests !== undefined ? { fish, chests } : { fish },
    }),
  abandonAttempt: (attemptId: number) =>
    request<{ attemptId: number; status: string }>(`/api/attempts/${attemptId}/abandon`, {
      method: 'POST',
    }),

  adminListUsers: () => request<{ users: AdminUserSummary[] }>('/api/admin/users'),
  adminGetStats: () => request<AdminStatsResponse>('/api/admin/stats'),
  adminRevokeSessions: (userId: number, disable = false) =>
    request<{ user: { id: number; username: string; is_active: boolean; token_version: number } }>(
      `/api/admin/users/${userId}/revoke`,
      { method: 'POST', body: { disable } }
    ),
  adminSetUserStatus: (userId: number, isActive: boolean) =>
    request<{ user: { id: number; username: string; is_active: boolean } }>(
      `/api/admin/users/${userId}/status`,
      { method: 'PATCH', body: { isActive } }
    ),
  adminRenameUser: (userId: number, username: string) =>
    request<{ user: { id: number; username: string } }>(
      `/api/admin/users/${userId}/username`,
      { method: 'PATCH', body: { username } }
    ),
  adminGetLeaderboard: (level: number) =>
    request<{ level: number; entries: AdminLeaderboardEntry[] }>(`/api/admin/leaderboard/${level}`),
  adminRemoveLeaderboardEntry: (attemptId: number) =>
    request<{ ok: boolean; attemptId: number }>(`/api/admin/leaderboard/${attemptId}`, {
      method: 'DELETE',
    }),
};
