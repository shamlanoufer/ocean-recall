/**
 * @fileoverview Server-authoritative gameplay orchestration and scoring service.
 * Enforces sequential level unlocking, fetches puzzles via `FishPuzzleProvider` without
 * exposing expected answers to clients, scores answers strictly server-side, and emits
 * decoupled domain events onto `EventBus`.
 */
import {
  getLevelConfig,
  LEVELS,
  SCORING_CONFIG,
  type AppConfig,
  type LevelConfig,
} from './config.js';
import type { EventBus } from './events.js';
import type { FishPuzzleProvider } from './FishPuzzleProvider.js';
import type { DataStore, RoundRecord } from './store.js';

/** Domain error raised when gameplay state, permissions, or inputs are invalid. */
export class GameError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = 'GameError';
  }
}

export interface ScoreRoundParams {
  levelConfig: LevelConfig;
  expectedFish: number;
  expectedChests: number | null;
  givenFish: number;
  givenChests: number | null;
  observeEndsAt: number;
  answeredAt: number;
  deadlineToleranceMs: number;
}

export interface ScoreRoundResult {
  timedOut: boolean;
  fishCorrect: boolean;
  chestsCorrect: boolean | null;
  allCorrect: boolean;
  pointsCorrect: number;
  speedPoints: number;
  roundPoints: number;
}

/**
 * Pure server-side scoring formula (SRS §3.3 & FR-SCORE-01..05).
 * Exported directly so automated unit tests can verify exact level maximums:
 * 250, 850, 850, 1350, 1350.
 */
export function calculateRoundScore(params: ScoreRoundParams): ScoreRoundResult {
  const {
    levelConfig,
    expectedFish,
    expectedChests,
    givenFish,
    givenChests,
    observeEndsAt,
    answeredAt,
    deadlineToleranceMs,
  } = params;

  const elapsedAnswerMs = Math.max(0, answeredAt - observeEndsAt);

  // Enforce answer deadline in Levels 3-5 with configurable network tolerance.
  if (
    levelConfig.answerLimitMs !== null &&
    answeredAt > observeEndsAt + levelConfig.answerLimitMs + deadlineToleranceMs
  ) {
    return {
      timedOut: true,
      fishCorrect: false,
      chestsCorrect: levelConfig.asksForChests ? false : null,
      allCorrect: false,
      pointsCorrect: 0,
      speedPoints: 0,
      roundPoints: 0,
    };
  }

  const fishCorrect = givenFish === expectedFish;
  const chestsCorrect = levelConfig.asksForChests
    ? givenChests !== null && givenChests === expectedChests
    : null;

  const allCorrect = fishCorrect && (chestsCorrect === null || chestsCorrect === true);

  let pointsCorrect = 0;
  if (fishCorrect) pointsCorrect += SCORING_CONFIG.pointsPerCorrectAnswer;
  if (chestsCorrect === true) pointsCorrect += SCORING_CONFIG.pointsPerCorrectAnswer;

  let speedPoints = 0;
  if (allCorrect) {
    const allowedMs = levelConfig.answerLimitMs ?? levelConfig.bonusWindowMs;
    const remainingMs = Math.max(0, Math.min(allowedMs, allowedMs - elapsedAnswerMs));
    speedPoints = Math.floor((SCORING_CONFIG.maxSpeedBonus * remainingMs) / allowedMs);
  }

  return {
    timedOut: false,
    fishCorrect,
    chestsCorrect,
    allCorrect,
    pointsCorrect,
    speedPoints,
    roundPoints: pointsCorrect + speedPoints,
  };
}

/** Aggregated player progression summary returned to the Expedition Map and Finale views. */
export interface ProgressSnapshot {
  gems: Array<{
    level: number;
    gemName: string;
    gemShortName: string;
    awardedAt: number;
    attemptId: number;
  }>;
  unlockedLevels: number[];
  allGemsCollected: boolean;
  totalBestScore: number;
  bestScoresByLevel: Record<number, number | null>;
}

/**
 * Coordinates level attempts, puzzle rounds, answer evaluation, and gem progression.
 */
export class GameService {
  constructor(
    private readonly store: DataStore,
    private readonly puzzleProvider: FishPuzzleProvider,
    private readonly eventBus: EventBus,
    private readonly config: AppConfig
  ) {}

