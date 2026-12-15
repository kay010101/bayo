import Link from "next/link";
import { f } from "@/i18n/format";
import { H2, Icon, TONE, type IconName, type Tone } from "../_ui/kit";
import { HomeIcon, type HomeIconName } from "./icons";
import { ShareLinkButton } from "./LinkActions";

/* ------------------------------------------------------------------ alerts */

export type HomeAlert = {
  key: string;
  href: string;
  label: string;
  /** Shown in its own pill; plan alerts carry the days in the label instead. */
  count?: string;
  tone: Exclude<Tone, "neutral">;
  icon: { kit: IconName } | { home: HomeIconName };
};

const glyph = (icon: HomeAlert["icon"], className: string) =>
  "kit" in icon ? <Icon name={icon.kit} className={className} /> : <HomeIcon name={icon.home} className={className} />;

/** Things that need the merchant, most urgent first. Nothing to do → one calm line. */
export function Alerts({ title, clear, alerts }: { title: string; clear: string; alerts: HomeAlert[] }) {
  if (alerts.length === 0)
    return (
      <p role="status" className="panel px-5 py-4 md:px-6 flex items-center gap-3 text-muted leading-snug">
        <HomeIcon name="calm" className="w-6 h-6 text-ok" />
        {clear}
      </p>
    );

  return (
    <section aria-labelledby="home-alerts" className="panel overflow-hidden">
      <h2 id="home-alerts" className={`${H2} px-5 md:px-6 pt-5`}>
        {title}
      </h2>
      <ul className="mt-2 pb-2">
        {alerts.map((a) => (
          <li key={a.key}>
            <Link
              href={a.href}
              className="group flex items-center gap-3 min-h-14 px-5 md:px-6 py-2.5 transition-colors duration-(--dur-fast) motion-reduce:transition-none hover:bg-paper/60 active:bg-paper focus-visible:-outline-offset-2"
            >
              <span aria-hidden className={`w-9 h-9 shrink-0 rounded-full grid place-items-center ${TONE[a.tone]}`}>
                {glyph(a.icon, "w-[18px] h-[18px]")}
              </span>
              {a.count != null && (
                <span className="shrink-0 min-w-7 text-center text-lg font-bold tabular-nums leading-none">{a.count}</span>
              )}
              <span className="flex-1 min-w-0 font-medium leading-snug">{a.label}</span>
              <Icon
                name="chevron"
                className="w-4 h-4 text-muted transition-transform duration-(--dur-fast) motion-reduce:transition-none group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                flip
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------- today */

export type TodayFigure = {
  key: string;
  label: string;
  value: string;
  /** today − yesterday */
  diff: number;
  /** The difference, formatted (no sign). */
  diffText: string;
  /** A quiet line under the value (e.g. delivery fees beside product sales). */
  sub?: string;
};

function Delta({ diff, diffText, t }: { diff: number; diffText: string; t: { more: string; less: string; same: string } }) {
  if (diff === 0) return <span className="text-muted">{t.same}</span>;
  // Up is good news (ok colour); a slower day is not an error, so down stays muted.
  return diff > 0 ? (
    <span className="inline-flex items-center gap-1 text-ok font-medium">
      <HomeIcon name="up" className="w-3.5 h-3.5" />
      {f(t.more, { n: diffText })}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-muted">
      <HomeIcon name="down" className="w-3.5 h-3.5" />
      {f(t.less, { n: diffText })}
    </span>
  );
}

/** Today's figures (Baghdad day) against yesterday. Sales lead; orders and visits sit under it. */
export function Today({
  title,
  date,
  figures,
  t,
}: {
  title: string;
  /** Optional: the page header already shows today's date. */
  date?: string;
  figures: [TodayFigure, ...TodayFigure[]];
  t: { more: string; less: string; same: string };
}) {
  const [hero, ...rest] = figures;
  return (
    <section aria-labelledby="home-today" className="panel p-5 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="home-today" className={H2}>
          {title}
        </h2>
        {date && <span className="text-sm text-muted">{date}</span>}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5">
        <div className="col-span-2 min-w-0">
          <dt className="text-sm text-muted">{hero.label}</dt>
          {/* Hero figure: proportional digits read tighter at this size than tabular ones. */}
          <dd className="mt-1 text-[2rem] md:text-4xl font-bold leading-tight [overflow-wrap:anywhere]">{hero.value}</dd>
          {hero.sub && <dd className="mt-0.5 text-sm text-muted tabular-nums">{hero.sub}</dd>}
          <dd className="mt-1 text-sm">
            <Delta diff={hero.diff} diffText={hero.diffText} t={t} />
          </dd>
        </div>
        {rest.map((x) => (
          <div key={x.key} className="min-w-0 border-t border-line pt-4">
            <dt className="text-sm text-muted">{x.label}</dt>
            <dd className="mt-1 text-2xl md:text-[1.75rem] font-bold leading-tight">{x.value}</dd>
            <dd className="mt-1 text-sm leading-snug">
              <Delta diff={x.diff} diffText={x.diffText} t={t} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* --------------------------------------------------------------- checklist */

export type SetupItem = {
  key: string;
  title: string;
  hint: string;
  done: boolean;
  /** Where it's done. Omitted for the share item, which carries its own share button. */
  href?: string;
  icon: { kit: IconName } | { home: HomeIconName };
};

/**
 * Post-onboarding checklist. Open items first (each row goes where it's done), finished ones underneath, muted.
 * The page renders nothing once every item is done.
 */
export function Checklist({
  t,
  items,
  share,
  welcomeHref,
}: {
  t: { title: string; sub: string; progress: string; progressLabel: string; continueWelcome: string; done: string };
  items: SetupItem[];
  share: { link: string; name: string };
  /** Owner who hasn't finished /dashboard/welcome yet. */
  welcomeHref?: string;
}) {
  const done = items.filter((i) => i.done).length;
  const total = items.length;
  const sorted = [...items.filter((i) => !i.done), ...items.filter((i) => i.done)];
  const vars = { done: String(done), total: String(total) };

  return (
    <section aria-labelledby="home-setup" className="panel p-5 md:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="home-setup" className={H2}>
            {t.title}
          </h2>
          <p className="mt-1 text-sm text-muted">{t.sub}</p>
        </div>
        <span aria-hidden className="shrink-0 mt-1 text-sm font-semibold tabular-nums">
          {f(t.progress, vars)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={t.title}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={f(t.progressLabel, vars)}
        className="mt-4 h-1.5 rounded-full bg-line overflow-hidden"
      >
        <div className="h-full bg-bayo rounded-full" style={{ width: `${Math.max(4, (done / total) * 100)}%` }} />
      </div>

      {welcomeHref && (
        <Link
          href={welcomeHref}
          className="mt-4 inline-flex items-center gap-1 min-h-11 text-bayo text-sm font-medium hover:underline underline-offset-4"
        >
          {t.continueWelcome}
          <Icon name="chevron" className="w-4 h-4" flip />
        </Link>
      )}

      <ol className="mt-3 -mx-2 grid gap-0.5">
        {sorted.map((it) => {
          const mark = it.done ? (
            <span aria-hidden className="w-8 h-8 shrink-0 rounded-full grid place-items-center bg-ok text-white dark:text-paper">
              <Icon name="check" className="w-4 h-4" />
            </span>
          ) : (
            <span aria-hidden className="w-8 h-8 shrink-0 rounded-full grid place-items-center ring-1 ring-line bg-surface text-bayo">
              {"kit" in it.icon ? <Icon name={it.icon.kit} className="w-4 h-4" /> : <HomeIcon name={it.icon.home} className="w-4 h-4" />}
            </span>
          );
          // Phones: the share row's button drops under the text (lined up with it), so the text keeps the full width.
          const body = (
            <span className={`flex-1 min-w-0 ${!it.done && !it.href ? "max-sm:basis-[calc(100%-2.75rem)]" : ""}`}>
              <span className={`block leading-snug ${it.done ? "text-muted" : "font-medium"}`}>{it.title}</span>
              {!it.done && <span className="block mt-0.5 text-sm text-muted leading-snug">{it.hint}</span>}
            </span>
          );

          if (it.done)
            return (
              <li key={it.key} className="flex items-center gap-3 px-2 py-2">
                {mark}
                {body}
                <span className="sr-only">{t.done}</span>
              </li>
            );
          if (!it.href)
            return (
              <li key={it.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-2 py-2.5">
                {mark}
                {body}
                <ShareLinkButton link={share.link} name={share.name} className="btn btn-sm btn-quiet shrink-0 max-sm:ms-11" />
              </li>
            );
          return (
            <li key={it.key}>
              <Link
                href={it.href}
                className="group flex items-center gap-3 rounded-[16px] px-2 py-2.5 transition-colors duration-(--dur-fast) motion-reduce:transition-none hover:bg-paper/70 active:bg-chip focus-visible:outline-offset-0"
              >
                {mark}
                {body}
                <Icon name="chevron" className="w-4 h-4 text-muted" flip />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
