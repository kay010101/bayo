import Link from "next/link";

/**
 * Dashboard UI kit: the few shared pieces every merchant page is built from, so headers, badges, empty states,
 * notices and paddings look the same everywhere. Server-safe (no hooks): usable from server and client files.
 *
 * Radii: 28 panels (.panel) → 20 inner cards (INNER) → 12 fields/thumbs → pills.
 * Padding: CARD for panels, INNER_PAD for cards inside a panel.
 */

/* ---------- Icons: one stroke style (1.8px, round caps and joins, 24 viewBox) ---------- */
const ICONS = {
  back: "M15 6l-6 6 6 6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  copy: "M9 9h10v11H9zM5 15V4h10",
  external: "M14 5h5v5M19 5l-8 8M11 6H5v13h13v-6",
  download: "M12 4v11m0 0-4-4m4 4 4-4M5 19h14",
  printer: "M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z",
  truck: "M3 6h11v10H3zM14 10h4l3 3v3h-7M7.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  block: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.7 5.7l12.6 12.6",
  star: "M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  photos: "M7 7h13v13H7zM4 16V4h12M7 17l4-4 3 3 2-2 4 4",
  bag: "M4 7h16l-1.5 13h-13zM8 7a4 4 0 0 1 8 0",
  receipt: "M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 13h6",
  coupon: "M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM9.5 14.5l5-5M9.5 9.5h.01M14.5 14.5h.01",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5",
  card: "M3 6h18v12H3zM3 10h18M7 15h4",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z",
  chat: "M4 5h16v11H9l-5 4z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0",
  store: "M4 9h16l-1 11H5zM4 9l2-5h12l2 5M9 13a3 3 0 0 0 6 0",
  logout: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  chevron: "M9 6l6 6-6 6",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3",
  refresh: "M20 11a8 8 0 0 0-14.9-3M4 5v3.5h3.5M4 13a8 8 0 0 0 14.9 3M20 19v-3.5h-3.5",
} as const;
export type IconName = keyof typeof ICONS;

/** `flip` mirrors direction-bearing icons (back, chevron, external, logout) in RTL. */
export function Icon({ name, className = "w-[18px] h-[18px]", flip }: { name: IconName; className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`shrink-0 ${className} ${flip ? "rtl:-scale-x-100" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/* ---------- Surfaces ---------- */
/** Panel padding used by every top-level card. */
export const CARD = "panel p-5 md:p-6";
/** A card inside a panel (list rows, option groups): radius 20, hairline, no shadow. */
export const INNER = "rounded-[20px] border border-line bg-surface";
/** A recessed block inside a panel (details, hints): radius 20 on the page colour. */
export const INSET = "rounded-[20px] bg-paper/70";
export const INNER_PAD = "p-4";
/** Section heading inside a page. */
export const H2 = "text-lg md:text-xl font-semibold";

/* ---------- Filter pills ---------- */
export const pill = (on: boolean) =>
  `shrink-0 rounded-full px-4 h-11 md:h-10 inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-(--dur-fast) motion-reduce:transition-none ${
    // bg-ink flips to a bright pill in dark mode; use the violet fill there instead.
    on ? "bg-ink text-paper dark:bg-bayo-solid dark:text-white" : "bg-surface ring-1 ring-line hover:ring-field active:bg-chip"
  }`;
/** Phones: one scrolling row that runs to the screen edges (no scrollbar); from md the pills wrap. */
export const pillRow =
  "flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-1 -mx-5 px-5 scroll-px-5 md:mx-0 md:px-0 md:flex-wrap md:overflow-visible";

/* ---------- Status badges: one tone map for the whole dashboard ----------
   The admin panel uses the same values (src/app/admin/tones.ts): change both together.
   Every pair is ≥ 6.5:1 in light and ≥ 8.5:1 in dark (text on its own fill). */
export const TONE = {
  good: "bg-[#e3f4ec] text-[#17603f] dark:bg-[#123325] dark:text-[#8fe0b6]",
  warn: "bg-[#fff3c4] text-[#5c4300] dark:bg-[#33290a] dark:text-[#ffe08a]",
  bad: "bg-[#fbe4e8] text-[#7d1426] dark:bg-[#3a1520] dark:text-[#ffc2cb]",
  info: "bg-[#ebe6ff] text-[#2c1499] dark:bg-[#231a4d] dark:text-[#d6ccff]",
  sky: "bg-[#e0f0fb] text-[#0b4a6f] dark:bg-[#0f2b3d] dark:text-[#a9d9f5]",
  neutral: "bg-chip text-[#4d4663] dark:text-[#c9c3d9]",
} as const;
export type Tone = keyof typeof TONE;

/** Which tone each state gets. Unknown keys fall back to neutral. */
export const STATE_TONE = {
  order: { new: "info", confirmed: "sky", shipped: "warn", delivered: "good", cancelled: "neutral" },
  payment: { unpaid: "neutral", pending: "warn", paid: "good", failed: "bad" },
  stock: { soldOut: "bad", low: "warn", hidden: "neutral", draft: "neutral" },
  review: { pending: "warn", published: "good", hidden: "neutral" },
  coupon: { active: "good", paused: "neutral", expired: "bad", usedUp: "bad" },
  request: { pending: "warn", paid: "good", failed: "bad", rejected: "bad", cancelled: "neutral" },
} as const satisfies Record<string, Record<string, Tone>>;

export function toneOf(kind: keyof typeof STATE_TONE, state: string): Tone {
  return (STATE_TONE[kind] as Record<string, Tone>)[state] ?? "neutral";
}

export function Badge({ tone = "neutral", dot, className = "", children }: {
  tone?: Tone;
  /** A small leading dot, for live states (new order, connected). */
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 shrink-0 rounded-full px-2.5 h-6 text-xs font-semibold leading-none whitespace-nowrap ${TONE[tone]} ${className}`}
    >
      {dot && <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/* ---------- Inline notices (saved / error / info strips above content) ---------- */
export function Notice({ tone = "good", role, className = "", children }: {
  tone?: Exclude<Tone, "sky" | "neutral">;
  role?: "status" | "alert" | "note";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role={role ?? (tone === "bad" ? "alert" : "status")}
      className={`rounded-[20px] px-4 py-3 text-sm font-medium flex flex-wrap items-center gap-x-3 gap-y-2 ${TONE[tone]} ${className}`}
    >
      {tone === "good" && <Icon name="check" className="w-[18px] h-[18px]" />}
      {children}
    </div>
  );
}

/* ---------- Page header: title, one-line helper, actions on the end side ---------- */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 min-h-11 -ms-1 pe-2 text-sm font-medium text-muted hover:text-ink transition-colors duration-(--dur-fast)"
    >
      <Icon name="back" className="w-4 h-4" flip />
      {children}
    </Link>
  );
}

