
import {describe,expect,it} from 'vitest';
import {challengeReducer,createInitialChallengeState} from '../src/state/gameReducer';

describe('Client challengeReducer State Machine (FR-UI-03, FR-GAME-09)', () => {
  const sampleRound = {
    attemptId: 1,
    roundId: 10,
    roundNumber: 1,
    totalRounds: 3,
    level: 2,
    observeMs: 8000,
    answerLimitMs: null,
    bonusWindowMs: 15000,
    asksForChests: true,
    imageBase64: 'data:image/png;base64,abc',
  };

  it('ignores stale OBSERVATION_ENDED events for wrong roundId or wrong phase', () => {
    let state = createInitialChallengeState(2);
    state = challengeReducer(state, { type: 'START_LOADING', attemptId: 1, level: 2 });
    state = challengeReducer(state, { type: 'ROUND_LOADED', round: sampleRound, nowMs: 1000 });
    expect(state.phase).toBe('OBSERVING');

    const afterStale = challengeReducer(state, {
      type: 'OBSERVATION_ENDED',
      roundId: 999,
      nowMs: 9000,
    });
    expect(afterStale.phase).toBe('OBSERVING');

    const answering = challengeReducer(state, {
      type: 'OBSERVATION_ENDED',
      roundId: 10,
      nowMs: 9000,
    });
    expect(answering.phase).toBe('ANSWERING');

    const submitting = challengeReducer(answering, { type: 'SUBMIT_STARTED', roundId: 10 });
    expect(submitting.phase).toBe('SUBMITTING');
    const duplicate = challengeReducer(submitting, { type: 'SUBMIT_STARTED', roundId: 10 });
    expect(duplicate).toBe(submitting);
  });
});
