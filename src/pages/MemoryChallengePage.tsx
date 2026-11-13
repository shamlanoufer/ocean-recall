/**
 * @fileoverview Interactive Memory Challenge screen executing the dive loop.
 * Uses `challengeReducer` (`useReducer`) for strict event-driven state transitions,
 * drives observation/recall countdowns from server-configured durations, syncs
 * Web Audio cross-fades to the `'pressure'` track on timed recalls, and reports
 * server-authoritative round outcomes.
 */
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Fish,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { oceanAudio } from '../audio/oceanAudio';
import { DialogueBox, type DialogueLine } from '../components/DialogueBox';
import { GemIcon } from '../components/GemIcon';
import { OceanBackdrop } from '../components/OceanBackdrop';
import { OxygenTank } from '../components/OxygenTank';
import { LEVEL_ARTWORK } from '../constants/assets';
import dialogueData from '../data/dialogue.json';
import { challengeReducer, createInitialChallengeState } from '../state/gameReducer';
import type { LevelConfig } from '../types/game';

interface MemoryChallengePageProps {
  levels: LevelConfig[];
  onProgressUpdated: () => Promise<void>;
}

/** Coordinates puzzle fetching, timed observation, hidden recall submission, and result screens. */
export function MemoryChallengePage({ levels, onProgressUpdated }: MemoryChallengePageProps) {
  const { levelId } = useParams();
  const navigate = useNavigate();
  const levelNum = Number(levelId);
  const levelCfg = levels.find((l) => l.level === levelNum);

  const [state, dispatch] = useReducer(
    challengeReducer,
    levelNum,
    createInitialChallengeState
  );

  const [fishCount, setFishCount] = useState(0);
  const [chestCount, setChestCount] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [resultDialogueDismissed, setResultDialogueDismissed] = useState(false);
  const mountedRef = useRef(true);
  const autoSubmittedRoundRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const startFreshAttempt = useCallback(async () => {
    if (!levelCfg) return;
    autoSubmittedRoundRef.current = null;
    setResultDialogueDismissed(false);
    dispatch({ type: 'RESET', level: levelCfg.level });
    dispatch({ type: 'START_LOADING', attemptId: null, level: levelCfg.level });

    try {
      const attempt = await api.startAttempt(levelCfg.level);
      const round = await api.startRound(attempt.attemptId);
      if (!mountedRef.current) return;
      setFishCount(0);
      setChestCount(0);
      setRemainingMs(round.observeMs);
      dispatch({ type: 'ROUND_LOADED', round, nowMs: Date.now() });
    } catch (err) {
      if (!mountedRef.current) return;
      const apiErr = err instanceof ApiError ? err : null;
      dispatch({
        type: 'API_ERROR',
        message: apiErr?.message ?? 'Failed to fetch puzzle from the Fish Game API.',
        code: apiErr?.code ?? 'FISH_API_ERROR',
      });
    }
  }, [levelCfg]);

  // Initial mount start
  useEffect(() => {
    void startFreshAttempt();
  }, [startFreshAttempt]);

  // Cross-fade between the region soundscape and timed-answer pressure track
  useEffect(() => {
    if (!levelCfg) return;
    const isTimedPressure =
      (state.phase === 'ANSWERING' || state.phase === 'SUBMITTING') &&
      levelCfg.answerLimitMs !== null;

    if (isTimedPressure) {
      oceanAudio.setSoundscape('pressure');
    } else {
      oceanAudio.setSoundscape(`level-${levelCfg.level}` as 'level-1' | 'level-2' | 'level-3' | 'level-4' | 'level-5');
    }
  }, [levelCfg, state.phase]);

  const loadNextRound = useCallback(async () => {
    if (!state.attemptId || !levelCfg) return;
    autoSubmittedRoundRef.current = null;
    dispatch({ type: 'START_LOADING', attemptId: state.attemptId, level: levelCfg.level });

    try {
      const round = await api.startRound(state.attemptId);
      if (!mountedRef.current) return;
      setFishCount(0);
      setChestCount(0);
      setRemainingMs(round.observeMs);
      dispatch({ type: 'ROUND_LOADED', round, nowMs: Date.now() });
    } catch (err) {
      if (!mountedRef.current) return;
      const apiErr = err instanceof ApiError ? err : null;
      dispatch({
        type: 'API_ERROR',
        message: apiErr?.message ?? 'Could not load the next puzzle.',
        code: apiErr?.code ?? 'FISH_API_ERROR',
      });
    }
  }, [state.attemptId, levelCfg]);

  const handleSubmit = useCallback(
    async (isTimeoutAuto = false) => {
      const round = state.currentRound;
      if (!round || !state.attemptId) return;
      if (state.phase !== 'ANSWERING') return;

      if (isTimeoutAuto) {
        dispatch({ type: 'DEADLINE_EXPIRED', roundId: round.roundId });
      } else {
        dispatch({ type: 'SUBMIT_STARTED', roundId: round.roundId });
      }

      try {
        const result = await api.submitAnswer(
          state.attemptId,
          round.roundNumber,
          fishCount,
          round.asksForChests ? chestCount : undefined
        );
        if (!mountedRef.current) return;
        dispatch({ type: 'ANSWER_SCORED', roundId: round.roundId, result });

        if (result.attemptStatus === 'passed') {
          oceanAudio.playLevelPassed();
          void onProgressUpdated();
        } else if (result.attemptStatus === 'failed') {
          oceanAudio.playLevelFailed();
        } else {
          oceanAudio.playRoundSuccess();
        }
      } catch (err) {
        if (!mountedRef.current) return;
        const apiErr = err instanceof ApiError ? err : null;
        dispatch({
          type: 'API_ERROR',
          message: apiErr?.message ?? 'Unable to submit your answer.',
          code: apiErr?.code ?? 'SUBMIT_ERROR',
        });
      }
    },
    [state.currentRound, state.attemptId, state.phase, fishCount, chestCount, onProgressUpdated]
  );

  const handleSubmitRef = useRef(handleSubmit);
  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  }, [handleSubmit]);

  // Server-duration-driven countdown loop for OBSERVING and ANSWERING.
  // Computes elapsed time from `phaseStartedAtMs` to avoid interval drift, and uses
  // `autoSubmittedRoundRef` to prevent duplicate auto-submissions when an oxygen timer hits zero.
  useEffect(() => {
    const round = state.currentRound;
    if (!round) return;

    if (state.phase === 'OBSERVING') {
      const total = round.observeMs;
      const tick = () => {
        const elapsed = Date.now() - state.phaseStartedAtMs;
        const left = Math.max(0, total - elapsed);
        setRemainingMs(left);
        if (left <= 0) {
          oceanAudio.playObserveHide();
          dispatch({
            type: 'OBSERVATION_ENDED',
            roundId: round.roundId,
            nowMs: Date.now(),
          });
        }
      };
      tick();
      const id = window.setInterval(tick, 50);
      return () => window.clearInterval(id);
    }

    if (state.phase === 'ANSWERING') {
      if (round.answerLimitMs === null) {
        setRemainingMs(null);
        return;
      }
      const total = round.answerLimitMs;
      const tick = () => {
        const elapsed = Date.now() - state.phaseStartedAtMs;
        const left = Math.max(0, total - elapsed);
        setRemainingMs(left);
        if (left <= 0 && autoSubmittedRoundRef.current !== round.roundId) {
          autoSubmittedRoundRef.current = round.roundId;
          void handleSubmitRef.current(true);
        }
      };
      tick();
      const id = window.setInterval(tick, 50);
      return () => window.clearInterval(id);
    }
  }, [state.phase, state.currentRound, state.phaseStartedAtMs]);

  const handleEndDive = async () => {
    oceanAudio.playClick();
    if (state.attemptId && state.phase !== 'LEVEL_PASSED' && state.phase !== 'LEVEL_FAILED') {
      try {
        await api.abandonAttempt(state.attemptId);
      } catch {
        // Ignore abandon errors on navigation exit.
      }
    }
    navigate('/expedition');
  };

  if (!levelCfg) {
    return (
      <OceanBackdrop>
        <div className="flex-1 flex flex-col items-center justify-center text-white p-6">
          <p className="text-xl font-bold">Invalid level selected.</p>
          <button
            type="button"
            onClick={() => navigate('/expedition')}
            className="mt-4 px-5 py-2.5 rounded-full bg-[#F6C453] text-[#2A1D02] font-bold"
          >
            Expedition Map
          </button>
        </div>
      </OceanBackdrop>
    );
  }

  const round = state.currentRound;
  const totalRounds = round?.totalRounds ?? levelCfg.rounds;
  const roundNum = round?.roundNumber ?? 1;

  const observeProgressPct =
    state.phase === 'OBSERVING' && round && remainingMs !== null
      ? Math.max(0, Math.min(100, (remainingMs / round.observeMs) * 100))
      : 100;

  const levelDialogue = (
    dialogueData.levels as Record<
      string,
      { intro: DialogueLine[]; passed: DialogueLine[]; failed: DialogueLine[] }
    >
  )[String(levelCfg.level)];
  const activeResultLines =
    state.phase === 'LEVEL_PASSED'
      ? levelDialogue?.passed
      : state.phase === 'LEVEL_FAILED'
        ? levelDialogue?.failed
        : null;
  const showResultDialogue = Boolean(
    activeResultLines && activeResultLines.length > 0 && !resultDialogueDismissed
  );

  return (
    <OceanBackdrop
      imageUrl={LEVEL_ARTWORK[levelCfg.level]}
      overlayClassName="bg-[#041D31]/55 backdrop-blur-[1px]"
    >
      <main
        className={`flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-5 flex flex-col gap-5 ${
          showResultDialogue ? 'pb-64' : ''
        }`}
      >
        {/* Top Region Header & Controls matching Memory Dive mockup */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void handleEndDive()}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#062E4B]/90 hover:bg-[#093E64] text-white text-xs font-bold border border-cyan-300/30 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Expedition map</span>
            </button>

            <div className="rounded-2xl bg-[#052942]/90 border border-cyan-300/25 px-4 py-2.5 text-white shadow-lg">
              <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-cyan-200">
                {levelCfg.depthLabel}
              </div>
              <div className="text-lg sm:text-xl font-extrabold leading-tight">
                {levelCfg.region}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {state.phase !== 'LEVEL_PASSED' && state.phase !== 'LEVEL_FAILED' && (
              <button
                type="button"
                onClick={() => void handleEndDive()}
                className="h-10 px-4 rounded-full bg-[#FDFBF2] hover:bg-rose-50 text-rose-700 font-bold text-sm border border-rose-300 shadow-sm flex items-center gap-1.5 transition"
              >
                <X className="w-4 h-4" />
                <span>End dive</span>
              </button>
            )}
            <div className="h-10 px-4 rounded-full bg-[#052942]/90 border border-cyan-300/25 text-white text-sm font-bold flex items-center gap-2 shadow-sm">
              <GemIcon level={levelCfg.level} collected={true} size={20} />
              <span className="hidden sm:inline">{levelCfg.gemName}</span>
            </div>
          </div>
        </div>

        {/* Central Challenge Frame */}
        <section className="rounded-[28px] bg-[#FDFBF2] text-[#0C243B] border-2 border-cyan-300/60 shadow-2xl p-5 sm:p-8 flex-1 flex flex-col justify-center">
          {/* LOADING */}
          {(state.phase === 'IDLE' || state.phase === 'LOADING_ROUND') && (
            <div className="py-16 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-full border-4 border-cyan-700/20 border-t-[#0E7490] animate-spin" />
              <h2 className="mt-4 text-xl font-extrabold">Fetching puzzle from the deep...</h2>
              <p className="mt-1 text-sm text-slate-500">
                Preparing Round {state.currentRound ? state.currentRound.roundNumber + 1 : 1} of{' '}
                {levelCfg.rounds}
              </p>
            </div>
          )}

          {/* ERROR SCREEN (FR-GAME-12 & §5.1) */}
          {state.phase === 'ERROR' && (
            <div className="py-12 max-w-md mx-auto text-center flex flex-col items-center">
              <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <h2 className="mt-4 text-2xl font-extrabold text-[#0A2540]">
                Sonar Connection Interrupted
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                {state.errorMessage || 'We could not reach the Fish Game puzzle service.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Your progress has not been penalised. You can retry with a fresh puzzle.
              </p>
              <div className="mt-6 flex flex-wrap gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => void startFreshAttempt()}
                  className="h-11 px-6 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-sm shadow hover:brightness-105 transition flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Try again</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/expedition')}
                  className="h-11 px-6 rounded-full border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-100 transition"
                >
                  Back to Expedition Map
                </button>
              </div>
            </div>
          )}

          {/* OBSERVING / ANSWERING / SUBMITTING */}
          {(state.phase === 'OBSERVING' ||
            state.phase === 'ANSWERING' ||
            state.phase === 'SUBMITTING') &&
            round && (
              <div className="flex flex-col gap-5">
                {/* Round Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[#0A2540] tabular-nums">
                      Round {roundNum} of {totalRounds}
                    </h1>
                    <p className="text-sm text-slate-600">
                      {state.phase === 'OBSERVING'
                        ? round.asksForChests
                          ? 'Count the fish and treasure chests. Remember both totals.'
                          : 'Count the fish. Remember the total.'
                        : round.asksForChests
                          ? 'Recall the fish and chest counts.'
                          : 'Recall the fish count.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {state.runningScore > 0 && (
                      <span className="text-xs font-mono-num font-bold text-slate-600">
                        Score: {state.runningScore}
                      </span>
                    )}
                    <span
                      className={`px-3.5 py-1 rounded-full text-xs font-bold border ${
                        state.phase === 'OBSERVING'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-cyan-50 text-cyan-900 border-cyan-200'
                      }`}
                    >
                      {state.phase === 'OBSERVING'
                        ? 'Observing'
                        : state.phase === 'SUBMITTING'
                          ? 'Scoring...'
                          : 'Recalling'}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-2 w-full rounded-full bg-cyan-900/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0E8F8B] transition-[width] duration-75 ease-linear"
                    style={{ width: `${state.phase === 'OBSERVING' ? observeProgressPct : 100}%` }}
                  />
                </div>

                {/* Main Split: Puzzle / Recall Form + Oxygen Tank */}
                <div className="grid lg:grid-cols-[1fr_184px] gap-5 items-stretch">
                  {state.phase === 'OBSERVING' ? (
                    <div className="rounded-2xl bg-[#19C4CF]/20 border-2 border-[#0FB6C0]/40 p-3 sm:p-4 flex items-center justify-center min-h-[300px] sm:min-h-[360px]">
                      <img
                        src={round.imageBase64}
                        alt="Underwater fish puzzle to observe"
                        className="max-h-[340px] w-auto max-w-full rounded-xl object-contain select-none shadow-md"
                        draggable={false}
                      />
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSubmit(false);
                      }}
                      className="rounded-2xl bg-[#E8FAF9]/65 border-2 border-[#0FB6C0]/45 p-5 sm:p-7 flex flex-col items-center justify-center text-center min-h-[300px] sm:min-h-[360px]"
                    >
                      <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mb-3">
                        <Fish className="w-5 h-5" />
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0A2540]">
                        {round.asksForChests
                          ? 'How many fish and chests did you see?'
                          : 'How many fish did you see?'}
                      </h2>
                      <p className="mt-1 text-sm text-[#0E7490]">
                        The image is hidden. Enter the {round.asksForChests ? 'totals' : 'total'} you
                        remember.
                      </p>

                      <div className="mt-6 w-full max-w-md space-y-3">
                        {/* Fish Count Stepper */}
                        <div className="rounded-2xl bg-[#072B44] text-white px-4 py-3 flex items-center justify-between gap-3 shadow-md">
                          <div className="flex items-center gap-2.5 font-bold">
                            <Fish className="w-5 h-5 text-cyan-300" />
                            <span>Fish count</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                oceanAudio.playClick();
                                setFishCount((v) => Math.max(0, v - 1));
                              }}
                              disabled={state.phase === 'SUBMITTING'}
                              className="w-11 h-11 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
                              aria-label="Decrease fish count"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={999}
                              value={fishCount}
                              disabled={state.phase === 'SUBMITTING'}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                setFishCount(Number.isNaN(val) ? 0 : Math.max(0, Math.min(999, val)));
                              }}
                              aria-label="Fish count"
                              className="w-16 h-11 rounded-xl bg-white text-[#072B44] text-center font-mono-num text-xl font-extrabold focus:outline-none focus:ring-2 focus:ring-[#F6C453]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                oceanAudio.playClick();
                                setFishCount((v) => Math.min(999, v + 1));
                              }}
                              disabled={state.phase === 'SUBMITTING'}
                              className="w-11 h-11 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
                              aria-label="Increase fish count"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Chest Count Stepper (Levels 2-5) */}
                        {round.asksForChests && (
                          <div className="rounded-2xl bg-[#072B44] text-white px-4 py-3 flex items-center justify-between gap-3 shadow-md">
                            <div className="flex items-center gap-2.5 font-bold">
                              <Package className="w-5 h-5 text-[#F6C453]" />
                              <span>Chest count</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  oceanAudio.playClick();
                                  setChestCount((v) => Math.max(0, v - 1));
                                }}
                                disabled={state.phase === 'SUBMITTING'}
                                className="w-11 h-11 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
                                aria-label="Decrease chest count"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={999}
                                value={chestCount}
                                disabled={state.phase === 'SUBMITTING'}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  setChestCount(
                                    Number.isNaN(val) ? 0 : Math.max(0, Math.min(999, val))
                                  );
                                }}
                                aria-label="Chest count"
                                className="w-16 h-11 rounded-xl bg-white text-[#072B44] text-center font-mono-num text-xl font-extrabold focus:outline-none focus:ring-2 focus:ring-[#F6C453]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  oceanAudio.playClick();
                                  setChestCount((v) => Math.min(999, v + 1));
                                }}
                                disabled={state.phase === 'SUBMITTING'}
                                className="w-11 h-11 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
                                aria-label="Increase chest count"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={state.phase === 'SUBMITTING'}
                          className="w-full h-12 mt-2 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-lg shadow-md hover:brightness-105 disabled:opacity-60 transition border border-amber-300/70"
                        >
                          {state.phase === 'SUBMITTING' ? 'Checking answer...' : 'Submit answer'}
                        </button>
                      </div>
                    </form>
                  )}

                  <OxygenTank
                    phase={state.phase}
                    totalMs={
                      state.phase === 'OBSERVING' ? round.observeMs : round.answerLimitMs
                    }
                    remainingMs={remainingMs}
                  />
                </div>

                <div className="text-center text-xs sm:text-sm text-[#0E7490] font-medium flex items-center justify-center gap-2">
                  {state.phase === 'OBSERVING' ? (
                    <>
                      <Eye className="w-4 h-4" />
                      <span>The image will disappear when the timer ends.</span>
                    </>
                  ) : (
                    <span>Check your count carefully before submitting.</span>
                  )}
                </div>
              </div>
            )}

          {/* ROUND PASSED INTERSTITIAL (Multi-round levels 2-5) */}
          {state.phase === 'ROUND_PASSED' && state.lastResult && (
            <div className="py-10 max-w-md mx-auto text-center flex flex-col items-center">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="mt-4 text-2xl font-extrabold text-[#0A2540]">
                Round {state.lastResult.roundNumber} Clear!
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                +{state.lastResult.pointsCorrect} answer points · +{state.lastResult.speedPoints} speed
                bonus
              </p>
              <div className="mt-4 px-5 py-2 rounded-2xl bg-cyan-50 border border-cyan-200 font-mono-num text-lg font-extrabold text-[#073B5C]">
                Running Score: {state.lastResult.totalScore}
              </div>
              <button
                type="button"
                onClick={() => {
                  oceanAudio.playDiveStart();
                  void loadNextRound();
                }}
                className="mt-6 h-12 px-8 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-base shadow-md hover:brightness-105 transition"
              >
                Start Round {state.lastResult.roundNumber + 1} of {state.lastResult.totalRounds}
              </button>
            </div>
          )}

          {/* LEVEL PASSED SCREEN (§5.1) */}
          {state.phase === 'LEVEL_PASSED' && state.lastResult && (
            <div className="py-6 max-w-lg mx-auto text-center flex flex-col items-center">
              <div className="animate-float-slow">
                <GemIcon level={levelCfg.level} collected={true} size={76} />
              </div>
              <p className="mt-3 text-xs font-extrabold tracking-[0.2em] uppercase text-emerald-700">
                {state.lastResult.gemAwarded ? 'New Memory Gem Awarded' : 'Level Complete'}
              </p>
              <h2 className="mt-1 text-3xl font-extrabold text-[#0A2540]">
                {levelCfg.title} Passed!
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {state.lastResult.gemAwarded
                  ? `You recovered the ${state.lastResult.gemName}.`
                  : `You completed ${levelCfg.region} cleanly again.`}
              </p>

              {/* Score Breakdown */}
              <div className="mt-6 w-full rounded-2xl bg-white border border-slate-200 p-5 text-sm space-y-2.5 shadow-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Correct Answers</span>
                  <span className="font-mono-num font-bold text-[#0A2540]">
                    +{state.lastResult.totalAnswerPoints ?? state.lastResult.pointsCorrect}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Speed Bonus</span>
                  <span className="font-mono-num font-bold text-[#0A2540]">
                    +{state.lastResult.totalSpeedPoints ?? state.lastResult.speedPoints}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Level Completion Bonus</span>
                  <span className="font-mono-num font-bold text-[#0A2540]">
                    +{state.lastResult.completionBonus}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-slate-200 flex justify-between text-base font-extrabold text-[#0A2540]">
                  <span>Total Score</span>
                  <span className="font-mono-num text-xl text-[#0E7490]">
                    {state.lastResult.totalScore} / {levelCfg.maxScore}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3 justify-center w-full">
                {levelCfg.level === 5 ? (
                  <button
                    type="button"
                    onClick={() => {
                      oceanAudio.playDiveStart();
                      navigate('/finale');
                    }}
                    className="h-12 px-7 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold shadow-md hover:brightness-105 transition flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Enter Ocean Sanctuary</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      oceanAudio.playDiveStart();
                      navigate(`/level/${levelCfg.level + 1}`);
                    }}
                    className="h-12 px-7 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold shadow-md hover:brightness-105 transition"
                  >
                    Next Region: Level {levelCfg.level + 1}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigate('/expedition')}
                  className="h-12 px-6 rounded-full border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 transition"
                >
                  Expedition Map
                </button>
              </div>
            </div>
          )}

          {/* LEVEL FAILED SCREEN (§5.1) */}
          {state.phase === 'LEVEL_FAILED' && state.lastResult && (
            <div className="py-6 max-w-lg mx-auto text-center flex flex-col items-center">
              <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center">
                <XCircle className="w-8 h-8" />
              </div>
              <h2 className="mt-3 text-3xl font-extrabold text-[#0A2540]">
                {state.lastResult.timedOut ? 'Oxygen Depleted!' : 'Dive Failed'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {state.lastResult.timedOut
                  ? `Round ${state.lastResult.roundNumber} answer deadline expired before submission.`
                  : `One or more counts in Round ${state.lastResult.roundNumber} did not match.`}
              </p>

              {/* Detailed Which-Answer-Was-Wrong Breakdown */}
              <div className="mt-6 w-full rounded-2xl bg-white border border-slate-200 p-5 text-sm space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0A2540]">Fish Count</span>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span>
                      Your answer:{' '}
                      <strong>
                        {state.lastResult.givenFish === null ? '—' : state.lastResult.givenFish}
                      </strong>
                    </span>
                    <span className="text-slate-400">·</span>
                    <span>
                      Actual: <strong>{state.lastResult.expectedFish}</strong>
                    </span>
                    <span
                      className={`font-bold ${
                        state.lastResult.fishCorrect ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {state.lastResult.fishCorrect ? 'Correct' : 'Wrong'}
                    </span>
                  </div>
                </div>

                {state.lastResult.expectedChests !== null && (
                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                    <span className="font-bold text-[#0A2540]">Chest Count</span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span>
                        Your answer:{' '}
                        <strong>
                          {state.lastResult.givenChests === null
                            ? '—'
                            : state.lastResult.givenChests}
                        </strong>
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>
                        Actual: <strong>{state.lastResult.expectedChests}</strong>
                      </span>
                      <span
                        className={`font-bold ${
                          state.lastResult.chestsCorrect ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {state.lastResult.chestsCorrect ? 'Correct' : 'Wrong'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    oceanAudio.playDiveStart();
                    void startFreshAttempt();
                  }}
                  className="h-12 px-7 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold shadow-md hover:brightness-105 transition flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry with fresh puzzles</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/expedition')}
                  className="h-12 px-6 rounded-full border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 transition"
                >
                  Expedition Map
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {showResultDialogue && activeResultLines && (
        <DialogueBox
          variant="docked"
          lines={activeResultLines}
          onComplete={() => setResultDialogueDismissed(true)}
        />
      )}
    </OceanBackdrop>
  );
}
