"use client";

import { useEffect, useRef, useState } from "react";

/** Count from the last shown score to the new one, so a change is visible. */
function useCountUp(target: number, ms = 900): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = duration ? Math.min(1, (now - t0) / duration) : 1;
      const eased = 1 - Math.pow(1 - p, 3);
      const value = Math.round(start + (target - start) * eased);
      from.current = value;
      setShown(value);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}

export function ScoreRing({ score, previous, size = 112 }: { score: number; previous?: number | null; size?: number }) {
  const shown = useCountUp(score);
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, shown)) / 100;
  const color = shown >= 80 ? "#2563eb" : shown >= 65 ? "#0ea5e9" : shown >= 50 ? "#f59e0b" : "#ef4444";
  const label = score >= 85 ? "Ready to send" : score >= 70 ? "Strong draft" : score >= 50 ? "Needs work" : "Rework it";
  const delta = previous === null || previous === undefined ? 0 : score - previous;
  return (
    <div className="flex items-center gap-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Proposal score ${score} out of 100`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className="fill-slate-900" style={{ fontSize: size * 0.3, fontWeight: 700 }}>
          {shown}
        </text>
      </svg>
      <div>
        <p className="text-sm text-slate-500">Proposal score</p>
        <p className="text-lg font-semibold" style={{ color }}>
          {label}
        </p>
        {delta !== 0 && (
          <p
            className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
              delta > 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
            }`}
            aria-live="polite"
          >
            {delta > 0 ? "+" : "−"}
            {Math.abs(delta)} from {previous}
          </p>
        )}
      </div>
    </div>
  );
}
