// Small inline icons for the storefront (server-safe, no client JS).

export function WhatsAppIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`${className} shrink-0`} fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3z" />
    </svg>
  );
}

export function BagIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 7h16l-1.5 13h-13zM8 7a4 4 0 0 1 8 0" />
    </svg>
  );
}

/** Shown where a product has no photo. */
export function PhotoPlaceholder() {
  return (
    <span className="absolute inset-0 grid place-items-center sf-muted" aria-hidden>
      <svg viewBox="0 0 24 24" className="w-10 h-10 opacity-50" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2.5" />
        <circle cx="9" cy="10" r="1.8" />
        <path d="m4 18 5-5 4 4 3-3 4 4" />
      </svg>
    </span>
  );
}

/** One stroke style for every storefront line icon: 24 box, 1.8px, round caps and joins. */
function Line({ className = "w-5 h-5", children }: { className?: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
type IconProps = { className?: string };

/** Cash on delivery. */
export function CashIcon(p: IconProps) {
  return (
    <Line {...p}>
      <rect x="3" y="6.5" width="18" height="11" rx="2.5" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M6.5 10v4M17.5 10v4" />
    </Line>
  );
}
/** Card / online payment. */
export function CardIcon(p: IconProps) {
  return (
    <Line {...p}>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3 10h18M7 14.5h3" />
    </Line>
  );
}
/** Bank or wallet transfer. */
export function BankIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M4 10 12 5l8 5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M3.5 19.5h17" />
    </Line>
  );
}
/** A chat bubble with a tick: the store confirms on WhatsApp. */
export function ChatCheckIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M20 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.1A8 8 0 1 1 20 11.5z" />
      <path d="m9 11.7 2.2 2.2 3.8-4.2" />
    </Line>
  );
}
export function TruckIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M3 6.5h10.5v9.5H3zM13.5 10h4l3 3v3h-7" />
      <circle cx="7.5" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </Line>
  );
}
export function PinIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </Line>
  );
}
export function InstagramIcon(p: IconProps) {
  return (
    <Line {...p}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="3.8" />
      <path d="M17 7v.01" />
    </Line>
  );
}
export function PauseIcon(p: IconProps) {
  return (
    <Line {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9v6M14 9v6" />
    </Line>
  );
}
export function ClockIcon(p: IconProps) {
  return (
    <Line {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5l3 2" />
    </Line>
  );
}
export function CopyIcon(p: IconProps) {
  return (
    <Line {...p}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
      <path d="M15.5 8.5V7A2.5 2.5 0 0 0 13 4.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5" />
    </Line>
  );
}
export function CheckIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Line>
  );
}
export function MinusIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M6 12h12" />
    </Line>
  );
}
export function PlusIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M6 12h12M12 6v12" />
    </Line>
  );
}
export function TrashIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7M10.5 11v5M13.5 11v5" />
    </Line>
  );
}
export function SearchIcon(p: IconProps) {
  return (
    <Line {...p}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </Line>
  );
}
export function CameraIcon(p: IconProps) {
  return (
    <Line {...p}>
      <path d="M4 8.5h3l1.5-2.5h7L17 8.5h3v10H4z" />
      <circle cx="12" cy="13" r="3" />
    </Line>
  );
}
