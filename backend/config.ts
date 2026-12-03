import { config as loadEnvironment } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const backendRoot = fileURLToPath(new URL('.', import.meta.url));
loadEnvironment({ path: resolve(backendRoot, '.env'), quiet: true });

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

export function getLevelConfig(level: number): LevelConfig | undefined {
  return LEVELS.find((item) => item.level === level);
}

export const SCORING_CONFIG = {
  pointsPerCorrectAnswer: 100,
  maxSpeedBonus: 50,
  completionBonus: 100,
} as const;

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

export function loadConfig(): AppConfig {
  const bcryptParsed = Number(process.env.BCRYPT_COST ?? 10);

  const bcryptCost = Number.isFinite(bcryptParsed) && bcryptParsed >= 10 ? bcryptParsed : 10;

  return {
    port: Number(process.env.PORT ?? 3001),
    databasePath: resolve(backendRoot, process.env.DATABASE_PATH ?? './data/ocean_recall.db'),
    jwtSecret: process.env.JWT_SECRET ?? 'ocean-recall-dev-jwt-secret-change-in-prod',
    csrfSecret: process.env.CSRF_SECRET ?? 'ocean-recall-dev-csrf-secret-change-in-prod',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '2h',
    bcryptCost,
    // VIDEO T3.0 | Fish API URL and timeout config.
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
