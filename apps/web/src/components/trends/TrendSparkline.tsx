/** Decorative sparkline from momentum direction (no time-series in DB yet). */
export function TrendSparkline({
  momentum,
  velocityPct,
  className,
}: {
  momentum: string;
  velocityPct: number;
  className?: string;
}) {
  const n = 10;
  const points: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let y = 0.5;
    if (momentum === "rising") y = 0.75 - t * 0.45 + Math.sin(i * 1.2) * 0.06;
    else if (momentum === "fading") y = 0.25 + t * 0.4 + Math.sin(i * 1.1) * 0.05;
    else y = 0.5 + Math.sin(i * 0.9) * 0.08;
    y += (velocityPct / 100) * 0.08 * (t - 0.5);
    points.push(Math.min(0.92, Math.max(0.08, y)));
  }

  const w = 120;
  const h = 36;
  const path = points
    .map((y, i) => {
      const x = (i / (n - 1)) * w;
      const py = (1 - y) * h;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(" ");

  const stroke =
    momentum === "rising"
      ? "var(--color-success)"
      : momentum === "fading"
        ? "var(--color-destructive)"
        : "var(--color-accent)";

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={className}
      preserveAspectRatio="none"
      aria-hidden
    >
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
