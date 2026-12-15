/**
 * Five stars filled to `value` (0–5, fractions allowed), drawn in currentColor with the empty part faded.
 * Decorative only (aria-hidden): always put the rating in text next to it, or in an sr-only label.
 * The fill grows from the start edge, so it reads right-to-left in Arabic/Kurdish and left-to-right in English.
 */
const STAR = "M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z";

function Row({ size }: { size: string }) {
  return (
    <span className="flex shrink-0">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`${size} shrink-0`} fill="currentColor" aria-hidden>
          <path d={STAR} />
        </svg>
      ))}
    </span>
  );
}

export function Stars({ value, size = "w-4 h-4", className = "" }: { value: number; size?: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span className={`relative inline-flex shrink-0 align-middle ${className}`} aria-hidden>
      <span className="flex opacity-25">
        <Row size={size} />
      </span>
      <span className="absolute inset-y-0 start-0 flex overflow-hidden" style={{ width: `${pct}%` }}>
        <Row size={size} />
      </span>
    </span>
  );
}
