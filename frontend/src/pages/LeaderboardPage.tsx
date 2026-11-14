/**
 * @fileoverview Public Top-10 per-level Leaderboard view.
 * Displays strictly rank, username, and best score (FR-LB-03) and surfaces the signed-in
 * explorer's own rank in a dedicated footer when outside the Top 10.
 */
import { ArrowLeft, Award, Medal, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { oceanAudio } from '../audio/oceanAudio';
import { OceanBackdrop } from '../components/OceanBackdrop';
import type { AuthUser, LeaderboardResponse, LevelConfig } from '../types/game';

interface LeaderboardPageProps {
  user: AuthUser | null;
  levels: LevelConfig[];
}

/** Fetches and renders per-region rankings with level tab switching. */
export function LeaderboardPage({ user, levels }: LeaderboardPageProps) {
  const navigate = useNavigate();
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getLeaderboard(selectedLevel)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message ?? 'Unable to load leaderboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedLevel]);

  const activeConfig = levels.find((l) => l.level === selectedLevel);
  const userInTop10 =
    user && data?.entries.some((e) => e.username.toLowerCase() === user.username.toLowerCase());

  return (
    <OceanBackdrop overlayClassName="bg-[#041E32]/65">
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4 text-white">
          <button
            type="button"
            onClick={() => {
              oceanAudio.playClick();
              navigate(user ? '/expedition' : '/');
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-100 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{user ? 'Expedition map' : 'Title screen'}</span>
          </button>
        </div>

        <div className="text-white">
          <div className="flex items-center gap-3">
            <Trophy className="w-8 h-8 text-[#FCE18D]" />
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Ocean Recall Leaderboards
            </h1>
          </div>
          <p className="mt-1.5 text-sm sm:text-base text-cyan-100/85">
            Top 10 passed explorers per region. Ties go to the explorer who finished first.
          </p>
        </div>

        {/* 5 Level Tabs */}
        <div
          className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-[#052942]/85 border border-cyan-300/20"
          role="tablist"
          aria-label="Level leaderboards"
        >
          {levels.map((lvl) => {
            const active = lvl.level === selectedLevel;
            return (
              <button
                key={lvl.level}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  oceanAudio.playClick();
                  setSelectedLevel(lvl.level);
                }}
                className={`flex-1 min-w-[120px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] shadow'
                    : 'text-cyan-100 hover:bg-white/10'
                }`}
              >
                L{lvl.level} · {lvl.region}
              </button>
            );
          })}
        </div>

        {/* Leaderboard Card */}
        <section className="rounded-[28px] bg-[#FDFBF2] text-[#0C243B] border border-cyan-200/70 shadow-2xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-[#0A2540]">
                Level {selectedLevel}: {activeConfig?.title}
              </h2>
              <p className="text-xs text-slate-600">{activeConfig?.region}</p>
            </div>
            <span className="text-xs font-mono-num font-bold text-[#0E7490]">
              Max Possible: {activeConfig?.maxScore} pts
            </span>
          </div>

          {loading ? (
            <div className="py-16 text-center text-slate-500 font-medium">
              Loading leaderboard rankings...
            </div>
          ) : error ? (
            <div className="py-12 text-center text-rose-700 font-medium">{error}</div>
          ) : !data || data.entries.length === 0 ? (
            <div className="py-16 px-6 text-center text-slate-500">
              <Award className="w-10 h-10 mx-auto text-slate-400 mb-2" />
              <p className="font-bold text-slate-700">No explorers have passed Level {selectedLevel} yet.</p>
              <p className="text-sm mt-1">Be the first to claim the top rank!</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 bg-white">
                  <tr>
                    <th className="py-3.5 px-6 w-24">Rank</th>
                    <th className="py-3.5 px-6">Explorer</th>
                    <th className="py-3.5 px-6 text-right">Best Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-sm">
                  {data.entries.map((entry) => {
                    const isCurrentUser =
                      user && entry.username.toLowerCase() === user.username.toLowerCase();
                    return (
                      <tr
                        key={`${entry.rank}-${entry.username}`}
                        className={isCurrentUser ? 'bg-amber-50/90' : 'bg-white hover:bg-slate-50/70'}
                      >
                        <td className="py-3.5 px-6 font-mono-num font-extrabold">
                          <span className="inline-flex items-center gap-1.5">
                            {entry.rank === 1 && <Medal className="w-4 h-4 text-amber-500" />}
                            {entry.rank === 2 && <Medal className="w-4 h-4 text-slate-400" />}
                            {entry.rank === 3 && <Medal className="w-4 h-4 text-amber-700" />}
                            <span>#{entry.rank}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-6 font-bold text-[#0A2540]">
                          {entry.username}
                          {isCurrentUser && (
                            <span className="ml-2 text-xs font-semibold text-[#0E7490]">(You)</span>
                          )}
                        </td>
                        <td className="py-3.5 px-6 text-right font-mono-num font-extrabold text-[#0E7490]">
                          {entry.score.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Logged-in player's own rank if outside Top 10 (FR-LB-04) */}
          {data?.currentUserEntry && !userInTop10 && (
            <div className="px-6 py-4 bg-cyan-50 border-t border-cyan-200 flex items-center justify-between text-sm">
              <span className="font-semibold text-[#073B5C]">
                Your Best Rank on Level {selectedLevel}:{' '}
                <strong className="font-mono-num">#{data.currentUserEntry.rank}</strong>
              </span>
              <span className="font-mono-num font-extrabold text-[#073B5C]">
                {data.currentUserEntry.score.toLocaleString()} pts
              </span>
            </div>
          )}
        </section>
      </main>
    </OceanBackdrop>
  );
}
