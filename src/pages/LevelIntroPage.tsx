/**
 * @fileoverview Pre-dive briefing screen showing region depth, observation window,
 * round count, answer deadline rules, and lock state before entering the challenge.
 */
import { ArrowLeft, Clock, Eye, Lock, Target } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { oceanAudio } from '../audio/oceanAudio';
import { DialogueBox, type DialogueLine } from '../components/DialogueBox';
import { GemIcon } from '../components/GemIcon';
import { OceanBackdrop } from '../components/OceanBackdrop';
import { LEVEL_ARTWORK } from '../constants/assets';
import dialogueData from '../data/dialogue.json';
import type { LevelConfig, ProgressSnapshot } from '../types/game';

interface LevelIntroPageProps {
  levels: LevelConfig[];
  progress: ProgressSnapshot | null;
}

/** Displays level rules and launches the live Memory Challenge for unlocked regions. */
export function LevelIntroPage({ levels, progress }: LevelIntroPageProps) {
  const { levelId } = useParams();
  const navigate = useNavigate();
  const [showIntroDialogue, setShowIntroDialogue] = useState(false);
  const levelNum = Number(levelId);
  const levelCfg = levels.find((l) => l.level === levelNum);

  if (!levelCfg) {
    return (
      <OceanBackdrop>
        <div className="flex-1 flex flex-col items-center justify-center text-white p-6 text-center">
          <h1 className="text-2xl font-bold">Region not found</h1>
          <button
            type="button"
            onClick={() => navigate('/expedition')}
            className="mt-4 px-5 py-2.5 rounded-full bg-[#F6C453] text-[#2A1D02] font-bold"
          >
            Back to Expedition Map
          </button>
        </div>
      </OceanBackdrop>
    );
  }

  const unlocked = (progress?.unlockedLevels ?? [1]).includes(levelCfg.level);
  const totalAnswersRequired = levelCfg.rounds * (levelCfg.asksForChests ? 2 : 1);
  const levelDialogue = (
    dialogueData.levels as Record<
      string,
      { intro: DialogueLine[]; passed: DialogueLine[]; failed: DialogueLine[] }
    >
  )[String(levelCfg.level)];
  const introLines = levelDialogue?.intro ?? [];

  return (
    <OceanBackdrop
      imageUrl={LEVEL_ARTWORK[levelCfg.level]}
      overlayClassName="bg-[#042338]/75 backdrop-blur-[2px]"
    >
      <main
        className={`flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 flex flex-col justify-center ${
          showIntroDialogue ? 'pb-52' : ''
        }`}
      >
        <div>
          <button
            type="button"
            onClick={() => {
              oceanAudio.playClick();
              navigate('/expedition');
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-100 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Expedition map</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 text-white">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] uppercase text-emerald-300">
              {levelCfg.depthLabel}
            </p>
            <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight">
              {levelCfg.region}
            </h1>
          </div>

          <div className="inline-flex items-center gap-2.5 text-sm font-bold text-cyan-50">
            <GemIcon level={levelCfg.level} collected={true} size={26} />
            <span>{levelCfg.gemName}</span>
          </div>
        </div>

        {/* Main Split Card matching Elegant Seagrass Meadow mockup */}
        <section className="mt-6 rounded-[28px] bg-[#FDFBF2] text-[#0C243B] shadow-2xl overflow-hidden grid md:grid-cols-12 border border-white/60">
          {/* Left Artwork */}
          <div className="md:col-span-5 relative min-h-[240px] md:min-h-[380px] bg-[#062B44]">
            <img
              src={LEVEL_ARTWORK[levelCfg.level]}
              alt={levelCfg.region}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <div className="text-3xl font-extrabold leading-none">
                0{levelCfg.level}
              </div>
              <div className="mt-1 text-xs font-bold tracking-[0.16em] uppercase text-cyan-100">
                {levelCfg.title}
              </div>
            </div>
          </div>

          {/* Right Rules Breakdown (FR-UI-02: strictly level name, region, and rules) */}
          <div className="md:col-span-7 p-6 sm:p-9 flex flex-col justify-between gap-6">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0A2540]">
                {levelCfg.title}
              </h2>
              <p className="mt-1.5 text-base text-slate-600">{levelCfg.description}</p>

              <div className="mt-7 grid grid-cols-3 divide-x divide-cyan-800/15 text-center">
                <div className="px-2">
                  <Eye className="w-6 h-6 mx-auto text-[#0E7490]" />
                  <div className="mt-2 text-lg sm:text-xl font-extrabold text-[#0A2540] tabular-nums">
                    {levelCfg.observeMs / 1000} seconds
                  </div>
                  <div className="text-xs text-slate-500">Observation</div>
                </div>

                <div className="px-2">
                  <Target className="w-6 h-6 mx-auto text-[#0E7490]" />
                  <div className="mt-2 text-lg sm:text-xl font-extrabold text-[#0A2540] tabular-nums">
                    {levelCfg.rounds} {levelCfg.rounds === 1 ? 'round' : 'rounds'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {levelCfg.asksForChests ? 'Fish & chests' : 'Fish only'}
                  </div>
                </div>

                <div className="px-2">
                  <Clock className="w-6 h-6 mx-auto text-[#0E7490]" />
                  <div className="mt-2 text-lg sm:text-xl font-extrabold text-[#0A2540] tabular-nums">
                    {levelCfg.answerLimitMs
                      ? `${levelCfg.answerLimitMs / 1000} seconds`
                      : 'No answer timer'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {levelCfg.answerLimitMs ? 'Answer deadline' : 'Take your time'}
                  </div>
                </div>
              </div>

              <div className="mt-7 flex items-center gap-2.5 text-sm font-medium text-slate-700 justify-center md:justify-start">
                <GemIcon level={levelCfg.level} collected={true} size={22} />
                <span>
                  All <strong>{totalAnswersRequired}</strong>{' '}
                  {totalAnswersRequired === 1 ? 'answer' : 'answers'} must be correct to earn your gem.
                </span>
              </div>
            </div>

            {unlocked ? (
              <button
                type="button"
                disabled={showIntroDialogue}
                onClick={() => {
                  oceanAudio.playDiveStart();
                  if (introLines.length > 0) {
                    setShowIntroDialogue(true);
                  } else {
                    navigate(`/play/${levelCfg.level}`);
                  }
                }}
                className="w-full h-13 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-lg shadow-md hover:brightness-105 active:translate-y-0.5 disabled:opacity-60 transition border border-amber-300/70"
              >
                Ready to dive
              </button>
            ) : (
              <div className="w-full h-13 rounded-full bg-slate-200 text-slate-600 font-bold flex items-center justify-center gap-2">
                <Lock className="w-4 h-4" />
                <span>Earn the Level {levelCfg.level - 1} gem first to unlock</span>
              </div>
            )}
          </div>
        </section>
      </main>

      {showIntroDialogue && introLines.length > 0 && (
        <DialogueBox
          variant="story"
          title="Entering"
          titleHighlight={levelCfg.region}
          lines={introLines}
          onComplete={() => {
            setShowIntroDialogue(false);
            navigate(`/play/${levelCfg.level}`);
          }}
        />
      )}
    </OceanBackdrop>
  );
}
