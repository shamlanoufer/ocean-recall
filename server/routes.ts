/**
 * @fileoverview Express REST API router mapping HTTP endpoints to domain services.
 * Keeps controllers thin (high cohesion): validates HTTP parameters, delegates business
 * logic to `AuthService`, `GameService`, and `DataStore`, and translates domain errors
 * into structured JSON responses.
 */
import { Router, type Request, type Response } from 'express';
import { AuthError, AuthService, toPublicUser } from './AuthService.js';
import { getLevelConfig, LEVELS, type AppConfig } from './config.js';
import { FishApiError } from './FishPuzzleProvider.js';
import { GameError, GameService } from './GameService.js';
import {
  clearAuthCookie,
  issueCsrfCookie,
  LoginRateLimiter,
  optionalAuth,
  requireAuth,
  requireRole,
  setAuthCookie,
  validateUsername,
  type AuthenticatedRequest,
} from './security.js';
import { StoreError, type DataStore } from './store.js';

export interface RouteDependencies {
  store: DataStore;
  authService: AuthService;
  gameService: GameService;
  config: AppConfig;
}

/** Centralizes mapping from typed domain/store errors to sanitized HTTP status codes and payloads. */
function handleError(res: Response, err: unknown): void {
  if (err instanceof AuthError || err instanceof GameError) {
    res.status(err.statusCode).json({ error: err.code, message: err.message });
    return;
  }
  if (err instanceof FishApiError) {
    res.status(err.statusCode).json({
      error: 'FISH_API_ERROR',
      message: err.message,
    });
    return;
  }
  if (err instanceof StoreError) {
    const status = err.code === 'DUPLICATE_USERNAME' ? 409 : 400;
    res.status(status).json({ error: err.code, message: err.message });
    return;
  }
  console.error('[API Error]', err);
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred.',
  });
}

