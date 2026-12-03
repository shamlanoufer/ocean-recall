// VIDEO T2.1 | Typed event payloads are checked at compile time, not at runtime.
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

export class EventBus {
  private listeners = new Map<DomainEventName, Set<EventHandler<any>>>();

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

  // VIDEO T2.3 | Synchronous listener errors are caught; slow listeners still delay requests.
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

  clear(): void {
    this.listeners.clear();
  }
}

export function registerAuditSubscribers(bus: EventBus, silent = false): void {
  if (silent) return;
  // VIDEO T2.4 | Audit subscriber reacts to the event; console logging is not durable delivery.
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
