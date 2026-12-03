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

export interface CreateAppOptions {
  config?: AppConfig;
  store?: DataStore;
  puzzleProvider?: FishPuzzleProvider;
  eventBus?: EventBus;
  silentEvents?: boolean;
}

export interface AppContext {
  app: Express;
  store: DataStore;
  authService: AuthService;
  gameService: GameService;
  eventBus: EventBus;
  config: AppConfig;
}

// VIDEO T1.1 | Composition root: construct dependencies and inject them into services.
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

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  app.use('/api', csrfProtection(config));
  app.use('/api', createApiRouter({ store, authService, gameService, config }));

  return { app, store, authService, gameService, eventBus, config };
}