/** Builds the `/api` Express Router with authentication, gameplay, leaderboard, and admin endpoints. */
export function createApiRouter(deps: RouteDependencies): Router {
  const router = Router();
  const { store, authService, gameService, config } = deps;

  const authMiddleware = requireAuth(store, config);
  const optionalAuthMiddleware = optionalAuth(store, config);
  const adminOnly = requireRole('admin');
  // Allow 12 failed login attempts per minute per (IP, username) pair before returning 429.
  const loginLimiter = new LoginRateLimiter(12, 60_000);

  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  router.get('/levels', (_req: Request, res: Response) => {
    res.json({ levels: LEVELS });
  });

  // --- Virtual Identity & CSRF ---

  router.get('/auth/csrf', (req: Request, res: Response) => {
    const csrfToken = issueCsrfCookie(req, res, config);
    res.json({ csrfToken });
  });

  router.post('/auth/register', async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body ?? {};
      const { user, token } = await authService.register(username, password);
      setAuthCookie(req, res, token, config);
      res.status(201).json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const rateKey = `${clientIp}:${rawUser}`;

    if (loginLimiter.isLimited(rateKey)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many login attempts. Please wait a minute and try again.',
      });
      return;
    }

    try {
      const { username, password } = req.body ?? {};
      const { user, token } = await authService.login(username, password);
      loginLimiter.reset(rateKey);
      setAuthCookie(req, res, token, config);
      res.json({ user });
    } catch (err) {
      if (err instanceof AuthError && err.statusCode === 401) {
        loginLimiter.recordFailure(rateKey);
      }
      handleError(res, err);
    }
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    clearAuthCookie(req, res, config);
    res.json({ ok: true });
  });

  router.get('/auth/me', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: toPublicUser(req.user!) });
  });

  // --- Progress & Explorer Log ---

  router.get('/progress', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    try {
      const progress = gameService.getProgress(req.user!.id);
      res.json(progress);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/me/log', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    try {
      const entries = store.getUserLog(req.user!.id);
      res.json({ entries });
    } catch (err) {
      handleError(res, err);
    }
  });

  // --- Gameplay Attempts & Rounds ---

  router.post('/attempts', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    try {
      const level = Number(req.body?.level);
      if (!Number.isInteger(level)) {
        res.status(400).json({ error: 'INVALID_LEVEL', message: 'Level must be an integer 1 to 5.' });
        return;
      }
      const attempt = gameService.startAttempt(req.user!.id, level);
      res.status(201).json(attempt);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/attempts/:id/rounds', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const attemptId = Number(req.params.id);
      if (!Number.isInteger(attemptId) || attemptId <= 0) {
        res.status(400).json({ error: 'INVALID_ATTEMPT', message: 'Invalid attempt ID.' });
        return;
      }
      const round = await gameService.startRound(req.user!.id, attemptId);
      res.status(201).json(round);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post(
    '/attempts/:id/rounds/:n/answer',
    authMiddleware,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const attemptId = Number(req.params.id);
        const roundNumber = Number(req.params.n);
        if (!Number.isInteger(attemptId) || attemptId <= 0 || !Number.isInteger(roundNumber) || roundNumber <= 0) {
          res.status(400).json({ error: 'INVALID_PARAMS', message: 'Invalid attempt or round number.' });
          return;
        }
        const { fish, chests } = req.body ?? {};
        const result = gameService.submitAnswer(req.user!.id, attemptId, roundNumber, fish, chests);
        res.json(result);
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  router.post('/attempts/:id/abandon', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
    try {
      const attemptId = Number(req.params.id);
      if (!Number.isInteger(attemptId) || attemptId <= 0) {
        res.status(400).json({ error: 'INVALID_ATTEMPT', message: 'Invalid attempt ID.' });
        return;
      }
      const result = gameService.abandonAttempt(req.user!.id, attemptId);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  // --- Public Leaderboard (FR-LB-01..04, NFR-09) ---

  router.get('/leaderboard/:level', optionalAuthMiddleware, (req: AuthenticatedRequest, res: Response) => {
    const level = Number(req.params.level);
    if (!Number.isInteger(level) || !getLevelConfig(level)) {
      res.status(400).json({ error: 'INVALID_LEVEL', message: 'Level must be between 1 and 5.' });
      return;
    }

    const rows = store.getLeaderboard(level, 10);
    // Expose strictly rank, username, and score publicly (FR-LB-03).
    const entries = rows.map((row) => ({
      rank: row.rank,
      username: row.username,
      score: row.total_score,
    }));

    const currentUserRank = req.user ? store.getUserBestRank(level, req.user.id) ?? null : null;

    res.json({
      level,
      entries,
      currentUserEntry: currentUserRank
        ? {
            rank: currentUserRank.rank,
            username: req.user!.username,
            score: currentUserRank.total_score,
          }
        : null,
    });
  });

  // --- Admin Dashboard & Moderation (FR-ADM-01..05) ---

  router.get('/admin/users', authMiddleware, adminOnly, (_req: AuthenticatedRequest, res: Response) => {
    const users = store.listUsers();
    res.json({ users });
  });

  router.get('/admin/stats', authMiddleware, adminOnly, (_req: AuthenticatedRequest, res: Response) => {
    const stats = store.getAdminStats();
    res.json(stats);
  });

  router.post(
    '/admin/users/:id/revoke',
    authMiddleware,
    adminOnly,
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({ error: 'INVALID_USER', message: 'Invalid user ID.' });
        return;
      }

      const disable = req.body?.disable === true;
      let updated = store.bumpTokenVersion(targetId);
      if (!updated) {
        res.status(404).json({ error: 'USER_NOT_FOUND', message: 'User not found.' });
        return;
      }
      if (disable && updated.id !== req.user!.id) {
        updated = store.setActive(targetId, false) ?? updated;
      }

      res.json({
        user: {
          id: updated.id,
          username: updated.username,
          is_active: updated.is_active === 1,
          token_version: updated.token_version,
        },
      });
    }
  );

  router.patch(
    '/admin/users/:id/status',
    authMiddleware,
    adminOnly,
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = Number(req.params.id);
      const active = req.body?.isActive;
      if (!Number.isInteger(targetId) || targetId <= 0 || typeof active !== 'boolean') {
        res.status(400).json({ error: 'INVALID_PARAMS', message: 'Valid user ID and isActive boolean required.' });
        return;
      }
      if (targetId === req.user!.id && !active) {
        res.status(400).json({ error: 'SELF_DISABLE', message: 'You cannot disable your own admin account.' });
        return;
      }

      const updated = store.setActive(targetId, active);
      if (!updated) {
        res.status(404).json({ error: 'USER_NOT_FOUND', message: 'User not found.' });
        return;
      }
      if (!active) {
        store.bumpTokenVersion(targetId);
      }

      res.json({
        user: {
          id: updated.id,
          username: updated.username,
          is_active: updated.is_active === 1,
        },
      });
    }
  );

  router.patch(
    '/admin/users/:id/username',
    authMiddleware,
    adminOnly,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          res.status(400).json({ error: 'INVALID_USER', message: 'Invalid user ID.' });
          return;
        }
        const check = validateUsername(req.body?.username);
        if (!check.valid || !check.value) {
          res.status(400).json({ error: 'INVALID_USERNAME', message: check.message ?? 'Invalid username.' });
          return;
        }
        const updated = store.renameUser(targetId, check.value);
        if (!updated) {
          res.status(404).json({ error: 'USER_NOT_FOUND', message: 'User not found.' });
          return;
        }
        res.json({
          user: {
            id: updated.id,
            username: updated.username,
          },
        });
      } catch (err) {
        handleError(res, err);
      }
    }
  );

  router.get(
    '/admin/leaderboard/:level',
    authMiddleware,
    adminOnly,
    (req: AuthenticatedRequest, res: Response) => {
      const level = Number(req.params.level);
      if (!Number.isInteger(level) || !getLevelConfig(level)) {
        res.status(400).json({ error: 'INVALID_LEVEL', message: 'Level must be between 1 and 5.' });
        return;
      }
      const entries = store.getLeaderboard(level, 25).map((row) => ({
        rank: row.rank,
        attemptId: row.attempt_id,
        userId: row.user_id,
        username: row.username,
        score: row.total_score,
        finishedAt: row.finished_at,
      }));
      res.json({ level, entries });
    }
  );

  router.delete(
    '/admin/leaderboard/:attemptId',
    authMiddleware,
    adminOnly,
    (req: AuthenticatedRequest, res: Response) => {
      const attemptId = Number(req.params.attemptId);
      if (!Number.isInteger(attemptId) || attemptId <= 0) {
        res.status(400).json({ error: 'INVALID_ATTEMPT', message: 'Invalid attempt ID.' });
        return;
      }
      const removed = store.removeBoardEntry(attemptId);
      if (!removed) {
        res.status(404).json({ error: 'ENTRY_NOT_FOUND', message: 'Leaderboard entry not found.' });
        return;
      }
      res.json({ ok: true, attemptId });
    }
  );

  return router;
}
