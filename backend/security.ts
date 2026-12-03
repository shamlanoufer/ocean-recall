import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppConfig, BLOCKED_USERNAME_TERMS, RESERVED_USERNAMES } from './config.js';
import type { DataStore, UserRecord, UserRole } from './store.js';

export const AUTH_COOKIE_NAME = 'or_session';
export const CSRF_COOKIE_NAME = 'or_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

export interface AuthTokenPayload {
  sub: number;
  role: UserRole;
  tokenVersion: number;
}

export interface AuthenticatedRequest extends Request {
  user?: UserRecord;
}

export function validateUsername(username: unknown): { valid: boolean; message?: string; value?: string } {
  if (typeof username !== 'string') {
    return { valid: false, message: 'Username is required.' };
  }

  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 20) {
    return { valid: false, message: 'Username must be 3 to 20 characters long.' };
  }

  if (!/^[A-Za-z0-9_]+$/.test(trimmed)) {
    return {
      valid: false,
      message: 'Username may only contain letters, digits, and underscores.',
    };
  }

  const lower = trimmed.toLowerCase();
  if (RESERVED_USERNAMES.has(lower)) {
    return { valid: false, message: 'That username is reserved. Please choose another.' };
  }

  if (BLOCKED_USERNAME_TERMS.some((term) => lower.includes(term))) {
    return { valid: false, message: 'Username contains a blocked word.' };
  }

  return { valid: true, value: trimmed };
}

export function validatePassword(password: unknown): { valid: boolean; message?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, message: 'Password must be at most 128 characters long.' };
  }
  return { valid: true };
}

export async function hashPassword(password: string, cost: number): Promise<string> {
  return bcrypt.hash(password, cost);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// VIDEO T4.3 | Signed JWT claims: sub (user ID), role and tv (token version); not encryption.
export function signSessionToken(payload: AuthTokenPayload, config: AppConfig): string {
  return jwt.sign(
    {
      role: payload.role,
      tv: payload.tokenVersion,
    },
    config.jwtSecret,
    {
      subject: String(payload.sub),
      expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    }
  );
}

export function verifySessionToken(token: string, config: AppConfig): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    const sub = Number(decoded.sub);
    const role = decoded.role as UserRole;
    const tokenVersion = decoded.tv;
    if (
      !Number.isInteger(sub) ||
      (role !== 'player' && role !== 'admin') ||
      typeof tokenVersion !== 'number'
    ) {
      return null;
    }
    return { sub, role, tokenVersion };
  } catch {
    return null;
  }
}

function getCookieFlags(
  req: Request,
  config: AppConfig
): { secure: boolean; sameSite: 'none' | 'lax'; partitioned?: boolean } {
  const forwardedProto = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase();
  const origin = String(req.headers['origin'] ?? '').toLowerCase();
  const referer = String(req.headers['referer'] ?? '').toLowerCase();
  const forwardedHost = String(req.headers['x-forwarded-host'] ?? '').toLowerCase();

  const isHttps =
    req.secure ||
    forwardedProto.includes('https') ||
    origin.startsWith('https://') ||
    referer.startsWith('https://') ||
    forwardedHost.endsWith('.run.app') ||
    config.isProduction;

  return isHttps
    ? { secure: true, sameSite: 'none', partitioned: true }
    : { secure: false, sameSite: 'lax' };
}

// VIDEO T4.4 | HttpOnly prevents page JavaScript reading the session cookie.
export function setAuthCookie(req: Request, res: Response, token: string, config: AppConfig): void {
  const flags = getCookieFlags(req, config);
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    ...flags,
    path: '/',
    maxAge: 2 * 60 * 60 * 1000,
  } as any);
}

export function clearAuthCookie(req: Request, res: Response, config: AppConfig): void {
  const flags = getCookieFlags(req, config);
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    ...flags,
    path: '/',
  } as any);
}

export function createCsrfToken(config: AppConfig): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  const sig = crypto.createHmac('sha256', config.csrfSecret).update(nonce).digest('hex');
  return `${nonce}.${sig}`;
}

export function verifyCsrfTokenSignature(token: string, config: AppConfig): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig) return false;
  const expected = crypto.createHmac('sha256', config.csrfSecret).update(nonce).digest('hex');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function issueCsrfCookie(req: Request, res: Response, config: AppConfig): string {
  const token = createCsrfToken(config);
  const flags = getCookieFlags(req, config);
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    ...flags,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  } as any);
  return token;
}

// VIDEO T4.5 | Browsers attach cookies automatically, so writes also require CSRF verification.
export function csrfProtection(config: AppConfig): RequestHandler {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  return (req: Request, res: Response, next: NextFunction) => {
    if (safeMethods.has(req.method)) {
      return next();
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
    const headerToken = req.headers[CSRF_HEADER_NAME];

    if (typeof headerToken !== 'string' || !verifyCsrfTokenSignature(headerToken, config)) {
      return res.status(403).json({
        error: 'CSRF_INVALID',
        message: 'Invalid or missing CSRF token. Please refresh and try again.',
      });
    }

    if (typeof cookieToken === 'string') {
      if (cookieToken !== headerToken) {
        return res.status(403).json({
          error: 'CSRF_INVALID',
          message: 'CSRF token mismatch. Please refresh and try again.',
        });
      }
      return next();
    }

    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    const originHeader = String(req.headers.origin || req.headers.referer || '').toLowerCase();
    if (expectedHost && originHeader) {
      try {
        const parsedOrigin = new URL(originHeader);
        if (parsedOrigin.host.toLowerCase() === expectedHost) {
          return next();
        }
      } catch {

      }
    }

    return res.status(403).json({
      error: 'CSRF_INVALID',
      message: 'Invalid or missing CSRF token. Please refresh and try again.',
    });
  };
}

// VIDEO T4.6 | Verify the token, active account and token version; changing the version revokes old tokens.
function resolveAuthenticatedUser(
  req: Request,
  store: DataStore,
  config: AppConfig
): UserRecord | null {
  const rawToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof rawToken !== 'string' || !rawToken) return null;

  const payload = verifySessionToken(rawToken, config);
  if (!payload) return null;

  const user = store.findUserById(payload.sub);
  if (!user) return null;
  if (user.is_active !== 1) return null;
  if (user.token_version !== payload.tokenVersion) return null;

  return user;
}

export function requireAuth(store: DataStore, config: AppConfig): RequestHandler {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = resolveAuthenticatedUser(req, store, config);
    if (!user) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required. Please log in.',
      });
    }
    req.user = user;
    return next();
  };
}

export function optionalAuth(store: DataStore, config: AppConfig): RequestHandler {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const user = resolveAuthenticatedUser(req, store, config);
    if (user) {
      req.user = user;
    }
    return next();
  };
}

// VIDEO T4.7 | Authorization: enforce the admin role on the server, not just in the UI.
export function requireRole(role: UserRole): RequestHandler {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    if (req.user.role !== role) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to access this resource.',
      });
    }
    return next();
  };
}

export class LoginRateLimiter {
  private readonly attempts = new Map<string, number[]>();

  constructor(
    private readonly maxAttempts = 10,
    private readonly windowMs = 60_000
  ) {}

  isLimited(key: string, now = Date.now()): boolean {
    const list = (this.attempts.get(key) ?? []).filter((ts) => now - ts < this.windowMs);
    this.attempts.set(key, list);
    return list.length >= this.maxAttempts;
  }

  recordFailure(key: string, now = Date.now()): void {
    const list = (this.attempts.get(key) ?? []).filter((ts) => now - ts < this.windowMs);
    list.push(now);
    this.attempts.set(key, list);
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }
}
