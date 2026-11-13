/**
 * @fileoverview SQLite Data Access Layer (`better-sqlite3`).
 * Enforces strict encapsulation of persistence (Low Coupling / High Cohesion):
 * all schema migrations, transactions, prepared statements, and ranking window queries
 * reside exclusively inside this module behind the `DataStore` interface.
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type UserRole = 'player' | 'admin';
export type AttemptStatus = 'in_progress' | 'passed' | 'failed' | 'abandoned';
export type RoundStatus = 'observing' | 'awaiting_answer' | 'scored' | 'timed_out';

export interface UserRecord {
  id: number;
  username: string;
  password_hash: string;
  role: UserRole;
  token_version: number;
  is_active: number;
  created_at: number;
}

export interface AttemptRecord {
  id: number;
  user_id: number;
  level: number;
  status: AttemptStatus;
  started_at: number;
  finished_at: number | null;
  total_score: number;
}

export interface RoundRecord {
  id: number;
  attempt_id: number;
  round_number: number;
  expected_fish: number;
  expected_chests: number | null;
  observe_ms: number;
  answer_limit_ms: number | null;
  observe_started_at: number;
  observe_ends_at: number;
  answered_at: number | null;
  given_fish: number | null;
  given_chests: number | null;
  fish_correct: number | null;
  chests_correct: number | null;
  points_correct: number;
  speed_points: number;
  status: RoundStatus;
}

export interface AttemptWithRounds extends AttemptRecord {
  rounds: RoundRecord[];
}

export interface PlayerGemRecord {
  user_id: number;
  level: number;
  attempt_id: number;
  awarded_at: number;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  total_score: number;
  finished_at: number;
  attempt_id: number;
  user_id: number;
}

export interface UserBestRank {
  rank: number;
  total_score: number;
  finished_at: number;
}

export interface UserLogEntry {
  id: number;
  level: number;
  status: AttemptStatus;
  started_at: number;
  finished_at: number | null;
  total_score: number;
  rounds_played: number;
}

export interface AdminUserSummary {
  id: number;
  username: string;
  role: UserRole;
  is_active: boolean;
  token_version: number;
  created_at: number;
  gem_count: number;
  best_scores: Record<number, number | null>;
}

export interface AdminLevelStat {
  level: number;
  total_attempts: number;
  passed_attempts: number;
  failed_attempts: number;
  abandoned_attempts: number;
  pass_rate: number;
  average_passed_score: number;
}

export interface CreateRoundInput {
  round_number: number;
  expected_fish: number;
  expected_chests: number | null;
  observe_ms: number;
  answer_limit_ms: number | null;
  observe_started_at: number;
  observe_ends_at: number;
}

export interface RecordAnswerInput {
  answered_at: number;
  given_fish: number | null;
  given_chests: number | null;
  fish_correct: number;
  chests_correct: number | null;
  points_correct: number;
  speed_points: number;
  status: 'scored' | 'timed_out';
}

export class StoreError extends Error {
  constructor(
    message: string,
    public readonly code: 'DUPLICATE_USERNAME' | 'NOT_FOUND' | 'CONSTRAINT' = 'CONSTRAINT'
  ) {
    super(message);
    this.name = 'StoreError';
  }
}

/** Abstract persistence contract consumed by `AuthService`, `GameService`, and `routes`. */
export interface DataStore {
  close(): void;
  createUser(username: string, passwordHash: string, role?: UserRole): UserRecord;
  findUserByUsername(username: string): UserRecord | undefined;
  findUserById(id: number): UserRecord | undefined;
  countAdmins(): number;
  bumpTokenVersion(userId: number): UserRecord | undefined;
  setActive(userId: number, active: boolean): UserRecord | undefined;
  renameUser(userId: number, newUsername: string): UserRecord | undefined;
  createAttempt(userId: number, level: number): AttemptRecord;
  abandonAttempt(attemptId: number): AttemptRecord | undefined;
  getAttempt(attemptId: number): AttemptWithRounds | undefined;
  getRound(roundId: number): RoundRecord | undefined;
  createRound(attemptId: number, data: CreateRoundInput): RoundRecord;
  recordAnswer(roundId: number, result: RecordAnswerInput): RoundRecord;
  finishAttempt(
    attemptId: number,
    status: 'passed' | 'failed',
    totalScore: number
  ): { attempt: AttemptRecord; gemAwarded: boolean };
  getGems(userId: number): PlayerGemRecord[];
  getLeaderboard(level: number, limit?: number): LeaderboardEntry[];
  getUserBestRank(level: number, userId: number): UserBestRank | undefined;
  getUserLog(userId: number): UserLogEntry[];
  listUsers(): AdminUserSummary[];
  removeBoardEntry(attemptId: number): boolean;
  getAdminStats(): {
    totalUsers: number;
    activeUsers: number;
    totalGemsAwarded: number;
    levels: AdminLevelStat[];
  };
}

