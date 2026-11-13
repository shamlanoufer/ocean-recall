/**
 * @fileoverview Landing title screen for Ocean Recall.
 * Supports keyboard quick-launch (Enter/Space) and initializes Web Audio on user interaction.
 */
import { LogIn, Play, Trophy, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { oceanAudio } from '../audio/oceanAudio';
import { DialogueBox } from '../components/DialogueBox';
import { OceanBackdrop } from '../components/OceanBackdrop';
import dialogueData from '../data/dialogue.json';
import type { AuthUser } from '../types/game';

interface TitlePageProps {
  user: AuthUser | null;
}

/** Renders the main Ocean Recall title screen and primary navigation actions. */
export function TitlePage({ user }: TitlePageProps) {
  const navigate = useNavigate();
  const [showPrologue, setShowPrologue] = useState(false);

  const handlePlay = useCallback(() => {
    if (showPrologue) return;
    oceanAudio.playDiveStart();
    setShowPrologue(true);
  }, [showPrologue]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showPrologue) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return;
        e.preventDefault();
        handlePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPrologue, handlePlay]);

  return (
    <OceanBackdrop overlayClassName="bg-gradient-to-b from-[#0C4C78]/25 via-[#073B5C]/30 to-[#031727]/65">
      <main
        className={`flex-1 flex flex-col items-center justify-center px-6 py-10 text-center relative ${
          showPrologue ? 'pb-52' : ''
        }`}
      >
        {/* Subtle floating bubbles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <span className="animate-bubble w-3 h-3 rounded-full border border-white/40 bg-white/10 absolute left-[18%] bottom-[22%]" />
          <span
            className="animate-bubble w-4 h-4 rounded-full border border-white/35 bg-white/10 absolute right-[20%] bottom-[30%]"
            style={{ animationDelay: '2.2s' }}
          />
          <span
            className="animate-bubble w-2.5 h-2.5 rounded-full border border-white/40 bg-white/10 absolute left-[35%] bottom-[16%]"
            style={{ animationDelay: '4.1s' }}
          />
        </div>

        <div className="relative z-10 max-w-xl w-full flex flex-col items-center">
          <p className="text-xs sm:text-sm font-bold tracking-[0.28em] uppercase text-cyan-100/95 drop-shadow">
            A Memory Adventure
          </p>

          {/* Bespoke Title Lockup matching mockup */}
          <h1 className="mt-3 select-none leading-[0.94] tracking-tight drop-shadow-[0_8px_24px_rgba(2,20,38,0.55)]">
            <span className="block text-6xl sm:text-7xl md:text-8xl font-extrabold text-[#FCE18D]">
              OCEAN
            </span>
            <span className="block text-6xl sm:text-7xl md:text-8xl font-extrabold text-white">
              RECALL
            </span>
          </h1>

          <p className="mt-4 text-base sm:text-lg font-medium tracking-wider text-cyan-50/95 drop-shadow">
            Observe. Remember. Discover.
          </p>

          <div className="mt-9 w-full max-w-sm flex flex-col gap-3.5">
            <button
              type="button"
              onClick={handlePlay}
              className="w-full h-14 rounded-2xl bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-xl shadow-[0_10px_28px_rgba(3,20,36,0.45)] hover:brightness-105 active:translate-y-0.5 transition flex items-center justify-center gap-2.5 border border-[#FFF4C8]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>{user ? 'Continue Expedition' : 'Play'}</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  oceanAudio.playClick();
                  navigate('/leaderboard');
                }}
                className="w-full h-12 rounded-2xl bg-[#073654]/85 hover:bg-[#0A486F] text-white font-semibold border border-cyan-300/30 shadow-lg transition flex items-center justify-center gap-2"
              >
                <Trophy className="w-4 h-4 text-[#F6C453]" />
                <span>View Leaderboards</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    oceanAudio.playClick();
                    navigate('/login');
                  }}
                  className="h-12 rounded-2xl bg-[#073654]/85 hover:bg-[#0A486F] text-white font-semibold border border-cyan-300/30 shadow-lg transition flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Login</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    oceanAudio.playClick();
                    navigate('/register');
                  }}
                  className="h-12 rounded-2xl bg-[#073654]/85 hover:bg-[#0A486F] text-white font-semibold border border-cyan-300/30 shadow-lg transition flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Register</span>
                </button>
              </div>
            )}
          </div>

          <p className="mt-7 text-xs text-cyan-100/75 tracking-wide">
            Press Enter or Space to dive · Five levels · Five memory gems
          </p>
        </div>
      </main>

      {showPrologue && (
        <DialogueBox
          variant="story"
          title="The Great"
          titleHighlight="Forgetting"
          lines={dialogueData.prologue}
          onComplete={() => {
            setShowPrologue(false);
            navigate('/expedition');
          }}
        />
      )}
    </OceanBackdrop>
  );
}