  /** Computes which levels are unlocked, held Memory Gems, and best scores per level. */
  getProgress(userId: number): ProgressSnapshot {
    const gemRows = this.store.getGems(userId);
    const heldSet = new Set(gemRows.map((g) => g.level));

    const unlockedLevels = LEVELS.filter(
      (lvl) => lvl.level === 1 || heldSet.has(lvl.level - 1)
    ).map((lvl) => lvl.level);

    const log = this.store.getUserLog(userId);
    const bestScoresByLevel: Record<number, number | null> = {
      1: null,
      2: null,
      3: null,
      4: null,
      5: null,
    };

    for (const entry of log) {
      if (entry.status !== 'passed') continue;
      const currentBest = bestScoresByLevel[entry.level];
      if (currentBest === null || entry.total_score > currentBest) {
        bestScoresByLevel[entry.level] = entry.total_score;
      }
    }

    const totalBestScore = Object.values(bestScoresByLevel).reduce<number>(
      (sum, val) => sum + (val ?? 0),
      0
    );

    const gems = gemRows.map((g) => {
      const cfg = getLevelConfig(g.level)!;
      return {
        level: g.level,
        gemName: cfg.gemName,
        gemShortName: cfg.gemShortName,
        awardedAt: g.awarded_at,
        attemptId: g.attempt_id,
      };
    });

    return {
      gems,
      unlockedLevels,
      allGemsCollected: heldSet.size === LEVELS.length,
      totalBestScore,
      bestScoresByLevel,
    };
  }

  /**
   * Starts a new dive attempt after verifying the explorer has earned the previous level's gem.
   * Any prior `in_progress` attempt is automatically marked `abandoned` by `store.createAttempt`.
   */
  startAttempt(userId: number, level: number) {
    const levelCfg = getLevelConfig(level);
    if (!levelCfg) {
      throw new GameError('Invalid level requested.', 400, 'INVALID_LEVEL');
    }

    if (level > 1) {
      const gems = this.store.getGems(userId);
      const hasPrevGem = gems.some((g) => g.level === level - 1);
      if (!hasPrevGem) {
        throw new GameError(
          `You must earn the Level ${level - 1} gem before diving into Level ${level}.`,
          403,
          'LEVEL_LOCKED'
        );
      }
    }

    const attempt = this.store.createAttempt(userId, level);
    return {
      attemptId: attempt.id,
      level: levelCfg.level,
      title: levelCfg.title,
      region: levelCfg.region,
      totalRounds: levelCfg.rounds,
      observeMs: levelCfg.observeMs,
      answerLimitMs: levelCfg.answerLimitMs,
      asksForChests: levelCfg.asksForChests,
    };
  }

  /**
   * Fetches the next Fish Game API puzzle for an active attempt, persists expected counts
   * server-side, and returns only the Base64 image and timing rules to the client.
   */
  async startRound(userId: number, attemptId: number) {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new GameError('Attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
    }
    if (attempt.user_id !== userId) {
      throw new GameError('You cannot access another explorer’s attempt.', 403, 'FORBIDDEN');
    }
    if (attempt.status !== 'in_progress') {
      throw new GameError('This attempt has already ended.', 409, 'ATTEMPT_NOT_ACTIVE');
    }

    const levelCfg = getLevelConfig(attempt.level)!;
    const unFinishedRound = attempt.rounds.find(
      (r) => r.status === 'observing' || r.status === 'awaiting_answer'
    );
    if (unFinishedRound) {
      throw new GameError(
        `Round ${unFinishedRound.round_number} must be answered before starting the next round.`,
        409,
        'ROUND_IN_PROGRESS'
      );
    }

    const nextRoundNumber = attempt.rounds.length + 1;
    if (nextRoundNumber > levelCfg.rounds) {
      throw new GameError('All rounds for this attempt have already been started.', 409, 'NO_MORE_ROUNDS');
    }

    // Call Fish Game API strictly from the backend. If this fails, no round is inserted
    // and the attempt is not penalised (FR-GAME-12).
    const puzzle = await this.puzzleProvider.fetchPuzzle();
    const observeStartedAt = Date.now();
    const observeEndsAt = observeStartedAt + levelCfg.observeMs;

    const round = this.store.createRound(attempt.id, {
      round_number: nextRoundNumber,
      expected_fish: puzzle.fish,
      expected_chests: levelCfg.asksForChests ? puzzle.chest : null,
      observe_ms: levelCfg.observeMs,
      answer_limit_ms: levelCfg.answerLimitMs,
      observe_started_at: observeStartedAt,
      observe_ends_at: observeEndsAt,
    });

    // Return image as Base64 only — never include expected counts (FR-GAME-03).
    return {
      attemptId: attempt.id,
      roundId: round.id,
      roundNumber: round.round_number,
      totalRounds: levelCfg.rounds,
      level: levelCfg.level,
      observeMs: levelCfg.observeMs,
      answerLimitMs: levelCfg.answerLimitMs,
      bonusWindowMs: levelCfg.bonusWindowMs,
      asksForChests: levelCfg.asksForChests,
      imageBase64: puzzle.imageBase64,
    };
  }

