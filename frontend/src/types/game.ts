/**
 * @fileoverview Shared TypeScript Data Transfer Object (DTO) contracts consumed by
 * the frontend API client, state reducer, and page components.
 * Mirrors the sanitized JSON payloads emitted by the Express backend.
 */
export type UserRole = 'player' | 'admin';

/** Sanitized authenticated explorer identity (never includes credential hashes). */
export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
}

/** Rule and UI metadata for one of the five Ocean Recall expedition regions. */
export interface LevelConfig {
  level: number;
  title: string;
  region: string;
  depthLabel: string;
  gemName: string;
  gemShortName: string;
  description: string;
  rounds: number;
  observeMs: number;
  answerLimitMs: number | null;
  bonusWindowMs: number;
  asksForChests: boolean;
  maxScore: number;
}

export interface PlayerGem {
  level: number;
  gemName: string;
  gemShortName: string;
  awardedAt: number;
  attemptId: number;
}

export interface ProgressSnapshot {
  gems: PlayerGem[];
  unlockedLevels: number[];
  allGemsCollected: boolean;
  totalBestScore: number;
  bestScoresByLevel: Record<number, number | null>;
}

export interface AttemptStartResponse {
  attemptId: number;
  level: number;
  title: string;
  region: string;
  totalRounds: number;
  observeMs: number;
  answerLimitMs: number | null;
  asksForChests: boolean;
}

export interface RoundStartResponse {
  attemptId: number;
  roundId: number;
  roundNumber: number;
  totalRounds: number;
  level: number;
  observeMs: number;
  answerLimitMs: number | null;
  bonusWindowMs: number;
  asksForChests: boolean;
  imageBase64: string;
}

export interface RoundAnswerResponse {
  roundNumber: number;
  totalRounds: number;
  attemptStatus: 'in_progress' | 'passed' | 'failed';
  timedOut: boolean;
  fishCorrect: boolean;
  chestsCorrect: boolean | null;
  expectedFish: number;
  expectedChests: number | null;
  givenFish: number | null;
  givenChests: number | null;
  pointsCorrect: number;
  speedPoints: number;
  totalAnswerPoints?: number;
  totalSpeedPoints?: number;
  completionBonus: number;
  totalScore: number;
  gemAwarded: boolean;
  gemName: string;
  nextLevelUnlocked: number | null;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  score: number;
}

export interface LeaderboardResponse {
  level: number;
  entries: LeaderboardEntry[];
  currentUserEntry: LeaderboardEntry | null;
}

export interface UserLogEntry {
  id: number;
  level: number;
  status: 'in_progress' | 'passed' | 'failed' | 'abandoned';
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

export interface AdminLeaderboardEntry {
  rank: number;
  attemptId: number;
  userId: number;
  username: string;
  score: number;
  finishedAt: number;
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

export interface AdminStatsResponse {
  totalUsers: number;
  activeUsers: number;
  totalGemsAwarded: number;
  levels: AdminLevelStat[];
}
