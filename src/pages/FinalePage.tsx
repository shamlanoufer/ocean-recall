/**
 * @fileoverview Ocean Memory Sanctuary Finale screen unlocked after earning all 5 Memory Gems.
 * Cross-fades Web Audio from `'finale-dormant'` to `'finale-awakened'` when the player
 * activates the pentagonal Ocean Memory Seal, revealing the combined score summary and
 * marine conservation awareness message.
 */
import { ArrowLeft, HeartHandshake, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { oceanAudio } from '../audio/oceanAudio';
import { DialogueBox } from '../components/DialogueBox';
import { OceanBackdrop } from '../components/OceanBackdrop';
import { GEM_THEMES, SANCTUARY_BACKGROUND_IMAGE } from '../constants/assets';
import dialogueData from '../data/dialogue.json';
import type { LevelConfig, ProgressSnapshot } from '../types/game';

interface FinalePageProps {
  levels: LevelConfig[];
  progress: ProgressSnapshot | null;
  onRefreshProgress: () => Promise<void>;
}

/** Renders the locked or awakened Ocean Memory Sanctuary finale. */
export function FinalePage({ levels, progress, onRefreshProgress }: FinalePageProps) {
  const navigate = useNavigate();
  const [awakened, setAwakened] = useState(false);
  const [finaleDialogueDismissed, setFinaleDialogueDismissed] = useState(false);
  const [checkingProgress, setCheckingProgress] = useState(() => !(progress?.allGemsCollected ?? false));

  useEffect(() => {
    let active = true;
    void onRefreshProgress().finally(() => {
      if (active) setCheckingProgress(false);
    });
    return () => {
      active = false;
    };
  }, [onRefreshProgress]);

  useEffect(() => {
    oceanAudio.setSoundscape(awakened ? 'finale-awakened' : 'finale-dormant');
  }, [awakened]);

  const allCollected = progress?.allGemsCollected ?? false;

  if (!allCollected && checkingProgress) {
    return (
      <OceanBackdrop imageUrl={SANCTUARY_BACKGROUND_IMAGE} overlayClassName="bg-[#03192A]/80">
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-10 h-10 rounded-full border-4 border-cyan-300/30 border-t-[#FCE18D] animate-spin" />
          <p className="mt-4 text-sm font-semibold text-cyan-100">
            Checking Ocean Memory Seal...
          </p>
        </main>
      </OceanBackdrop>
    );
  }

  if (!allCollected) {
    return (
      <OceanBackdrop imageUrl={SANCTUARY_BACKGROUND_IMAGE} overlayClassName="bg-[#03192A]/80">
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center text-white max-w-lg mx-auto">
          <h1 className="font-display-serif text-3xl sm:text-4xl font-bold">
            The Sanctuary Seal Remains Locked
          </h1>
          <p className="mt-3 text-sm sm:text-base text-cyan-100/85">
            Collect all five Memory Gems across Coastal Shallows, Seagrass Meadow, Coral Kingdom,
            Deep Trench, and Lost Ocean Sanctuary to restore the ocean.
          </p>
          <button
            type="button"
            onClick={() => navigate('/expedition')}
            className="mt-6 h-12 px-7 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold shadow-lg"
          >
            Return to Expedition Map
          </button>
        </main>
      </OceanBackdrop>
    );
  }

  const handleRestore = () => {
    oceanAudio.playOceanAwaken();
    setAwakened(true);
  };

  const showFinaleDialogue = !finaleDialogueDismissed && dialogueData.finale.length > 0;

  return (
    <OceanBackdrop
      imageUrl={SANCTUARY_BACKGROUND_IMAGE}
      overlayClassName={
        awakened
          ? 'bg-gradient-to-b from-cyan-400/15 via-[#075985]/35 to-[#04243D]/70 transition-all duration-700'
          : 'bg-gradient-to-b from-[#041827]/75 via-[#052339]/80 to-[#02101B]/90 backdrop-saturate-50 transition-all duration-700'
      }
    >
      <main
        className={`flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 py-8 flex flex-col items-center justify-center text-center text-white ${
          showFinaleDialogue ? 'pb-64' : ''
        }`}
      >
        <div className="w-full flex justify-start mb-2">
          <button
            type="button"
            onClick={() => {
              oceanAudio.playClick();
              navigate('/expedition');
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-100 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Expedition map</span>
          </button>
        </div>

        <p className="text-xs font-bold tracking-[0.26em] uppercase text-cyan-200">
          {awakened ? 'All Five Memories Restored' : 'The Ocean Memory Sanctuary'}
        </p>

        <h1 className="mt-2 font-display-serif text-4xl sm:text-5xl font-bold tracking-tight drop-shadow-lg">
          {awakened ? 'The ocean remembers.' : 'One final memory to awaken.'}
        </h1>

        <p className="mt-2 text-base sm:text-lg text-cyan-50/90 max-w-xl">
          {awakened
            ? 'You brought colour, life, and memory back to the ocean.'
            : 'All five gems are ready. Bring the ocean back to life.'}
        </p>

        {/* Interactive Pentagonal Ocean Memory Seal */}
        <div className="my-7 relative flex items-center justify-center">
          {awakened && (
            <div
              className="absolute w-72 h-72 rounded-full bg-cyan-300/25 blur-3xl pointer-events-none"
              aria-hidden="true"
            />
          )}
          <svg
            width="250"
            height="250"
            viewBox="0 0 260 260"
            className="relative z-10 drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
            aria-label="Five-Gem Ocean Memory Seal"
          >
            {/* Outer Bronze/Gold Ring */}
            <circle
              cx="130"
              cy="130"
              r="116"
              fill="#0B2233"
              fillOpacity="0.88"
              stroke={awakened ? '#F6C453' : '#8A7349'}
              strokeWidth="8"
            />
            <circle
              cx="130"
              cy="130"
              r="98"
              fill="none"
              stroke={awakened ? '#FCE18D' : '#5E533E'}
              strokeWidth="2"
              strokeDasharray="6 6"
            />

            {/* 5 Faceted Gem Sockets arranged in a pentagon */}
            {[1, 2, 3, 4, 5].map((lvl, index) => {
              const angleDeg = -90 + index * 72;
              const rad = (angleDeg * Math.PI) / 180;
              const gx = 130 + Math.cos(rad) * 68;
              const gy = 130 + Math.sin(rad) * 68;
              const theme = GEM_THEMES[lvl];

              return (
                <g
                  key={lvl}
                  transform={`translate(${gx}, ${gy}) rotate(${angleDeg + 90})`}
                  style={
                    awakened
                      ? { filter: `drop-shadow(0 0 12px ${theme.glow})` }
                      : undefined
                  }
                >
                  <polygon
                    points="0,-28 18,0 0,28 -18,0"
                    fill={awakened ? theme.primary : '#162836'}
                    stroke={awakened ? theme.highlight : '#7B6947'}
                    strokeWidth="2.5"
                    className="transition-all duration-700"
                  />
                  {awakened && (
                    <polygon
                      points="0,-20 10,0 0,20 -10,0"
                      fill={theme.highlight}
                      fillOpacity="0.45"
                    />
                  )}
                </g>
              );
            })}

            {/* Center Compass Emblem */}
            <circle
              cx="130"
              cy="130"
              r="28"
              fill={awakened ? '#0E7490' : '#182A38'}
              stroke={awakened ? '#FCE18D' : '#8A7349'}
              strokeWidth="3"
            />
            <path
              d="M130 108 L136 124 L152 130 L136 136 L130 152 L124 136 L108 130 L124 124 Z"
              fill={awakened ? '#FCE18D' : '#8A7349'}
            />
          </svg>
        </div>

        {!awakened ? (
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={handleRestore}
              className="h-14 px-10 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#D99B26] text-[#2A1D02] font-extrabold text-lg shadow-[0_10px_28px_rgba(0,0,0,0.45)] hover:brightness-105 active:translate-y-0.5 transition flex items-center gap-2.5 border border-[#FFF4C8]"
            >
              <Sparkles className="w-5 h-5" />
              <span>Restore the ocean</span>
            </button>
            <p className="text-sm font-semibold text-cyan-200">
              5 / 5 memory gems collected
            </p>
          </div>
        ) : (
          <div className="w-full max-w-2xl space-y-5">
            {/* Total Score Summary across all 5 levels */}
            <div className="rounded-3xl bg-[#FDFBF2] text-[#0C243B] p-6 shadow-2xl border border-amber-200/70">
              <h2 className="text-lg font-extrabold text-[#0A2540]">
                Expedition Score Summary
              </h2>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                {levels.map((lvl) => (
                  <div
                    key={lvl.level}
                    className="rounded-2xl bg-cyan-50/70 border border-cyan-200/70 p-2.5"
                  >
                    <div className="text-[11px] font-bold text-slate-500">
                      Level {lvl.level}
                    </div>
                    <div className="mt-0.5 font-mono-num text-base font-extrabold text-[#0E7490]">
                      {progress?.bestScoresByLevel?.[lvl.level] ?? 0}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-base font-extrabold">
                <span>Combined Best Expedition Score</span>
                <span className="font-mono-num text-2xl text-[#0E7490]">
                  {(progress?.totalBestScore ?? 0).toLocaleString()} pts
                </span>
              </div>
            </div>

            {/* Environmental Ocean Protection Message */}
            <div className="rounded-3xl bg-[#042840]/90 border border-cyan-300/35 p-5 sm:p-6 text-left flex items-start gap-4 shadow-xl">
              <div className="w-11 h-11 rounded-2xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center shrink-0">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-[#FCE18D]">
                  Protect Our Living Oceans
                </h3>
                <p className="mt-1 text-sm text-cyan-100/90 leading-relaxed">
                  Real coastal shallows, seagrass meadows, coral kingdoms, and deep trenches face
                  warming seas, plastic pollution, and habitat loss. Reducing single-use plastics,
                  supporting sustainable fisheries, and protecting marine sanctuaries helps ensure
                  our real oceans thrive for generations to come.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                oceanAudio.playClick();
                navigate('/expedition');
              }}
              className="h-12 px-9 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-base shadow-lg hover:brightness-105 transition"
            >
              Return to expedition map
            </button>
          </div>
        )}
      </main>

      {showFinaleDialogue && (
        <DialogueBox
          variant="docked"
          lines={dialogueData.finale}
          onComplete={() => setFinaleDialogueDismissed(true)}
        />
      )}
    </OceanBackdrop>
  );
}