  /**
   * Validates ownership, round ordering, and anti-duplicate submission guards, then scores
   * the player's counts, emits domain events (`round.scored`, `level.failed`/`level.completed`,
   * `gem.awarded`), and updates the attempt status in SQLite.
   */
  submitAnswer(
    userId: number,
    attemptId: number,
    roundNumber: number,
    givenFishRaw: unknown,
    givenChestsRaw: unknown
  ) {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new GameError('Attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
    }
    if (attempt.user_id !== userId) {
      throw new GameError('You cannot submit answers for another explorer.', 403, 'FORBIDDEN');
    }
    if (attempt.status !== 'in_progress') {
      throw new GameError('This attempt is no longer active.', 409, 'ATTEMPT_NOT_ACTIVE');
    }

    const levelCfg = getLevelConfig(attempt.level)!;
    const round: RoundRecord | undefined = attempt.rounds.find(
      (r) => r.round_number === roundNumber
    );

    if (!round) {
      throw new GameError('Round not found for this attempt.', 404, 'ROUND_NOT_FOUND');
    }
    if (round.status === 'scored' || round.status === 'timed_out') {
      throw new GameError('This round has already been scored.', 409, 'DUPLICATE_SUBMISSION');
    }

    const latestRound = attempt.rounds[attempt.rounds.length - 1];
    if (!latestRound || latestRound.round_number !== roundNumber) {
      throw new GameError('Answer submitted for an inactive round.', 409, 'WRONG_ROUND');
    }

    if (
      typeof givenFishRaw !== 'number' ||
      !Number.isInteger(givenFishRaw) ||
      givenFishRaw < 0 ||
      givenFishRaw > 999
    ) {
      throw new GameError('Fish count must be a non-negative integer.', 400, 'INVALID_ANSWER');
    }

    let givenChests: number | null = null;
    if (levelCfg.asksForChests) {
      if (
        typeof givenChestsRaw !== 'number' ||
        !Number.isInteger(givenChestsRaw) ||
        givenChestsRaw < 0 ||
        givenChestsRaw > 999
      ) {
        throw new GameError('Chest count must be a non-negative integer.', 400, 'INVALID_ANSWER');
      }
      givenChests = givenChestsRaw;
    }

    const answeredAt = Date.now();
    const score = calculateRoundScore({
      levelConfig: levelCfg,
      expectedFish: round.expected_fish,
      expectedChests: round.expected_chests,
      givenFish: givenFishRaw,
      givenChests,
      observeEndsAt: round.observe_ends_at,
      answeredAt,
      deadlineToleranceMs: this.config.deadlineToleranceMs,
    });

    this.store.recordAnswer(round.id, {
      answered_at: answeredAt,
      given_fish: score.timedOut ? null : givenFishRaw,
      given_chests: score.timedOut ? null : givenChests,
      fish_correct: score.fishCorrect ? 1 : 0,
      chests_correct: score.chestsCorrect === null ? null : score.chestsCorrect ? 1 : 0,
      points_correct: score.pointsCorrect,
      speed_points: score.speedPoints,
      status: score.timedOut ? 'timed_out' : 'scored',
    });

    const previousPoints = attempt.rounds.reduce(
      (sum, r) => sum + r.points_correct + r.speed_points,
      0
    );
    const runningScore = previousPoints + score.roundPoints;

    this.eventBus.publish('round.scored', {
      attemptId: attempt.id,
      userId,
      level: levelCfg.level,
      roundNumber,
      fishCorrect: score.fishCorrect,
      chestsCorrect: score.chestsCorrect,
      timedOut: score.timedOut,
      pointsCorrect: score.pointsCorrect,
      speedPoints: score.speedPoints,
      timestamp: answeredAt,
    });

    // Immediate failure rule: any wrong answer or timeout fails the attempt immediately.
    if (!score.allCorrect) {
      const { attempt: closed } = this.store.finishAttempt(attempt.id, 'failed', runningScore);

      this.eventBus.publish('level.failed', {
        attemptId: attempt.id,
        userId,
        level: levelCfg.level,
        roundNumber,
        reason: score.timedOut ? 'timed_out' : 'wrong_answer',
        totalScore: closed.total_score,
        timestamp: answeredAt,
      });

      return {
        roundNumber,
        totalRounds: levelCfg.rounds,
        attemptStatus: 'failed' as const,
        timedOut: score.timedOut,
        fishCorrect: score.fishCorrect,
        chestsCorrect: score.chestsCorrect,
        expectedFish: round.expected_fish,
        expectedChests: round.expected_chests,
        givenFish: score.timedOut ? null : givenFishRaw,
        givenChests: score.timedOut ? null : givenChests,
        pointsCorrect: score.pointsCorrect,
        speedPoints: score.speedPoints,
        completionBonus: 0,
        totalScore: closed.total_score,
        gemAwarded: false,
        gemName: levelCfg.gemName,
        nextLevelUnlocked: null,
      };
    }

    // Check if this was the final round of the level.
    if (roundNumber === levelCfg.rounds) {
      const completionBonus = SCORING_CONFIG.completionBonus;
      const finalTotal = runningScore + completionBonus;
      const { attempt: closed, gemAwarded } = this.store.finishAttempt(
        attempt.id,
        'passed',
        finalTotal
      );

      this.eventBus.publish('level.completed', {
        attemptId: attempt.id,
        userId,
        level: levelCfg.level,
        totalScore: closed.total_score,
        finishedAt: closed.finished_at ?? answeredAt,
      });

      if (gemAwarded) {
        this.eventBus.publish('gem.awarded', {
          attemptId: attempt.id,
          userId,
          level: levelCfg.level,
          gemName: levelCfg.gemName,
          awardedAt: closed.finished_at ?? answeredAt,
        });
      }

      const updatedAttempt = this.store.getAttempt(attempt.id)!;
      const totalAnswerPoints = updatedAttempt.rounds.reduce((s, r) => s + r.points_correct, 0);
      const totalSpeedPoints = updatedAttempt.rounds.reduce((s, r) => s + r.speed_points, 0);

      return {
        roundNumber,
        totalRounds: levelCfg.rounds,
        attemptStatus: 'passed' as const,
        timedOut: false,
        fishCorrect: true,
        chestsCorrect: score.chestsCorrect,
        expectedFish: round.expected_fish,
        expectedChests: round.expected_chests,
        givenFish: givenFishRaw,
        givenChests,
        pointsCorrect: score.pointsCorrect,
        speedPoints: score.speedPoints,
        totalAnswerPoints,
        totalSpeedPoints,
        completionBonus,
        totalScore: closed.total_score,
        gemAwarded,
        gemName: levelCfg.gemName,
        nextLevelUnlocked: levelCfg.level < 5 ? levelCfg.level + 1 : null,
      };
    }

    return {
      roundNumber,
      totalRounds: levelCfg.rounds,
      attemptStatus: 'in_progress' as const,
      timedOut: false,
      fishCorrect: true,
      chestsCorrect: score.chestsCorrect,
      expectedFish: round.expected_fish,
      expectedChests: round.expected_chests,
      givenFish: givenFishRaw,
      givenChests,
      pointsCorrect: score.pointsCorrect,
      speedPoints: score.speedPoints,
      completionBonus: 0,
      totalScore: runningScore,
      gemAwarded: false,
      gemName: levelCfg.gemName,
      nextLevelUnlocked: null,
    };
  }

  /** Marks an active attempt as `abandoned` when the player exits a dive early. */
  abandonAttempt(userId: number, attemptId: number) {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new GameError('Attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
    }
    if (attempt.user_id !== userId) {
      throw new GameError('You cannot abandon another explorer’s attempt.', 403, 'FORBIDDEN');
    }
    const updated = this.store.abandonAttempt(attemptId);
    return { attemptId: updated?.id ?? attemptId, status: updated?.status ?? 'abandoned' };
  }
}
