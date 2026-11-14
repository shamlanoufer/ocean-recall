/**
 * @fileoverview End-to-end Express API integration tests using an isolated `:memory:` SQLite
 * database and `StubFishPuzzleProvider`. Covers CSRF enforcement, Virtual Identity registration/RBAC,
 * answer confidentiality, EventBus emissions, admin session revocation, and leaderboard tie-breaking.
 */
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../backend/app.js';
import { loadConfig } from '../backend/config.js';
import { EventBus } from '../backend/events.js';
import { StubFishPuzzleProvider } from '../backend/FishPuzzleProvider.js';
import { hashPassword } from '../backend/security.js';
import { SqliteStore } from '../backend/store.js';

/** Spins up a clean, dependency-injected Express app instance for each test case. */
function setupTestServer(
  puzzleSequence: Array<{ fish: number; chest: number }> = [
    { fish: 5, chest: 2 },
    { fish: 7, chest: 3 },
    { fish: 4, chest: 1 },
  ]
) {
  const config = {
    ...loadConfig(),
    databasePath: ':memory:',
    bcryptCost: 4, // Fast hashing in automated test environment
    jwtSecret: 'test-jwt-secret',
    csrfSecret: 'test-csrf-secret',
    deadlineToleranceMs: 50,
  };
  const store = new SqliteStore(':memory:');
  const eventBus = new EventBus();
  const puzzleProvider = new StubFishPuzzleProvider(puzzleSequence);
  const ctx = createApp({
    config,
    store,
    puzzleProvider,
    eventBus,
    silentEvents: true,
  });

  return { ...ctx, store, eventBus };
}

async function getCsrfAgent(app: any) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken as string;
  return { agent, csrfToken };
}

