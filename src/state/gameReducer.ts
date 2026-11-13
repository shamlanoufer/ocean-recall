/**
 * @fileoverview Client-side Event-Driven Finite-State Machine (`useReducer`).
 * Models every valid phase of a Memory Challenge dive and guards transitions
 * against stale timer callbacks, wrong-round dispatches, and duplicate submissions.
 */
import type { RoundAnswerResponse, RoundStartResponse } from '../types/game';

/** Exhaustive set of mutually exclusive UI states during an active dive. */
export type ChallengePhase =
  | 'IDLE'
  | 'LOADING_ROUND'
  | 'OBSERVING'
  | 'ANSWERING'
  | 'SUBMITTING'
  | 'ROUND_PASSED'
  | 'LEVEL_PASSED'
  | 'LEVEL_FAILED'
  | 'ERROR';

/** Immutable snapshot of the current dive attempt and active round. */
export interface ChallengeState {
  phase: ChallengePhase;
  attemptId: number | null;
  level: number;
  currentRound: RoundStartResponse | null;
  phaseStartedAtMs: number;
  lastResult: RoundAnswerResponse | null;
  runningScore: number;
  errorMessage: string | null;
  errorCode: string | null;
}

/** Discriminated union of UI, timer, and API events processed by `challengeReducer`. */
export type ChallengeAction =
  | { type: 'RESET'; level: number }
  | { type: 'START_LOADING'; attemptId: number | null; level: number }
  | { type: 'ROUND_LOADED'; round: RoundStartResponse; nowMs: number }
  | { type: 'OBSERVATION_ENDED'; roundId: number; nowMs: number }
  | { type: 'SUBMIT_STARTED'; roundId: number }
  | { type: 'ANSWER_SCORED'; roundId: number; result: RoundAnswerResponse }
  | { type: 'DEADLINE_EXPIRED'; roundId: number }
  | { type: 'API_ERROR'; message: string; code?: string };

/** Builds a clean initial state before starting Round 1 of a level. */
export function createInitialChallengeState(level: number): ChallengeState {
  return {
    phase: 'IDLE',
    attemptId: null,
    level,
    currentRound: null,
    phaseStartedAtMs: 0,
    lastResult: null,
    runningScore: 0,
    errorMessage: null,
    errorCode: null,
  };
}

/**
 * Finite-state reducer for the Memory Challenge screen (FR-UI-03 & FR-GAME-09).
 * Strictly ignores stale timer events, wrong-round transitions, and duplicate submissions.
 */
export function challengeReducer(
  state: ChallengeState,
  action: ChallengeAction
): ChallengeState {
  switch (action.type) {
    case 'RESET':
      return createInitialChallengeState(action.level);

    case 'START_LOADING':
      if (state.phase === 'LOADING_ROUND' || state.phase === 'SUBMITTING') {
        return state;
      }
      return {
        ...state,
        phase: 'LOADING_ROUND',
        attemptId: action.attemptId ?? state.attemptId,
        level: action.level,
        errorMessage: null,
        errorCode: null,
      };

    case 'ROUND_LOADED':
      if (state.phase !== 'LOADING_ROUND' && state.phase !== 'IDLE') {
        return state;
      }
      return {
        ...state,
        phase: 'OBSERVING',
        attemptId: action.round.attemptId,
        level: action.round.level,
        currentRound: action.round,
        phaseStartedAtMs: action.nowMs,
        lastResult: null,
        errorMessage: null,
        errorCode: null,
      };

    case 'OBSERVATION_ENDED':
      if (
        state.phase !== 'OBSERVING' ||
        !state.currentRound ||
        state.currentRound.roundId !== action.roundId
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'ANSWERING',
        phaseStartedAtMs: action.nowMs,
      };

    case 'SUBMIT_STARTED':
      if (
        state.phase !== 'ANSWERING' ||
        !state.currentRound ||
        state.currentRound.roundId !== action.roundId
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'SUBMITTING',
      };

    case 'DEADLINE_EXPIRED':
      if (
        state.phase !== 'ANSWERING' ||
        !state.currentRound ||
        state.currentRound.roundId !== action.roundId
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'SUBMITTING',
      };

    case 'ANSWER_SCORED': {
      if (
        (state.phase !== 'SUBMITTING' && state.phase !== 'ANSWERING') ||
        !state.currentRound ||
        state.currentRound.roundId !== action.roundId
      ) {
        return state;
      }

      const { result } = action;
      if (result.attemptStatus === 'passed') {
        return {
          ...state,
          phase: 'LEVEL_PASSED',
          lastResult: result,
          runningScore: result.totalScore,
        };
      }
      if (result.attemptStatus === 'failed') {
        return {
          ...state,
          phase: 'LEVEL_FAILED',
          lastResult: result,
          runningScore: result.totalScore,
        };
      }
      return {
        ...state,
        phase: 'ROUND_PASSED',
        lastResult: result,
        runningScore: result.totalScore,
      };
    }

    case 'API_ERROR':
      return {
        ...state,
        phase: 'ERROR',
        errorMessage: action.message,
        errorCode: action.code ?? 'API_ERROR',
      };

    default:
      return state;
  }
}
