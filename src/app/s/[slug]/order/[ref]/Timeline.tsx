import type { Locale } from "@/i18n/config";
import { dateFmt } from "@/i18n/format";
import type { Order } from "@/lib/db";

type Status = Order["status"];
export type OrderEvent = { status: string; created_at: Date };
type Step = { status: Status; at?: Date; state: "done" | "current" | "todo" };

const FLOW: Status[] = ["new", "confirmed", "shipped", "delivered"];
const isFlow = (s: string): s is Status => (FLOW as string[]).includes(s);

/** Orders stop changing (and the page stops refreshing) once they reach one of these. */
export const isFinal = (s: Status) => s === "delivered" || s === "cancelled";

/**
 * new → confirmed → shipped → delivered, or the steps reached and then "cancelled".
 * Each reached step shows the last time the order entered it (order_events is written by a DB trigger).
 * A step the merchant skipped (new → shipped) is still shown as done, just without a time.
 */
export function buildSteps(status: Status, events: OrderEvent[], createdAt: Date): Step[] {
  const lastAt = new Map<string, Date>();
  for (const e of events) lastAt.set(e.status, e.created_at); // events come oldest first: the latest wins
  if (!lastAt.has("new")) lastAt.set("new", createdAt); // orders placed before the timeline existed

  if (status === "cancelled") {
    const cancelAt = lastAt.get("cancelled");
    let reached = 0;
    for (const e of events) {
      if (isFlow(e.status) && (!cancelAt || e.created_at <= cancelAt)) reached = Math.max(reached, FLOW.indexOf(e.status));
    }
    return [
      ...FLOW.slice(0, Math.min(reached, FLOW.length - 2) + 1).map((s): Step => ({ status: s, at: lastAt.get(s), state: "done" })),
      { status: "cancelled", at: cancelAt, state: "current" },
    ];
  }

  const cur = Math.max(0, FLOW.indexOf(status));
  return FLOW.map((s, i) => ({
    status: s,
    at: i <= cur ? lastAt.get(s) : undefined,
    state: i < cur ? "done" : i === cur ? "current" : "todo",
  }));
}

function Dot({ step }: { step: Step }) {
  const base = "relative z-[1] w-6 h-6 shrink-0 rounded-full grid place-items-center";
  if (step.status === "cancelled") {
    return (
      <span className={base} style={{ background: "var(--sf-bad)", color: "var(--sf-bg)" }} aria-hidden>
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <path d="M7 7l10 10M17 7 7 17" />
        </svg>
      </span>
    );
  }
  if (step.state === "todo") {
    return <span className={base} style={{ boxShadow: "inset 0 0 0 2px var(--sf-line)", background: "var(--sf-bg)" }} aria-hidden />;
  }
  const check = (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
  if (step.state === "done") {
    return (
      <span className={base} style={{ background: "var(--sf-fg)", color: "var(--sf-bg)" }} aria-hidden>
        {check}
      </span>
    );
  }
  // Current step: the store's accent, with a ring in the text colour so it stays visible when the accent is close
  // to the page colour (a white accent on the soft theme, a dark one on night).
  return (
    <span
      className={base}
      style={{ background: "var(--accent)", color: "var(--accent-fg)", boxShadow: "0 0 0 2px var(--sf-card), 0 0 0 4px var(--sf-fg)" }}
      aria-hidden
    >
      {step.status === "delivered" ? check : <span className="w-2 h-2 rounded-full" style={{ background: "currentColor" }} />}
    </span>
  );
}

type Props = {
  steps: Step[];
  locale: Locale;
  labels: Record<string, string>;
  title: string;
  hint: string;
  autoUpdate: string | null;
};

export function Timeline({ steps, locale, labels, title, hint, autoUpdate }: Props) {
  const when = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  return (
    <section className="sf-card mt-6 p-5 text-start" aria-labelledby="order-status-h">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="order-status-h" className="sf-display text-lg font-bold">
          {title}
        </h2>
        {autoUpdate && (
          <span className="sf-muted text-xs inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: "currentColor" }} aria-hidden />
            {autoUpdate}
          </span>
        )}
      </div>
      {/* role=status: when the auto-refresh brings a new status, screen readers hear the new sentence. */}
      <p role="status" className="mt-1.5 text-pretty">
        {hint}
      </p>
      <ol className="mt-6">
        {steps.map((s, i) => {
          const last = i === steps.length - 1;
          return (
            <li key={s.status} className={`relative flex gap-3.5 ${last ? "" : "pb-6"}`} aria-current={s.state === "current" ? "step" : undefined}>
              {!last && (
                <span
                  aria-hidden
                  className="absolute top-6 bottom-0 start-[11px] w-0.5"
                  style={{ background: s.state === "done" ? "var(--sf-fg)" : "var(--sf-line)" }}
                />
              )}
              <Dot step={s} />
              <div className="min-w-0 -mt-0.5">
                <p className={s.state === "todo" ? "sf-muted" : s.state === "current" ? "font-bold" : "font-semibold"}>
                  {labels[s.status] ?? s.status}
                </p>
                {s.at && (
                  <p className="sf-muted text-sm tabular-nums">
                    <time dateTime={s.at.toISOString()}>{when.format(s.at)}</time>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