/**
 * SQLite persistence module.
 * All SQL queries and transactions are strictly encapsulated here (SRS §2.4, §8).
 */
export class SqliteStore implements DataStore {
  private readonly db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }

    this.db = new Database(dbPath);
    // Enable WAL concurrency, referential integrity, and write contention busy timeout.
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');
    this.db.pragma('synchronous = NORMAL');

    this.migrate();
  }

  /** Applies versioned schema migrations using SQLite's built-in `PRAGMA user_version`. */
  private migrate(): void {
    const currentVersion = this.db.pragma('user_version', { simple: true }) as number;
    if (currentVersion < 1) {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE COLLATE NOCASE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player','admin')),
          token_version INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS attempts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
          status TEXT NOT NULL CHECK (status IN ('in_progress','passed','failed','abandoned')),
          started_at INTEGER NOT NULL,
          finished_at INTEGER,
          total_score INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS rounds (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
          round_number INTEGER NOT NULL,
          expected_fish INTEGER NOT NULL,
          expected_chests INTEGER,
          observe_ms INTEGER NOT NULL,
          answer_limit_ms INTEGER,
          observe_started_at INTEGER NOT NULL,
          observe_ends_at INTEGER NOT NULL,
          answered_at INTEGER,
          given_fish INTEGER,
          given_chests INTEGER,
          fish_correct INTEGER CHECK (fish_correct IN (0,1)),
          chests_correct INTEGER CHECK (chests_correct IN (0,1)),
          points_correct INTEGER NOT NULL DEFAULT 0,
          speed_points INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL CHECK (status IN ('observing','awaiting_answer','scored','timed_out')),
          UNIQUE (attempt_id, round_number)
        );

        CREATE TABLE IF NOT EXISTS player_gems (
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
          attempt_id INTEGER NOT NULL REFERENCES attempts(id),
          awarded_at INTEGER NOT NULL,
          PRIMARY KEY (user_id, level)
        );

        -- Partial unique index enforces at most one in_progress attempt per player at any time.
        CREATE UNIQUE INDEX IF NOT EXISTS ux_attempts_one_active
          ON attempts(user_id) WHERE status = 'in_progress';

        CREATE INDEX IF NOT EXISTS ix_attempts_board
          ON attempts(level, status, total_score DESC, finished_at ASC);

        CREATE INDEX IF NOT EXISTS ix_attempts_user
          ON attempts(user_id, level);
      `);
      this.db.pragma('user_version = 1');
    }
  }

  close(): void {
    this.db.close();
  }

  createUser(username: string, passwordHash: string, role: UserRole = 'player'): UserRecord {
    const now = Date.now();
    try {
      const stmt = this.db.prepare(
        `INSERT INTO users (username, password_hash, role, token_version, is_active, created_at)
         VALUES (?, ?, ?, 0, 1, ?)`
      );
      const result = stmt.run(username, passwordHash, role, now);
      return this.findUserById(Number(result.lastInsertRowid))!;
    } catch (err: any) {
      if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE' || String(err?.message).includes('UNIQUE')) {
        throw new StoreError('Username is already taken.', 'DUPLICATE_USERNAME');
      }
      throw err;
    }
  }

  findUserByUsername(username: string): UserRecord | undefined {
    return this.db
      .prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE')
      .get(username) as UserRecord | undefined;
  }

  findUserById(id: number): UserRecord | undefined {
    return this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(id) as UserRecord | undefined;
  }

  countAdmins(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
      .get() as { cnt: number };
    return row.cnt;
  }

  bumpTokenVersion(userId: number): UserRecord | undefined {
    this.db
      .prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?')
      .run(userId);
    return this.findUserById(userId);
  }

  setActive(userId: number, active: boolean): UserRecord | undefined {
    this.db
      .prepare('UPDATE users SET is_active = ? WHERE id = ?')
      .run(active ? 1 : 0, userId);
    return this.findUserById(userId);
  }

  renameUser(userId: number, newUsername: string): UserRecord | undefined {
    try {
      const info = this.db
        .prepare('UPDATE users SET username = ? WHERE id = ?')
        .run(newUsername, userId);
      if (info.changes === 0) return undefined;
      return this.findUserById(userId);
    } catch (err: any) {
      if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE' || String(err?.message).includes('UNIQUE')) {
        throw new StoreError('Username is already taken.', 'DUPLICATE_USERNAME');
      }
      throw err;
    }
  }

  /**
   * Atomically closes any lingering `in_progress` attempt for the user before inserting
   * the new attempt, satisfying `ux_attempts_one_active`.
   */
  createAttempt(userId: number, level: number): AttemptRecord {
    const now = Date.now();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE attempts
           SET status = 'abandoned', finished_at = ?
           WHERE user_id = ? AND status = 'in_progress'`
        )
        .run(now, userId);

      const info = this.db
        .prepare(
          `INSERT INTO attempts (user_id, level, status, started_at, total_score)
           VALUES (?, ?, 'in_progress', ?, 0)`
        )
        .run(userId, level, now);

      return this.db
        .prepare('SELECT * FROM attempts WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as AttemptRecord;
    });

    return tx();
  }

  abandonAttempt(attemptId: number): AttemptRecord | undefined {
    const now = Date.now();
    this.db
      .prepare(
        `UPDATE attempts
         SET status = 'abandoned', finished_at = ?
         WHERE id = ? AND status = 'in_progress'`
      )
      .run(now, attemptId);
    return this.db
      .prepare('SELECT * FROM attempts WHERE id = ?')
      .get(attemptId) as AttemptRecord | undefined;
  }

  getAttempt(attemptId: number): AttemptWithRounds | undefined {
    const attempt = this.db
      .prepare('SELECT * FROM attempts WHERE id = ?')
      .get(attemptId) as AttemptRecord | undefined;
    if (!attempt) return undefined;

    const rounds = this.db
      .prepare('SELECT * FROM rounds WHERE attempt_id = ? ORDER BY round_number ASC')
      .all(attemptId) as RoundRecord[];

    return { ...attempt, rounds };
  }

  getRound(roundId: number): RoundRecord | undefined {
    return this.db
      .prepare('SELECT * FROM rounds WHERE id = ?')
      .get(roundId) as RoundRecord | undefined;
  }

  createRound(attemptId: number, data: CreateRoundInput): RoundRecord {
    const info = this.db
      .prepare(
        `INSERT INTO rounds (
           attempt_id, round_number, expected_fish, expected_chests,
           observe_ms, answer_limit_ms, observe_started_at, observe_ends_at, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'observing')`
      )
      .run(
        attemptId,
        data.round_number,
        data.expected_fish,
        data.expected_chests,
        data.observe_ms,
        data.answer_limit_ms,
        data.observe_started_at,
        data.observe_ends_at
      );

    return this.getRound(Number(info.lastInsertRowid))!;
  }

  recordAnswer(roundId: number, result: RecordAnswerInput): RoundRecord {
    this.db
      .prepare(
        `UPDATE rounds
         SET answered_at = ?,
             given_fish = ?,
             given_chests = ?,
             fish_correct = ?,
             chests_correct = ?,
             points_correct = ?,
             speed_points = ?,
             status = ?
         WHERE id = ?`
      )
      .run(
        result.answered_at,
        result.given_fish,
        result.given_chests,
        result.fish_correct,
        result.chests_correct,
        result.points_correct,
        result.speed_points,
        result.status,
        roundId
      );

    return this.getRound(roundId)!;
  }

  /**
   * Atomically finalizes an attempt and idempotently awards the region's Memory Gem
   * (`INSERT OR IGNORE`) on a `'passed'` outcome.
   */
  finishAttempt(
    attemptId: number,
    status: 'passed' | 'failed',
    totalScore: number
  ): { attempt: AttemptRecord; gemAwarded: boolean } {
    const now = Date.now();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE attempts
           SET status = ?, finished_at = ?, total_score = ?
           WHERE id = ?`
        )
        .run(status, now, totalScore, attemptId);

      const attempt = this.db
        .prepare('SELECT * FROM attempts WHERE id = ?')
        .get(attemptId) as AttemptRecord;

      let gemAwarded = false;
      if (status === 'passed') {
        const gemResult = this.db
          .prepare(
            `INSERT OR IGNORE INTO player_gems (user_id, level, attempt_id, awarded_at)
             VALUES (?, ?, ?, ?)`
          )
          .run(attempt.user_id, attempt.level, attempt.id, now);
        gemAwarded = gemResult.changes > 0;
      }

      return { attempt, gemAwarded };
    });

    return tx();
  }

  getGems(userId: number): PlayerGemRecord[] {
    return this.db
      .prepare('SELECT * FROM player_gems WHERE user_id = ? ORDER BY level ASC')
      .all(userId) as PlayerGemRecord[];
  }

  /**
   * Computes Top-N rankings per level using SQL window functions:
   * selects each active player's best passed attempt (ties broken by earliest `finished_at`),
   * then ranks players globally by descending score.
   */
  getLeaderboard(level: number, limit = 10): LeaderboardEntry[] {
    return this.db
      .prepare(
        `SELECT u.username, b.total_score, b.finished_at, b.id AS attempt_id, b.user_id,
                RANK() OVER (ORDER BY b.total_score DESC, b.finished_at ASC) AS rank
         FROM (
           SELECT id, user_id, total_score, finished_at,
                  ROW_NUMBER() OVER (
                    PARTITION BY user_id
                    ORDER BY total_score DESC, finished_at ASC
                  ) AS rn
           FROM attempts
           WHERE level = ? AND status = 'passed'
         ) b
         JOIN users u ON u.id = b.user_id
         WHERE b.rn = 1 AND u.is_active = 1
         ORDER BY b.total_score DESC, b.finished_at ASC
         LIMIT ?`
      )
      .all(level, limit) as LeaderboardEntry[];
  }

  getUserBestRank(level: number, userId: number): UserBestRank | undefined {
    return this.db
      .prepare(
        `SELECT rank, total_score, finished_at
         FROM (
           SELECT b.user_id, b.total_score, b.finished_at,
                  RANK() OVER (ORDER BY b.total_score DESC, b.finished_at ASC) AS rank
           FROM (
             SELECT user_id, total_score, finished_at,
                    ROW_NUMBER() OVER (
                      PARTITION BY user_id
                      ORDER BY total_score DESC, finished_at ASC
                    ) AS rn
             FROM attempts
             WHERE level = ? AND status = 'passed'
           ) b
           JOIN users u ON u.id = b.user_id
           WHERE b.rn = 1 AND u.is_active = 1
         ) ranked
         WHERE user_id = ?`
      )
      .get(level, userId) as UserBestRank | undefined;
  }

  getUserLog(userId: number): UserLogEntry[] {
    return this.db
      .prepare(
        `SELECT a.id, a.level, a.status, a.started_at, a.finished_at, a.total_score,
                (SELECT COUNT(*) FROM rounds r WHERE r.attempt_id = a.id) AS rounds_played
         FROM attempts a
         WHERE a.user_id = ?
         ORDER BY a.started_at DESC
         LIMIT 100`
      )
      .all(userId) as UserLogEntry[];
  }

  listUsers(): AdminUserSummary[] {
    const users = this.db
      .prepare('SELECT id, username, role, is_active, token_version, created_at FROM users ORDER BY created_at DESC')
      .all() as Array<{
        id: number;
        username: string;
        role: UserRole;
        is_active: number;
        token_version: number;
        created_at: number;
      }>;

    const gemRows = this.db
      .prepare('SELECT user_id, COUNT(*) AS cnt FROM player_gems GROUP BY user_id')
      .all() as Array<{ user_id: number; cnt: number }>;
    const gemMap = new Map(gemRows.map((g) => [g.user_id, g.cnt]));

    const bestRows = this.db
      .prepare(
        `SELECT user_id, level, MAX(total_score) AS best_score
         FROM attempts
         WHERE status = 'passed'
         GROUP BY user_id, level`
      )
      .all() as Array<{ user_id: number; level: number; best_score: number }>;

    const bestMap = new Map<number, Record<number, number | null>>();
    for (const row of bestRows) {
      const current = bestMap.get(row.user_id) ?? { 1: null, 2: null, 3: null, 4: null, 5: null };
      current[row.level] = row.best_score;
      bestMap.set(row.user_id, current);
    }

    return users.map((u) => ({
      id: u.id,
      username: u.username,
      role: u.role,
      is_active: u.is_active === 1,
      token_version: u.token_version,
      created_at: u.created_at,
      gem_count: gemMap.get(u.id) ?? 0,
      best_scores: bestMap.get(u.id) ?? { 1: null, 2: null, 3: null, 4: null, 5: null },
    }));
  }

  removeBoardEntry(attemptId: number): boolean {
    // Setting status to 'abandoned' removes the attempt from leaderboard rankings
    // while preserving the foreign key from player_gems(attempt_id).
    const info = this.db
      .prepare(
        `UPDATE attempts
         SET status = 'abandoned'
         WHERE id = ? AND status = 'passed'`
      )
      .run(attemptId);
    return info.changes > 0;
  }

  getAdminStats(): {
    totalUsers: number;
    activeUsers: number;
    totalGemsAwarded: number;
    levels: AdminLevelStat[];
  } {
    const userCounts = this.db
      .prepare(
        `SELECT COUNT(*) AS total_users,
                SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users
         FROM users`
      )
      .get() as { total_users: number; active_users: number | null };

    const gemCount = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM player_gems')
      .get() as { cnt: number };

    const levelRows = this.db
      .prepare(
        `SELECT level,
                COUNT(*) AS total_attempts,
                SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) AS passed_attempts,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_attempts,
                SUM(CASE WHEN status = 'abandoned' THEN 1 ELSE 0 END) AS abandoned_attempts,
                AVG(CASE WHEN status = 'passed' THEN total_score ELSE NULL END) AS avg_passed_score
         FROM attempts
         GROUP BY level
         ORDER BY level ASC`
      )
      .all() as Array<{
        level: number;
        total_attempts: number;
        passed_attempts: number;
        failed_attempts: number;
        abandoned_attempts: number;
        avg_passed_score: number | null;
      }>;

    const rowMap = new Map(levelRows.map((r) => [r.level, r]));
    const levels: AdminLevelStat[] = [1, 2, 3, 4, 5].map((lvl) => {
      const r = rowMap.get(lvl);
      const total = r?.total_attempts ?? 0;
      const passed = r?.passed_attempts ?? 0;
      return {
        level: lvl,
        total_attempts: total,
        passed_attempts: passed,
        failed_attempts: r?.failed_attempts ?? 0,
        abandoned_attempts: r?.abandoned_attempts ?? 0,
        pass_rate: total > 0 ? Math.round((passed / total) * 100) : 0,
        average_passed_score: Math.round(r?.avg_passed_score ?? 0),
      };
    });

    return {
      totalUsers: userCounts.total_users,
      activeUsers: userCounts.active_users ?? 0,
      totalGemsAwarded: gemCount.cnt,
      levels,
    };
  }
}
