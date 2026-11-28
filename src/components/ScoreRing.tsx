export function ScoreRing({ score, size = 112 }: { score: number; size?: number }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = score >= 80 ? "#2563eb" : score >= 65 ? "#0ea5e9" : score >= 50 ? "#f59e0b" : "#ef4444";
  const label = score >= 85 ? "Ready to send" : score >= 70 ? "Strong draft" : score >= 50 ? "Needs work" : "Rework it";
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
          style={{ transition: "stroke-dasharray 800ms ease" }}
        />
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className="fill-slate-900" style={{ fontSize: size * 0.3, fontWeight: 700 }}>
          {score}
        </text>
      </svg>
      <div>
        <p className="text-sm text-slate-500">Proposal score</p>
        <p className="text-lg font-semibold" style={{ color }}>
          {label}
        </p>
      </div>
    </div>
  );
}
