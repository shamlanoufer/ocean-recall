/**
 * @fileoverview Express application factory and dependency-injection container.
 * Demonstrates Low Coupling and High Cohesion by assembling independent modules
 * (SQLite DataStore, FishPuzzleProvider, EventBus, AuthService, GameService, and Router)
 * behind clean interfaces that can be swapped for in-memory stubs during automated testing.
 */
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { AuthService } from './AuthService.js';
import { loadConfig, type AppConfig } from './config.js';
import { EventBus, registerAuditSubscribers } from './events.js';
import { HttpFishPuzzleProvider, type FishPuzzleProvider } from './FishPuzzleProvider.js';
import { GameService } from './GameService.js';
import { createApiRouter } from './routes.js';
import { csrfProtection } from './security.js';
import { SqliteStore, type DataStore } from './store.js';

/** Optional overrides used primarily by integration tests to inject in-memory fakes. */
export interface CreateAppOptions {
  config?: AppConfig;
  store?: DataStore;
  puzzleProvider?: FishPuzzleProvider;
  eventBus?: EventBus;
  silentEvents?: boolean;
}

/** Returned handles exposing the configured Express app and core services. */
export interface AppContext {
  app: Express;
  store: DataStore;
  authService: AuthService;
  gameService: GameService;
  eventBus: EventBus;
  config: AppConfig;
}

/**
 * Constructs and wires the complete Express API application.
 * Security middleware order: trust-proxy -> bounded JSON body parser -> cookies -> CSRF check -> API routes.
 */
export function createApp(options: CreateAppOptions = {}): AppContext {
  const config = options.config ?? loadConfig();
  const store = options.store ?? new SqliteStore(config.databasePath);
  const puzzleProvider =
    options.puzzleProvider ?? new HttpFishPuzzleProvider(config.fishApiUrl, config.fishApiTimeoutMs);
  const eventBus = options.eventBus ?? new EventBus();
  registerAuditSubscribers(eventBus, options.silentEvents ?? false);

  const authService = new AuthService(store, config);
  const gameService = new GameService(store, puzzleProvider, eventBus, config);

  const app = express();
  // Trust the first reverse-proxy hop (e.g., Cloud Run / nginx) for client IP and TLS metadata.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());
  // Enforce CSRF verification on all state-changing /api requests before routing.
  app.use('/api', csrfProtection(config));
  app.use('/api', createApiRouter({ store, authService, gameService, config }));

  return { app, store, authService, gameService, eventBus, config };
}
