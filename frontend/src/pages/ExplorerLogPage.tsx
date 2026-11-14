/**
 * @fileoverview Personal Explorer Log screen showing the player's chronological
 * dive history (passed, failed, abandoned, and in-progress attempts).
 */
import { ArrowLeft, BookOpen, CheckCircle2, Clock, MinusCircle, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { oceanAudio } from '../audio/oceanAudio';
import { OceanBackdrop } from '../components/OceanBackdrop';
import type { LevelConfig, UserLogEntry } from '../types/game';

interface ExplorerLogPageProps {
  levels: LevelConfig[];
}

/** Loads and displays the authenticated explorer's past dive attempts. */
export function ExplorerLogPage({ levels }: ExplorerLogPageProps) {
  const navigate = useNavigate();
  const [entries, setEntries] = useState<UserLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getLog()
      .then((res) => {
        if (!cancelled) setEntries(res.entries);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message ?? 'Unable to load your Explorer Log.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const renderStatus = (status: UserLogEntry['status']) => {
    switch (status) {
      case 'passed':
        return (
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
            <CheckCircle2 className="w-4 h-4" />
            <span>Passed</span>
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 font-bold text-rose-700">
            <XCircle className="w-4 h-4" />
            <span>Failed</span>
          </span>
        );
      case 'abandoned':
        return (
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
            <MinusCircle className="w-4 h-4" />
            <span>Abandoned</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
            <Clock className="w-4 h-4" />
            <span>In Progress</span>
          </span>
        );
    }
  };

  return (
    <OceanBackdrop overlayClassName="bg-[#041E32]/65">
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 flex flex-col gap-6">
        <div>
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

        <div className="text-white">
          <div className="flex items-center gap-3">
            <BookOpen className="w-8 h-8 text-[#FCE18D]" />
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Explorer Log</h1>
          </div>
          <p className="mt-1.5 text-sm sm:text-base text-cyan-100/85">
            Your complete dive history across all five ocean regions.
          </p>
        </div>

        <section className="rounded-[28px] bg-[#FDFBF2] text-[#0C243B] border border-cyan-200/70 shadow-2xl overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-slate-500 font-medium">
              Loading dive history...
            </div>
          ) : error ? (
            <div className="py-12 text-center text-rose-700 font-medium">{error}</div>
          ) : entries.length === 0 ? (
            <div className="py-16 px-6 text-center text-slate-600">
              <p className="font-bold text-lg text-[#0A2540]">No dives logged yet.</p>
              <p className="mt-1 text-sm">
                Start Level 1 from the Expedition Map to record your first dive.
              </p>
              <button
                type="button"
                onClick={() => navigate('/expedition')}
                className="mt-5 px-6 py-2.5 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-sm shadow"
              >
                Go to Expedition Map
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="py-3.5 px-5">Level & Region</th>
                    <th className="py-3.5 px-5">Result</th>
                    <th className="py-3.5 px-5">Rounds</th>
                    <th className="py-3.5 px-5 text-right">Score</th>
                    <th className="py-3.5 px-5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-sm">
                  {entries.map((entry) => {
                    const lvl = levels.find((l) => l.level === entry.level);
                    return (
                      <tr key={entry.id} className="bg-white hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-[#0A2540]">
                            Level {entry.level} · {lvl?.title ?? 'Dive'}
                          </div>
                          <div className="text-xs text-slate-500">{lvl?.region}</div>
                        </td>
                        <td className="py-3.5 px-5">{renderStatus(entry.status)}</td>
                        <td className="py-3.5 px-5 tabular-nums text-slate-600">
                          {entry.rounds_played} / {lvl?.rounds ?? '—'}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-num font-extrabold text-[#0E7490]">
                          {entry.total_score.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-5 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {new Date(entry.started_at).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </OceanBackdrop>
  );
}
