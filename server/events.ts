/**
 * @fileoverview Strongly typed in-process Event Bus for domain events.
 * Supports the Event-Driven Programming theme by decoupling core gameplay scoring
 * (`GameService`) from downstream side effects such as audit logging and telemetry.
 */

/** Strongly typed map linking every domain event name to its immutable payload schema. */
export interface DomainEventMap {
  'round.scored': {
    attemptId: number;
    userId: number;
    level: number;
    roundNumber: number;
    fishCorrect: boolean;
    chestsCorrect: boolean | null;
    timedOut: boolean;
    pointsCorrect: number;
    speedPoints: number;
    timestamp: number;
  };
  'level.failed': {
    attemptId: number;
    userId: number;
    level: number;
    roundNumber: number;
    reason: 'wrong_answer' | 'timed_out';
    totalScore: number;
    timestamp: number;
  };
  'level.completed': {
    attemptId: number;
    userId: number;
    level: number;
    totalScore: number;
    finishedAt: number;
  };
  'gem.awarded': {
    attemptId: number;
    userId: number;
    level: number;
    gemName: string;
    awardedAt: number;
  };
}

export type DomainEventName = keyof DomainEventMap;
export type EventHandler<K extends DomainEventName> = (payload: DomainEventMap[K]) => void;

/**
 * In-process Event Bus supporting decoupled domain event publishing and subscription (FR-EVT-01 / FR-EVT-02).
 * Publishers emit events without knowing which subscribers are listening, keeping module coupling low.
 */
export class EventBus {
  private listeners = new Map<DomainEventName, Set<EventHandler<any>>>();

  /**
   * Registers a handler for a specific domain event and returns an unsubscribe cleanup function.
   */
  subscribe<K extends DomainEventName>(event: K, handler: EventHandler<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  /**
   * Synchronously dispatches an event to all registered listeners.
   * Wraps each subscriber in a try/catch so a failing listener never breaks gameplay scoring.
   */
  publish<K extends DomainEventName>(event: K, payload: DomainEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of set) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[EventBus] Subscriber error for "${event}":`, err);
      }
    }
  }

  /** Removes all active event subscriptions (useful for test isolation). */
  clear(): void {
    this.listeners.clear();
  }
}

/**
 * Attaches structured server-side audit log listeners for all gameplay lifecycle events.
 * @param silent Disables console output during automated test runs.
 */
export function registerAuditSubscribers(bus: EventBus, silent = false): void {
  if (silent) return;
  bus.subscribe('round.scored', (payload) => {
    console.info(
      `[EventBus] round.scored user=${payload.userId} attempt=${payload.attemptId} level=${payload.level} round=${payload.roundNumber} pts=${payload.pointsCorrect + payload.speedPoints}`
    );
  });
  bus.subscribe('level.failed', (payload) => {
    console.info(
      `[EventBus] attempt_ended user=${payload.userId} attempt=${payload.attemptId} level=${payload.level} outcome=${payload.reason}`
    );
  });
  bus.subscribe('level.completed', (payload) => {
    console.info(
      `[EventBus] level.completed user=${payload.userId} attempt=${payload.attemptId} level=${payload.level} score=${payload.totalScore}`
    );
  });
  bus.subscribe('gem.awarded', (payload) => {
    console.info(
      `[EventBus] gem.awarded user=${payload.userId} level=${payload.level} gem="${payload.gemName}"`
    );
  });
}