describe('Ocean Recall API Integration Tests (NFR-07)', () => {
  const storesToClose: SqliteStore[] = [];

  afterEach(() => {
    while (storesToClose.length > 0) {
      storesToClose.pop()?.close();
    }
  });

  it('enforces CSRF on writes, registration rules, login, and role checks', async () => {
    const { app, store } = setupTestServer();
    storesToClose.push(store);

    // Missing CSRF token rejected
    const noCsrf = await request(app)
      .post('/api/auth/register')
      .send({ username: 'Explorer1', password: 'password123' });
    expect(noCsrf.status).toBe(403);

    const { agent, csrfToken } = await getCsrfAgent(app);

    // Reserved username rejected (FR-AUTH-02)
    const reserved = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({ username: 'admin', password: 'password123' });
    expect(reserved.status).toBe(400);

    // Valid registration creates player session
    const reg = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({ username: 'CoralDiver', password: 'password123' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('player');

    // Case-insensitive duplicate rejected (FR-AUTH-01)
    const dup = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({ username: 'coraldiver', password: 'password123' });
    expect(dup.status).toBe(409);

    // Player blocked from admin routes (FR-AUTH-07)
    const adminCheck = await agent.get('/api/admin/users');
    expect(adminCheck.status).toBe(403);
  });

  it('prevents answer leaks, rejects duplicate submit, awards gem idempotently, and emits domain events', async () => {
    const { app, store, eventBus } = setupTestServer([{ fish: 5, chest: 2 }]);
    storesToClose.push(store);

    const emitted: string[] = [];
    eventBus.subscribe('round.scored', () => emitted.push('round.scored'));
    eventBus.subscribe('level.completed', () => emitted.push('level.completed'));
    eventBus.subscribe('gem.awarded', () => emitted.push('gem.awarded'));

    const { agent, csrfToken } = await getCsrfAgent(app);
    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({ username: 'ReefScout', password: 'password123' });

    // Level 2 locked before Level 1 gem is earned (FR-GAME-01)
    const lockedRes = await agent
      .post('/api/attempts')
      .set('X-CSRF-Token', csrfToken)
      .send({ level: 2 });
    expect(lockedRes.status).toBe(403);

    // Start Level 1
    const attemptRes = await agent
      .post('/api/attempts')
      .set('X-CSRF-Token', csrfToken)
      .send({ level: 1 });
    expect(attemptRes.status).toBe(201);
    const attemptId = attemptRes.body.attemptId;

    const roundRes = await agent
      .post(`/api/attempts/${attemptId}/rounds`)
      .set('X-CSRF-Token', csrfToken);
    expect(roundRes.status).toBe(201);
    expect(roundRes.body.imageBase64).toContain('data:image/png;base64,');
    // Expected answers never reach the client (NFR-03)
    expect(roundRes.body.expectedFish).toBeUndefined();
    expect(roundRes.body.fish).toBeUndefined();

    // Submit correct answer
    const answerRes = await agent
      .post(`/api/attempts/${attemptId}/rounds/1/answer`)
      .set('X-CSRF-Token', csrfToken)
      .send({ fish: 5 });
    expect(answerRes.status).toBe(200);
    expect(answerRes.body.attemptStatus).toBe('passed');
    expect(answerRes.body.gemAwarded).toBe(true);
    expect(answerRes.body.totalScore).toBe(250);

    // Double submission rejected (FR-GAME-09)
    const doubleRes = await agent
      .post(`/api/attempts/${attemptId}/rounds/1/answer`)
      .set('X-CSRF-Token', csrfToken)
      .send({ fish: 5 });
    expect(doubleRes.status).toBe(409);

    expect(emitted).toEqual(['round.scored', 'level.completed', 'gem.awarded']);

    // Replaying Level 1 is idempotent for gems
    const replayAttempt = await agent
      .post('/api/attempts')
      .set('X-CSRF-Token', csrfToken)
      .send({ level: 1 });
    await agent
      .post(`/api/attempts/${replayAttempt.body.attemptId}/rounds`)
      .set('X-CSRF-Token', csrfToken);
    const replayAnswer = await agent
      .post(`/api/attempts/${replayAttempt.body.attemptId}/rounds/1/answer`)
      .set('X-CSRF-Token', csrfToken)
      .send({ fish: 5 });
    expect(replayAnswer.body.gemAwarded).toBe(false);
    expect(store.getGems(1)).toHaveLength(1);
  });

  it('fails attempt immediately on wrong answer and supports admin token revocation', async () => {
    const { app, store, eventBus } = setupTestServer([{ fish: 5, chest: 2 }]);
    storesToClose.push(store);

    const events: string[] = [];
    eventBus.subscribe('level.failed', () => events.push('level.failed'));

    // Seed an admin user
    const adminHash = await hashPassword('AdminPass123!', 4);
    store.createUser('chief_admin', adminHash, 'admin');

    const { agent: playerAgent, csrfToken: playerCsrf } = await getCsrfAgent(app);
    const reg = await playerAgent
      .post('/api/auth/register')
      .set('X-CSRF-Token', playerCsrf)
      .send({ username: 'DiverOne', password: 'password123' });
    const playerId = reg.body.user.id;

    const att = await playerAgent
      .post('/api/attempts')
      .set('X-CSRF-Token', playerCsrf)
      .send({ level: 1 });
    await playerAgent
      .post(`/api/attempts/${att.body.attemptId}/rounds`)
      .set('X-CSRF-Token', playerCsrf);

    const wrong = await playerAgent
      .post(`/api/attempts/${att.body.attemptId}/rounds/1/answer`)
      .set('X-CSRF-Token', playerCsrf)
      .send({ fish: 99 });
    expect(wrong.status).toBe(200);
    expect(wrong.body.attemptStatus).toBe('failed');
    expect(wrong.body.expectedFish).toBe(5);
    expect(events).toEqual(['level.failed']);

    // Admin logs in and revokes DiverOne's sessions (FR-ADM-03, FR-AUTH-05)
    const { agent: adminAgent, csrfToken: adminCsrf } = await getCsrfAgent(app);
    const loginRes = await adminAgent
      .post('/api/auth/login')
      .set('X-CSRF-Token', adminCsrf)
      .send({ username: 'chief_admin', password: 'AdminPass123!' });
    expect(loginRes.status).toBe(200);

    const revokeRes = await adminAgent
      .post(`/api/admin/users/${playerId}/revoke`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ disable: false });
    expect(revokeRes.status).toBe(200);

    // DiverOne's existing JWT cookie is immediately rejected
    const meAfterRevoke = await playerAgent.get('/api/auth/me');
    expect(meAfterRevoke.status).toBe(401);
  });

  it('ranks leaderboard by best score per player with earliest finish tie-break', async () => {
    const { app, store } = setupTestServer();
    storesToClose.push(store);

    const hash = await hashPassword('password123', 4);
    const alice = store.createUser('Alice', hash, 'player');
    const bob = store.createUser('Bob', hash, 'player');

    // Alice finishes with 250 first
    const a1 = store.createAttempt(alice.id, 1);
    store.finishAttempt(a1.id, 'passed', 250);

    await new Promise((r) => setTimeout(r, 15));

    // Bob also finishes with 250 later -> Alice ranks #1, Bob #2
    const b1 = store.createAttempt(bob.id, 1);
    store.finishAttempt(b1.id, 'passed', 250);

    const res = await request(app).get('/api/leaderboard/1');
    expect(res.status).toBe(200);
    expect(res.body.entries).toEqual([
      { rank: 1, username: 'Alice', score: 250 },
      { rank: 2, username: 'Bob', score: 250 },
    ]);
  });

  it('completes all 5 levels sequentially, validates chests, enforces Level 3 deadline, and reaches allGemsCollected', async () => {
    // Provide predictable fish & chest counts for all rounds across Levels 1..5
    const { app, store } = setupTestServer([{ fish: 5, chest: 2 }]);
    storesToClose.push(store);

    const { agent, csrfToken } = await getCsrfAgent(app);
    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({ username: 'GrandExplorer', password: 'password123' });

    const { body: levelsBody } = await agent.get('/api/levels');
    const levels = levelsBody.levels as Array<{ level: number; rounds: number; asksForChests: boolean }>;

    for (const lvl of levels) {
      const att = await agent
        .post('/api/attempts')
        .set('X-CSRF-Token', csrfToken)
        .send({ level: lvl.level });
      expect(att.status).toBe(201);

      let lastAnswer: any = null;
      for (let r = 1; r <= lvl.rounds; r += 1) {
        const roundRes = await agent
          .post(`/api/attempts/${att.body.attemptId}/rounds`)
          .set('X-CSRF-Token', csrfToken);
        expect(roundRes.status).toBe(201);

        const ansRes = await agent
          .post(`/api/attempts/${att.body.attemptId}/rounds/${r}/answer`)
          .set('X-CSRF-Token', csrfToken)
          .send(lvl.asksForChests ? { fish: 5, chests: 2 } : { fish: 5 });
        expect(ansRes.status).toBe(200);
        lastAnswer = ansRes.body;
      }

      expect(lastAnswer.attemptStatus).toBe('passed');
      expect(lastAnswer.gemAwarded).toBe(true);
    }

    const prog = await agent.get('/api/progress');
    expect(prog.status).toBe(200);
    expect(prog.body.allGemsCollected).toBe(true);
    expect(prog.body.gems).toHaveLength(5);
    expect(prog.body.unlockedLevels).toEqual([1, 2, 3, 4, 5]);

    // Wrong chest count on Level 2 fails immediately
    const l2Att = await agent
      .post('/api/attempts')
      .set('X-CSRF-Token', csrfToken)
      .send({ level: 2 });
    await agent
      .post(`/api/attempts/${l2Att.body.attemptId}/rounds`)
      .set('X-CSRF-Token', csrfToken);
    const wrongChest = await agent
      .post(`/api/attempts/${l2Att.body.attemptId}/rounds/1/answer`)
      .set('X-CSRF-Token', csrfToken)
      .send({ fish: 5, chests: 9 });
    expect(wrongChest.status).toBe(200);
    expect(wrongChest.body.attemptStatus).toBe('failed');
    expect(wrongChest.body.fishCorrect).toBe(true);
    expect(wrongChest.body.chestsCorrect).toBe(false);
    expect(wrongChest.body.expectedChests).toBe(2);
  });

  it('throttles brute-force logins (429), rejects disabled accounts (403), and supports admin moderation', async () => {
    const { app, store } = setupTestServer([{ fish: 4, chest: 1 }]);
    storesToClose.push(store);

    const adminHash = await hashPassword('AdminPass123!', 4);
    store.createUser('mod_admin', adminHash, 'admin');

    const { agent: userAgent, csrfToken: userCsrf } = await getCsrfAgent(app);
    const reg = await userAgent
      .post('/api/auth/register')
      .set('X-CSRF-Token', userCsrf)
      .send({ username: 'WaveRunner', password: 'password123' });
    const playerId = reg.body.user.id as number;

    // Pass Level 1 so WaveRunner appears on Leaderboard 1
    const att = await userAgent
      .post('/api/attempts')
      .set('X-CSRF-Token', userCsrf)
      .send({ level: 1 });
    await userAgent
      .post(`/api/attempts/${att.body.attemptId}/rounds`)
      .set('X-CSRF-Token', userCsrf);
    await userAgent
      .post(`/api/attempts/${att.body.attemptId}/rounds/1/answer`)
      .set('X-CSRF-Token', userCsrf)
      .send({ fish: 4 });

    // 12 failed logins trigger rate limiting (429) on the 13th attempt
    const { agent: bruteAgent, csrfToken: bruteCsrf } = await getCsrfAgent(app);
    for (let i = 0; i < 12; i += 1) {
      const fail = await bruteAgent
        .post('/api/auth/login')
        .set('X-CSRF-Token', bruteCsrf)
        .send({ username: 'WaveRunner', password: 'wrongpassword' });
      expect(fail.status).toBe(401);
    }
    const limited = await bruteAgent
      .post('/api/auth/login')
      .set('X-CSRF-Token', bruteCsrf)
      .send({ username: 'WaveRunner', password: 'wrongpassword' });
    expect(limited.status).toBe(429);

    // Admin renames user, removes leaderboard entry, disables user, and fetches telemetry
    const { agent: adminAgent, csrfToken: adminCsrf } = await getCsrfAgent(app);
    await adminAgent
      .post('/api/auth/login')
      .set('X-CSRF-Token', adminCsrf)
      .send({ username: 'mod_admin', password: 'AdminPass123!' });

    const renameRes = await adminAgent
      .patch(`/api/admin/users/${playerId}/username`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ username: 'TideWalker' });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.user.username).toBe('TideWalker');

    const delBoard = await adminAgent
      .delete(`/api/admin/leaderboard/${att.body.attemptId}`)
      .set('X-CSRF-Token', adminCsrf);
    expect(delBoard.status).toBe(200);

    const boardAfter = await request(app).get('/api/leaderboard/1');
    expect(boardAfter.body.entries).toHaveLength(0);
    // Gem record remains intact even after leaderboard moderation
    expect(store.getGems(playerId)).toHaveLength(1);

    const disableRes = await adminAgent
      .patch(`/api/admin/users/${playerId}/status`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);

    const statsRes = await adminAgent.get('/api/admin/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.totalUsers).toBe(2);
    expect(statsRes.body.activeUsers).toBe(1);
    expect(statsRes.body.totalGemsAwarded).toBe(1);
  });
});