export function PageHeader({ title, sub, back, actions, className = "" }: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  back?: { href: string; label: string };
  /** One primary action at most; secondary ones as `btn btn-sm btn-quiet`. */
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={className}>
      {back && <BackLink href={back.href}>{back.label}</BackLink>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-[1.75rem] md:text-3xl font-bold leading-tight [overflow-wrap:anywhere]">{title}</h1>
          {sub && <p className="mt-1.5 text-muted leading-relaxed">{sub}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>.btn]:flex-1 max-sm:[&>.btn]:min-h-11 max-sm:[&>.btn]:whitespace-nowrap">{actions}</div>}
      </div>
    </header>
  );
}

/* ---------- Empty state: icon, one line, one action ---------- */
export function EmptyState({ icon, title, children, action, bare, className = "" }: {
  icon: IconName;
  title?: string;
  /** The one line. */
  children: React.ReactNode;
  action?: React.ReactNode;
  /** Inside a panel already: no own surface. */
  bare?: boolean;
  className?: string;
}) {
  return (
    <div className={`${bare ? "py-6" : "panel px-6 py-10 md:py-12"} text-center ${className}`}>
      <span aria-hidden className="mx-auto w-12 h-12 rounded-full bg-chip text-bayo grid place-items-center">
        <Icon name={icon} className="w-6 h-6" />
      </span>
      {title && <h2 className="mt-4 text-lg font-semibold">{title}</h2>}
      <p className={`${title ? "mt-1" : "mt-4"} text-muted max-w-md mx-auto leading-relaxed`}>{children}</p>
      {action && <div className="mt-5 flex justify-center max-sm:[&>.btn]:w-full">{action}</div>}
    </div>
  );
}

/* ---------- Skeleton block (loading.tsx) ---------- */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`rounded-[12px] bg-line/70 motion-safe:animate-pulse ${className}`} />;
}

/** Initial in a circle, for people rows (couriers, team). */
export function Avatar({ name, solid, dim }: { name: string; solid?: boolean; dim?: boolean }) {
  return (
    <span
      aria-hidden
      className={`w-11 h-11 shrink-0 rounded-full grid place-items-center font-semibold ${
        solid ? "bg-bayo-solid text-white" : "bg-chip text-ink"
      } ${dim ? "opacity-50" : ""}`}
    >
      {name.trim().slice(0, 1)}
    </span>
  );
}

/** WhatsApp green (white text 5.4:1), same in both modes. */
export const BTN_WHATSAPP = "bg-[#16794a] text-white hover:bg-[#11643c]";
/** Destructive fill. */
export const BTN_DANGER = "bg-bad text-white hover:opacity-90 dark:text-[#1b1530]";
