/**
 * @fileoverview Centralized configuration, level rules, scoring constants, and environment loader.
 * Single source of truth shared across game logic, routes, and client metadata (/api/levels).
 */
import 'dotenv/config';

/** Declarative rule definition for one Ocean Recall expedition region/level. */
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
  /** Strict recall deadline in ms (Levels 3-5), or null for untimed recall (Levels 1-2). */
  answerLimitMs: number | null;
  /** Time window used to scale speed bonus points when a round is answered accurately. */
  bonusWindowMs: number;
  /** Whether the player must recall treasure chests in addition to fish counts. */
  asksForChests: boolean;
  /** Theoretical ceiling: (rounds * 100 * (asksForChests ? 2 : 1)) + (rounds * 50) + 100. */
  maxScore: number;
}

/**
 * Progressive 5-level difficulty table (SRS §3.2):
 * observation windows tighten (10s -> 4s), rounds expand (1 -> 5), and recall deadlines activate at Level 3.
 */
export const LEVELS: readonly LevelConfig[] = [
  {
    level: 1,
    title: 'First Glance',
    region: 'Coastal Shallows',
    depthLabel: 'REGION 01 · 12 m BELOW',
    gemName: 'Coastal Memory Gem',
    gemShortName: 'Coastal',
    description: 'Count the fish in sunlit shallow waters. Take your time to recall.',
    rounds: 1,
    observeMs: 10_000,
    answerLimitMs: null,
    bonusWindowMs: 15_000,
    asksForChests: false,
    maxScore: 250,
  },
  {
    level: 2,
    title: 'Hidden Treasure',
    region: 'Seagrass Meadow',
    depthLabel: 'REGION 02 · 35 m BELOW',
    gemName: 'Meadow Memory Gem',
    gemShortName: 'Meadow',
    description: 'Look closely. Remember both the fish and hidden treasure chests.',
    rounds: 3,
    observeMs: 8_000,
    answerLimitMs: null,
    bonusWindowMs: 15_000,
    asksForChests: true,
    maxScore: 850,
  },
  {
    level: 3,
    title: 'Memory Under Pressure',
    region: 'Coral Kingdom',
    depthLabel: 'REGION 03 · 85 m BELOW',
    gemName: 'Coral Memory Gem',
    gemShortName: 'Coral',
    description: 'Answer before your oxygen reserve runs out across three reef dives.',
    rounds: 3,
    observeMs: 8_000,
    answerLimitMs: 15_000,
    bonusWindowMs: 15_000,
    asksForChests: true,
    maxScore: 850,
  },
  {
    level: 4,
    title: 'Consecutive Dive',
    region: 'Deep Trench',
    depthLabel: 'REGION 04 · 240 m BELOW',
    gemName: 'Deep Ocean Gem',
    gemShortName: 'Deep Ocean',
    description: 'Shorter glimpses and tighter oxygen across five consecutive deep dives.',
    rounds: 5,
    observeMs: 6_000,
    answerLimitMs: 12_000,
    bonusWindowMs: 12_000,
    asksForChests: true,
    maxScore: 1350,
  },
  {
    level: 5,
    title: 'Ocean Recall Master',
    region: 'Lost Ocean Sanctuary',
    depthLabel: 'REGION 05 · 480 m BELOW',
    gemName: 'Ocean Memory Gem',
    gemShortName: 'Ocean Memory',
    description: 'Four seconds to observe, ten seconds to answer. Five flawless rounds win the final gem.',
    rounds: 5,
    observeMs: 4_000,
    answerLimitMs: 10_000,
    bonusWindowMs: 10_000,
    asksForChests: true,
    maxScore: 1350,
  },
] as const;

/** Looks up the immutable configuration for a given level number (1..5). */
export function getLevelConfig(level: number): LevelConfig | undefined {
  return LEVELS.find((item) => item.level === level);
}

/** Point values awarded for accuracy, speed, and level completion. */
export const SCORING_CONFIG = {
  pointsPerCorrectAnswer: 100,
  maxSpeedBonus: 50,
  completionBonus: 100,
} as const;

/** System and privilege identifiers blocked from public player registration. */
export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'root',
  'system',
  'moderator',
  'mod',
  'support',
  'oceanrecall',
  'null',
  'undefined',
  'anonymous',
  'guest',
  'api',
  'bot',
  'staff',
  'superuser',
]);

/** Substrings rejected during username validation to keep public leaderboards clean. */
export const BLOCKED_USERNAME_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'nigger',
  'faggot',
  'slut',
  'whore',
];

/** Runtime environment configuration for server, persistence, security, and external Fish API. */
export interface AppConfig {
  port: number;
  databasePath: string;
  jwtSecret: string;
  csrfSecret: string;
  jwtExpiresIn: string;
  bcryptCost: number;
  fishApiUrl: string;
  fishApiTimeoutMs: number;
  deadlineToleranceMs: number;
  adminUsername: string;
  adminPassword: string;
  isProduction: boolean;
}

/** Loads runtime configuration from environment variables with safe development defaults. */
export function loadConfig(): AppConfig {
  const bcryptParsed = Number(process.env.BCRYPT_COST ?? 10);
  // Enforce a minimum bcrypt work factor of 10 in live runtime (tests override explicitly).
  const bcryptCost = Number.isFinite(bcryptParsed) && bcryptParsed >= 10 ? bcryptParsed : 10;

  return {
    port: Number(process.env.PORT ?? 3000),
    databasePath: process.env.DATABASE_PATH ?? './data/ocean_recall.db',
    jwtSecret: process.env.JWT_SECRET ?? 'ocean-recall-dev-jwt-secret-change-in-prod',
    csrfSecret: process.env.CSRF_SECRET ?? 'ocean-recall-dev-csrf-secret-change-in-prod',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '2h',
    bcryptCost,
    fishApiUrl:
      process.env.FISH_API_URL ??
      'https://marcconrad.com/uob/fish/api.php?out=json&base64=yes',
    fishApiTimeoutMs: Number(process.env.FISH_API_TIMEOUT_MS ?? 5000),
    deadlineToleranceMs: Number(process.env.DEADLINE_TOLERANCE_MS ?? 500),
    adminUsername: process.env.ADMIN_USERNAME ?? 'ocean_admin',
    adminPassword: process.env.ADMIN_PASSWORD ?? 'AdminPassword123!',
    isProduction: process.env.NODE_ENV === 'production',
  };
}
