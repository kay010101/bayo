/** Landing icons: one stroke style (1.8px, round caps and joins, 24 viewBox). Decorative: always hidden from screen readers. */
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function CheckIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function PlusIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function WhatsAppIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg {...base} className={className}>
      <path d="M3.5 20.5l1.4-4.6a8.5 8.5 0 1 1 3.3 3.3z" />
      <path d="M9.2 8.6c0 3.3 2.9 6.2 6.2 6.2l1-1.6-1.9-1.1-.9.8c-.9-.4-1.9-1.4-2.3-2.3l.8-.9-1.1-1.9z" />
    </svg>
  );
}
