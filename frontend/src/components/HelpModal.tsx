/**
 * @fileoverview Accessible modal displaying Ocean Recall gameplay rules, scoring formula,
 * and the five-region difficulty reference table.
 */
import { X } from 'lucide-react';
import { useEffect } from 'react';
import type { LevelConfig } from '../types/game';

interface HelpModalProps {
  open: boolean;
  levels: LevelConfig[];
  onClose: () => void;
}

/** Displays rules and region breakdowns; closes via button, backdrop click, or Escape key. */
export function HelpModal({ open, levels, onClose }: HelpModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#031524]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl bg-[#FDFBF2] text-[#0C243B] border border-cyan-900/15 shadow-2xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 id="help-modal-title" className="text-2xl font-extrabold tracking-tight">
              How to Play Ocean Recall
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Observe each underwater puzzle before time runs out, then recall the exact counts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
            aria-label="Close help"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm leading-relaxed text-slate-700">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-cyan-50/80 border border-cyan-200/70 p-4">
              <div className="font-bold text-[#073B5C]">1. Observe</div>
              <p className="mt-1 text-xs text-slate-600">
                Count the fish (and treasure chests from Level 2) while the oxygen gauge counts down.
              </p>
            </div>
            <div className="rounded-2xl bg-amber-50/80 border border-amber-200/70 p-4">
              <div className="font-bold text-[#6E4900]">2. Recall</div>
              <p className="mt-1 text-xs text-slate-600">
                Once hidden, enter your counts. Levels 3–5 enforce a strict answer oxygen deadline.
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/70 p-4">
              <div className="font-bold text-[#065F46]">3. Collect Gems</div>
              <p className="mt-1 text-xs text-slate-600">
                Every answer in a level must be right to earn its Memory Gem and unlock the next zone.
              </p>
            </div>
          </div>

          <div>
            <h3 className="font-bold text-base text-[#0C243B] mb-2">Scoring Formula</h3>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600">
              <li>
                <strong className="text-[#0C243B]">100 points</strong> per correct answer (fish and chests are scored separately).
              </li>
              <li>
                <strong className="text-[#0C243B]">Up to 50 speed bonus points</strong> per round when all answers are correct (Levels 1–2 use a 15-second bonus window without failing).
              </li>
              <li>
                <strong className="text-[#0C243B]">100 completion bonus points</strong> when you pass all rounds of a level.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-base text-[#0C243B] mb-2">The Five Regions</h3>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Level</th>
                    <th className="py-2.5 px-3">Region</th>
                    <th className="py-2.5 px-3">Rounds</th>
                    <th className="py-2.5 px-3">Observe</th>
                    <th className="py-2.5 px-3">Deadline</th>
                    <th className="py-2.5 px-3 text-right">Max Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {levels.map((lvl) => (
                    <tr key={lvl.level} className="bg-white">
                      <td className="py-2 px-3 font-semibold">{lvl.level}. {lvl.title}</td>
                      <td className="py-2 px-3">{lvl.region}</td>
                      <td className="py-2 px-3 tabular-nums">{lvl.rounds}</td>
                      <td className="py-2 px-3 tabular-nums">{lvl.observeMs / 1000}s</td>
                      <td className="py-2 px-3 tabular-nums">
                        {lvl.answerLimitMs ? `${lvl.answerLimitMs / 1000}s` : 'None'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num font-bold">{lvl.maxScore}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-full font-bold bg-gradient-to-b from-[#FCE18D] to-[#EBB236] text-[#2A1D02] shadow-sm hover:brightness-105 transition"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
