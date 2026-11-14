/**
 * @fileoverview Animated oxygen tank gauge displayed beside the puzzle during
 * observation and timed recall phases (Levels 3-5).
 */
interface OxygenTankProps {
  phase: 'OBSERVING' | 'ANSWERING' | 'SUBMITTING';
  totalMs: number | null;
  remainingMs: number | null;
}

/** Visualizes remaining observation or recall time with low-oxygen color warnings (<= 30%). */
export function OxygenTank({ phase, totalMs, remainingMs }: OxygenTankProps) {
  const hasLimit = totalMs !== null && totalMs > 0 && remainingMs !== null;
  const ratio = hasLimit ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 1;
  const secondsText = hasLimit ? `${(remainingMs / 1000).toFixed(1)} s` : 'No time limit';

  const isLow = hasLimit && ratio <= 0.3;
  const isCaution = hasLimit && ratio > 0.3 && ratio <= 0.6;

  const liquidColor = isLow
    ? 'from-rose-500 to-amber-500'
    : isCaution
      ? 'from-amber-400 to-cyan-400'
      : 'from-cyan-300 to-teal-500';

  const statusLabel =
    phase === 'OBSERVING'
      ? 'Observation time left'
      : hasLimit
        ? isLow
          ? 'Low oxygen — answer now'
          : 'Answer time left'
        : 'Answer at your pace';

  return (
    <div
      className="flex flex-col items-center justify-between rounded-2xl bg-[#072B44] text-white px-5 py-5 min-w-[168px] border border-cyan-300/20 shadow-inner"
      role="status"
      aria-live="polite"
    >
      <span className="text-xs font-bold tracking-[0.14em] uppercase text-cyan-200">
        {phase === 'OBSERVING' ? 'OXYGEN' : 'RECALL'}
      </span>

      {/* Visual Oxygen Tank Cylinder */}
      <div className="my-4 flex flex-col items-center">
        {/* Tank Valve */}
        <div className="w-7 h-2.5 rounded-t-sm bg-[#F6C453] border border-amber-200/70" />
        <div className="w-4 h-1.5 bg-slate-300" />
        {/* Tank Body */}
        <div className="relative w-16 h-32 rounded-2xl border-2 border-cyan-200/70 bg-[#051B2E] overflow-hidden shadow-inner">
          <div
            className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t ${liquidColor} transition-[height] duration-100 ease-linear`}
            style={{ height: `${Math.round(ratio * 100)}%` }}
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-white/40" />
          </div>

          {/* Measurement Ticks */}
          <div className="absolute inset-0 flex flex-col justify-evenly px-2 pointer-events-none">
            <span className="w-3 h-[1.5px] bg-white/35" />
            <span className="w-4 h-[1.5px] bg-white/35" />
            <span className="w-3 h-[1.5px] bg-white/35" />
            <span className="w-4 h-[1.5px] bg-white/35" />
          </div>
        </div>
      </div>

      <div className="text-center">
        <div
          className={`font-mono-num text-2xl font-bold tracking-tight ${
            isLow ? 'text-rose-300' : 'text-white'
          }`}
        >
          {secondsText}
        </div>
        <p className="mt-1 text-xs text-cyan-100/80 leading-snug max-w-[140px]">{statusLabel}</p>
      </div>
    </div>
  );
}
