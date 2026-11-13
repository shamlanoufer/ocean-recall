/**
 * @fileoverview Central Expedition Map hub displaying the player's five Memory Gem slots,
 * sequential region unlock status, best scores per level, and Sanctuary Finale entry.
 */
import { CheckCircle2, ChevronRight, Lock, Sparkles } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { oceanAudio } from '../audio/oceanAudio';
import { GemIcon } from '../components/GemIcon';
import { OceanBackdrop } from '../components/OceanBackdrop';
import { LEVEL_ARTWORK } from '../constants/assets';
import type { AuthUser, LevelConfig, ProgressSnapshot } from '../types/game';

interface ExpeditionMapPageProps {
  user: AuthUser;
  levels: LevelConfig[];
  progress: ProgressSnapshot | null;
  onRefreshProgress: () => Promise<void>;
}

/** Renders the explorer's gem collection progress and interactive 5-region dive selector. */
export function ExpeditionMapPage({
  user,
  levels,
  progress,
  onRefreshProgress,
}: ExpeditionMapPageProps) {
  const navigate = useNavigate();

  useEffect(() => {
    void onRefreshProgress();
  }, [onRefreshProgress]);

  const collectedSet = new Set((progress?.gems ?? []).map((g) => g.level));
  const unlockedSet = new Set(progress?.unlockedLevels ?? [1]);
  const gemCount = collectedSet.size;
  const allCollected = gemCount === levels.length && levels.length === 5;

  return (
    <OceanBackdrop overlayClassName="bg-gradient-to-b from-[#073B5C]/45 via-[#062C46]/55 to-[#031626]/85">
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col justify-between gap-8">
        {/* Top Greeting + Gem Board */}
        <div className="grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 text-white">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
              Welcome back, <span className="text-[#FCE18D]">{user.username}</span>
            </h1>
            <p className="mt-2 text-base sm:text-lg text-cyan-100/90">
              Your next memory awaits beneath the waves.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {allCollected && (
                <button
                  type="button"
                  onClick={() => {
                    oceanAudio.playDiveStart();
                    navigate('/finale');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-sm shadow-lg hover:brightness-105 transition"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Enter Ocean Memory Sanctuary</span>
                </button>
              )}
              {progress && progress.totalBestScore > 0 && (
                <div className="text-sm text-cyan-100/85 font-medium">
                  Expedition Best Total:{' '}
                  <span className="font-mono-num font-bold text-white">
                    {progress.totalBestScore.toLocaleString()} pts
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Memory Gems Panel */}
          <div className="lg:col-span-6 rounded-3xl bg-[#052942]/75 backdrop-blur-md border border-cyan-300/25 p-5 sm:p-6 text-white shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#F6C453]/60" />
              <div className="text-center">
                <h2 className="text-sm font-extrabold tracking-[0.2em] uppercase">Memory Gems</h2>
                <p className="text-xs text-cyan-100/80 tabular-nums mt-0.5">
                  {gemCount} / 5 collected
                </p>
              </div>
              <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#F6C453]/60" />
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2 sm:gap-3">
              {levels.map((lvl) => {
                const earned = collectedSet.has(lvl.level);
                return (
                  <div key={lvl.level} className="flex flex-col items-center text-center">
                    <div
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center border transition-all ${
                        earned
                          ? 'bg-white/10 border-[#FCE18D]/60 shadow-[0_0_20px_rgba(246,196,83,0.25)]'
                          : 'bg-[#041E32]/60 border-white/15'
                      }`}
                    >
                      <GemIcon level={lvl.level} collected={earned} size={38} />
                    </div>
                    <span
                      className={`mt-1.5 text-[11px] sm:text-xs font-semibold leading-tight ${
                        earned ? 'text-white' : 'text-cyan-200/60'
                      }`}
                    >
                      {lvl.gemShortName}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 h-2.5 w-full rounded-full bg-[#041A2B] border border-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-300 via-cyan-300 to-[#FCE18D] transition-all duration-500"
                style={{ width: `${(gemCount / 5) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* Region Cards */}
        <section aria-labelledby="choose-dive-heading">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h2 id="choose-dive-heading" className="text-2xl sm:text-3xl font-extrabold text-white">
                Choose your dive
              </h2>
              <p className="text-sm text-cyan-100/80">Five regions. One ocean to restore.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {levels.map((lvl) => {
              const earned = collectedSet.has(lvl.level);
              const unlocked = unlockedSet.has(lvl.level);
              const isNextTarget = unlocked && !earned;
              const bestScore = progress?.bestScoresByLevel?.[lvl.level] ?? null;

              const cardColors = earned
                ? 'bg-[#A5E2F5] text-[#072B44] border-cyan-200/80'
                : isNextTarget
                  ? 'bg-[#64C4E4] text-[#052338] border-[#FCE18D] ring-2 ring-[#FCE18D]/80 shadow-[0_0_28px_rgba(252,225,141,0.3)]'
                  : 'bg-[#083B5E]/90 text-white border-cyan-300/20 opacity-90';

              return (
                <article
                  key={lvl.level}
                  className={`rounded-t-[130px] rounded-b-3xl border-2 overflow-hidden flex flex-col transition-transform duration-200 ${
                    unlocked ? 'hover:-translate-y-1' : ''
                  } ${cardColors}`}
                >
                  {/* Arched Illustration Window */}
                  <div className="relative p-2.5 pb-0">
                    <div className="relative h-44 sm:h-48 w-full rounded-t-[120px] rounded-b-xl overflow-hidden bg-[#062942]">
                      <img
                        src={LEVEL_ARTWORK[lvl.level]}
                        alt={`${lvl.region} underwater environment`}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${!unlocked ? 'grayscale-[45%] brightness-75' : ''}`}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                    </div>

                    <div className="relative -mt-4 flex justify-center">
                      <span
                        className={`px-3.5 py-1 rounded-full text-xs font-extrabold tracking-wider uppercase border shadow-sm ${
                          isNextTarget
                            ? 'bg-[#082B44] text-[#FCE18D] border-[#FCE18D]'
                            : 'bg-[#0A4166] text-white border-cyan-200/40'
                        }`}
                      >
                        Level {lvl.level}
                      </span>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="p-4 pt-3 flex-1 flex flex-col items-center text-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold leading-snug">{lvl.region}</h3>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${
                          unlocked ? 'opacity-80' : 'text-cyan-200/80'
                        }`}
                      >
                        {lvl.title}
                      </p>
                      {bestScore !== null && (
                        <p className="mt-1.5 text-xs font-mono-num font-bold opacity-85">
                          Best: {bestScore} / {lvl.maxScore}
                        </p>
                      )}
                    </div>

                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          oceanAudio.playClick();
                          navigate(`/level/${lvl.level}`);
                        }}
                        className={`w-full h-11 rounded-full font-extrabold text-sm flex items-center justify-center gap-1.5 transition ${
                          isNextTarget
                            ? 'bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] shadow-md hover:brightness-105'
                            : 'bg-[#073350]/15 hover:bg-[#073350]/25 text-[#06253A] border border-[#073350]/25'
                        }`}
                      >
                        {earned ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                            <span>Replay dive</span>
                          </>
                        ) : (
                          <>
                            <span>Start dive</span>
                            <ChevronRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="w-full h-11 rounded-full bg-[#042339]/80 border border-white/15 text-cyan-100/80 text-xs font-semibold flex items-center justify-center gap-1.5 px-3">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Complete Level {lvl.level - 1}</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </OceanBackdrop>
  );
}
