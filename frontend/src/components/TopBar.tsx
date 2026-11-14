/**
 * @fileoverview Translucent floating navigation bar shared across all screens.
 * Surfaces quick access to Help, Leaderboards, Explorer Log, Audio Mute toggle,
 * role-gated Admin Dashboard, and explorer session controls.
 */
import { BookOpen, HelpCircle, LogOut, Shield, Trophy, Volume2, VolumeX } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { oceanAudio } from '../audio/oceanAudio';
import type { AuthUser } from '../types/game';

interface TopBarProps {
  user: AuthUser | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenHelp: () => void;
  onLogout: () => Promise<void>;
}

/** Persistent header adapting navigation controls to the current authentication role and route. */
export function TopBar({ user, muted, onToggleMute, onOpenHelp, onLogout }: TopBarProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const iconBtnClass =
    'w-10 h-10 rounded-full flex items-center justify-center bg-[#062E4B]/65 hover:bg-[#0A4670]/85 backdrop-blur-md text-white border border-white/35 shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300';

  const activeRing = 'ring-2 ring-[#FCE18D] bg-[#0A4670]/90';

  const isAuthOrTitle =
    location.pathname === '/' ||
    location.pathname === '/login' ||
    location.pathname === '/register';

  return (
    <header className="relative z-20 w-full">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 pt-4 pb-3 flex items-center justify-between gap-4 border-b border-white/20">
        {/* Brand Lockup matching Ocean Recall mockups */}
        <Link
          to={user ? '/expedition' : '/'}
          onClick={() => oceanAudio.playClick()}
          className="inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1 rounded-full bg-[#062E4B]/70 hover:bg-[#0A4670]/85 backdrop-blur-md border border-white/30 text-white whitespace-nowrap shrink-0 shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          <span className="w-8 h-8 rounded-full bg-[#0A4369] border border-cyan-200/45 flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M3 8c2.2 0 2.2 2 4.5 2S9.8 8 12 8s2.2 2 4.5 2S18.8 8 21 8"
                stroke="#E0F2FE"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M3 13c2.2 0 2.2 2 4.5 2s2.3-2 4.5-2 2.2 2 4.5 2 2.3-2 4.5-2"
                stroke="#FCE18D"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M3 18c2.2 0 2.2 1.5 4.5 1.5S9.8 18 12 18s2.2 1.5 4.5 1.5 2.3-1.5 4.5-1.5"
                stroke="#7DD3FC"
                strokeWidth="1.75"
                strokeLinecap="round"
                opacity="0.8"
              />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight lowercase">oceanrecall</span>
        </Link>

        {/* Right Circular Controls & Session Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              oceanAudio.playClick();
              onOpenHelp();
            }}
            className={iconBtnClass}
            title="How to play"
            aria-label="How to play"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              oceanAudio.playClick();
              navigate('/leaderboard');
            }}
            className={`${iconBtnClass} ${location.pathname === '/leaderboard' ? activeRing : ''}`}
            title="Leaderboards"
            aria-label="Leaderboards"
          >
            <Trophy className="w-4 h-4" />
          </button>

          {user && (
            <button
              type="button"
              onClick={() => {
                oceanAudio.playClick();
                navigate('/log');
              }}
              className={`${iconBtnClass} ${location.pathname === '/log' ? activeRing : ''}`}
              title="Explorer Log"
              aria-label="Explorer Log"
            >
              <BookOpen className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            className={iconBtnClass}
            title={muted ? 'Unmute ocean music & sound' : 'Mute ocean music & sound'}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            aria-pressed={!muted}
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-300" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-100" />
            )}
          </button>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                oceanAudio.playClick();
                navigate('/admin');
              }}
              className={`${iconBtnClass} ${location.pathname === '/admin' ? activeRing : ''}`}
              title="Admin Dashboard"
              aria-label="Admin Dashboard"
            >
              <Shield className="w-4 h-4 text-[#FCE18D]" />
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-2 pl-2.5 ml-1 border-l border-white/25">
              <button
                type="button"
                onClick={() => {
                  oceanAudio.playClick();
                  navigate('/expedition');
                }}
                className="hidden sm:inline-flex items-center h-10 px-4 rounded-full bg-[#062E4B]/70 hover:bg-[#0A4670]/85 backdrop-blur-md border border-white/30 text-white text-sm font-bold whitespace-nowrap shadow-sm transition-colors"
              >
                {user.username}
              </button>
              <button
                type="button"
                onClick={() => {
                  oceanAudio.playClick();
                  void onLogout();
                }}
                className={iconBtnClass}
                title="Log out"
                aria-label="Log out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            !isAuthOrTitle && (
              <div className="hidden sm:flex items-center gap-2 pl-2.5 ml-1 border-l border-white/25">
                <Link
                  to="/login"
                  onClick={() => oceanAudio.playClick()}
                  className="h-10 px-4 rounded-full inline-flex items-center text-sm font-bold text-white bg-[#062E4B]/65 hover:bg-[#0A4670]/85 border border-white/30 transition-colors whitespace-nowrap"
                >
                  Login
                </Link>
              </div>
            )
          )}
        </div>
      </div>
    </header>
  );
}
