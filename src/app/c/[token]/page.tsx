import type { Metadata } from "next";
import { SubmitButton } from "@/components/FormBits";
import { DIR, HTML_LANG, isLocale, type Locale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Order } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { displayPhone } from "@/lib/iraq";
import { markDelivered, undoDelivered } from "./actions";
import { loadCourier, todayStart, type CourierCtx } from "./data";

// The courier's page: one link, no account, no app. Server-rendered with plain forms, so it works on a cheap
// Android phone with a weak connection (the buttons work even before any script has loaded).

type P = { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string; undone?: string; busy?: string }> };

/** Couriers don't pick a language: the page speaks the store's default language. */
const courierLocale = (c: CourierCtx | null): Locale | undefined => (c && isLocale(c.default_lang) ? c.default_lang : c ? "ar" : undefined);

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await loadCourier((await params).token);
  const { m } = await getI18n(courierLocale(c));
  return {
    title: { absolute: c?.active ? `${m.store.courier.title} | ${c.store_name}` : m.store.courier.title },
    // A private link: never indexed, never sent along to maps / WhatsApp as a referrer.
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

type Row = Pick<
  Order,
  "id" | "ref" | "customer_name" | "phone" | "governorate" | "address" | "landmark" | "note" | "items" | "total" | "payment_status" | "cash_collected"
>;

const REF = /^[A-Za-z0-9-]{1,20}$/;

/** One stroke style for the page's icons: 24 box, 1.8px, round caps and joins. */
function Icon({ d, className = "w-5 h-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
const IC = {
  phone: "M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z",
  chat: "M20 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.1A8 8 0 1 1 20 11.5z",
  pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  refresh: "M20 5v5h-5M4 19v-5h5M19.4 10A7.5 7.5 0 0 0 5.6 8.5M4.6 14a7.5 7.5 0 0 0 13.8 1.5",
  alert: "M12 8v5M12 16.5v.01M12 3.5l9.5 16.5h-19z",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  undo: "M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2",
};
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function CourierPage({ params, searchParams }: P) {
  const { token } = await params;
  const sp = await searchParams;
  const c = await loadCourier(token);
  const locale = courierLocale(c);
  const { m, locale: lang } = await getI18n(locale);
  const t = m.store.courier;
  const wrap = (children: React.ReactNode) => (
    <div lang={HTML_LANG[lang]} dir={DIR[lang]} className="min-h-dvh bg-paper text-ink">
      <main className="mx-auto w-full max-w-xl px-4 pt-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">{children}</main>
    </div>
  );

  // Unknown or stopped links get the same polite page: it doesn't tell whether a link ever existed.
  if (!c || !c.active) {
    return wrap(
      <div className="mt-16 panel px-6 py-10 text-center">
        <span aria-hidden className="mx-auto w-14 h-14 rounded-full bg-chip text-muted grid place-items-center">
          <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16" />
          </svg>
        </span>
        <h1 className="mt-5 text-xl font-bold text-balance">{t.disabled.title}</h1>
        <p className="mt-2 text-muted leading-relaxed text-pretty max-w-xs mx-auto">{t.disabled.body}</p>
      </div>,
    );
  }

  const cols = sql`id, ref, customer_name, phone, governorate, address, landmark, note, items, total, payment_status, cash_collected`;
  const [open, delivered] = await Promise.all([
    sql<Row[]>`
      select ${cols} from orders
      where store_id = ${c.store_id} and courier_id = ${c.id} and status in ('new', 'confirmed', 'shipped')
      order by created_at
      limit 100`,
    sql<Row[]>`
      select ${cols} from orders o
      where store_id = ${c.store_id} and courier_id = ${c.id} and status = 'delivered'
        and (select max(e.created_at) from order_events e where e.order_id = o.id and e.status = 'delivered') >= ${todayStart()}
      order by created_at desc
      limit 100`,
  ]);

  const toCollect = (o: Row) => (o.payment_status === "paid" ? 0 : o.total);
  const collectedToday = delivered.reduce((s, o) => s + (o.cash_collected ? o.total : 0), 0);
  const stillToCollect = open.reduce((s, o) => s + toCollect(o), 0);
  const pieces = (o: Row) => o.items.reduce((s, it) => s + (Number(it.qty) || 0), 0);
  const logo = imgUrl(c.logo_image_id, 160);
  const done = one(sp.done);
  const undone = one(sp.undone);
  const notice = sp.busy
    ? { tone: "bad", text: t.busy }
    : REF.test(done)
      ? { tone: "ok", text: f(t.done, { ref: done }) }
      : REF.test(undone)
        ? { tone: "ok", text: f(t.undone, { ref: undone }) }
        : null;

  const stat = "rounded-[20px] bg-surface ring-1 ring-line shadow-soft px-3 py-3 grid gap-1 content-between min-h-[4.75rem]";
  // Thumb-sized tiles: icon over label, so the three fit a narrow phone in every language.
  const action =
    "grid justify-items-center content-center gap-1 min-h-16 rounded-[20px] bg-surface ring-1 ring-line text-sm font-semibold " +
    "transition duration-(--dur-fast) ease-(--ease-soft) hover:ring-ink active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100";

  return wrap(
    <>
      <header className="flex items-center gap-3">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" width={48} height={48} className="w-12 h-12 shrink-0 rounded-full object-contain bg-white ring-1 ring-line" />
        ) : (
          <span aria-hidden className="w-12 h-12 shrink-0 rounded-full grid place-items-center font-bold bg-bayo-solid text-white">
            {c.store_name.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight truncate">{c.store_name}</h1>
          <p className="text-sm text-muted truncate">{f(t.hello, { name: c.name })}</p>
        </div>
        {/* Refresh lives in the header so it never sits on top of an order's buttons.
            A plain link back to this page: re-reads the list without the last notice. */}
        <a
          href={`/c/${token}`}
          className="btn btn-sm shrink-0 min-h-11 px-4 gap-2 bg-surface text-ink ring-1 ring-inset ring-line shadow-soft hover:ring-ink"
        >
          <Icon d={IC.refresh} />
          {t.refresh}
        </a>
      </header>

      {notice && (
        <p
          role={notice.tone === "bad" ? "alert" : "status"}
          className={`mt-4 rounded-[20px] px-4 py-3 font-medium flex items-start gap-2.5 ${notice.tone === "bad" ? "bg-bad/10 text-bad" : "bg-ok/10 text-ok"}`}
        >
          <Icon d={notice.tone === "bad" ? IC.alert : IC.check} className="w-5 h-5 mt-[0.2em]" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{notice.text}</span>
        </p>
      )}

      <dl className="mt-4 grid grid-cols-3 gap-2">
        <div className={stat}>
          <dt className="text-xs text-muted">{t.left}</dt>
          <dd className="text-2xl font-bold leading-none tabular-nums">{num(open.length, lang)}</dd>
        </div>
        <div className={stat}>
          <dt className="text-xs text-muted">{t.toCollect}</dt>
          <dd className="font-bold leading-snug tabular-nums">{money(stillToCollect, lang)}</dd>
        </div>
        <div className={stat}>
          <dt className="text-xs text-muted">{t.collectedToday}</dt>
          <dd className="font-bold leading-snug tabular-nums text-ok">{money(collectedToday, lang)}</dd>
        </div>
      </dl>

      <section aria-labelledby="c-open" className="mt-8">
        <h2 id="c-open" className="text-lg font-bold">{t.open}</h2>
        {open.length === 0 ? (
          <div className="mt-3 panel px-6 py-10 text-center grid justify-items-center">
            <span aria-hidden className="w-14 h-14 rounded-full bg-chip text-muted grid place-items-center">
              <Icon d={IC.box} className="w-7 h-7" />
            </span>
            <p className="mt-4 text-muted leading-relaxed text-pretty max-w-xs">{t.none}</p>
          </div>
        ) : (
          <ul className="mt-3 grid gap-4">
            {open.map((o) => {
              const amount = toCollect(o);
              const wa = `https://wa.me/${o.phone}?text=${encodeURIComponent(f(t.waMessage, { name: o.customer_name, store: c.store_name, ref: o.ref }))}`;
              // Governorates are stored in Arabic, which Maps understands; the address is as the customer wrote it.
              const place = [o.address, o.governorate, "Iraq"].filter(Boolean).join(", ");
              const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
              return (
                <li key={o.id} className="panel p-4 grid gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-muted font-mono tracking-wider"><bdi dir="ltr">#{o.ref}</bdi></p>
                      <h3 className="mt-0.5 text-xl font-bold leading-snug [overflow-wrap:anywhere]">{o.customer_name}</h3>
                      <p className="text-sm text-muted tabular-nums"><bdi dir="ltr">{displayPhone(o.phone)}</bdi></p>
                    </div>
                    <div className="text-end shrink-0">
                      {amount > 0 ? (
                        <>
                          <p className="text-xs text-muted">{t.collect}</p>
                          <p className="tag tag-flat text-lg mt-0.5">{money(amount, lang)}</p>
                        </>
                      ) : (
                        <p className="chip text-sm bg-ok/10 text-ok font-semibold">{t.paid}</p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-[20px] bg-paper/70 px-4 py-3 text-[0.95rem] leading-relaxed grid gap-1">
                    <p className="[overflow-wrap:anywhere]">
                      <span className="font-semibold">{m.common.governorates[o.governorate] ?? o.governorate}</span>
                      {m.store.listSep}
                      {o.address}
                    </p>
                    {o.landmark && (
                      <p className="[overflow-wrap:anywhere]">
                        <span className="text-muted">{t.landmark}: </span>
                        <bdi>{o.landmark}</bdi>
                      </p>
                    )}
                    {o.note && (
                      <p className="[overflow-wrap:anywhere]">
                        <span className="text-muted">{t.note}: </span>
                        <bdi>{o.note}</bdi>
                      </p>
                    )}
                    <p className="text-muted text-sm">{f(t.items, { n: num(pieces(o), lang) })}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <a href={`tel:+${o.phone}`} className={action}>
                      <Icon d={IC.phone} className="w-[22px] h-[22px]" />
                      {t.call}
                    </a>
                    <a href={wa} target="_blank" rel="noopener noreferrer" className={action}>
                      <Icon d={IC.chat} className="w-[22px] h-[22px]" />
                      {t.whatsapp}
                    </a>
                    <a href={map} target="_blank" rel="noopener noreferrer" className={action}>
                      <Icon d={IC.pin} className="w-[22px] h-[22px]" />
                      {t.map}
                    </a>
                  </div>

                  <form action={markDelivered}>
                    <input type="hidden" name="token" value={token} />
                    <input type="hidden" name="id" value={o.id} />
                    <SubmitButton
                      pending={m.common.loading}
                      className="btn w-full min-h-16 gap-2 text-lg leading-tight bg-[#16794a] text-white hover:bg-[#11643c] dark:bg-[#16794a] dark:hover:bg-[#1a8a55] dark:ring-1 dark:ring-white/10"
                    >
                      <Icon d={IC.check} className="w-6 h-6" />
                      {amount > 0 ? f(t.deliver, { amount: money(amount, lang) }) : t.deliverPaid}
                    </SubmitButton>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {delivered.length > 0 && (
        <section aria-labelledby="c-done" className="mt-8">
          <h2 id="c-done" className="text-lg font-bold">{t.delivered}</h2>
          <ul className="mt-3 panel divide-y divide-line">
            {delivered.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate">{o.customer_name}</p>
                  <p className="text-sm text-muted tabular-nums">
                    <bdi dir="ltr">#{o.ref}</bdi>
                    {m.store.listSep}
                    {o.cash_collected ? f(t.cash, { amount: money(o.total, lang) }) : t.paid}
                  </p>
                </div>
                <form action={undoDelivered}>
                  <input type="hidden" name="token" value={token} />
                  <input type="hidden" name="id" value={o.id} />
                  <SubmitButton pending={m.common.loading} className="btn btn-sm btn-quiet min-h-11 gap-1.5">
                    <Icon d={IC.undo} className="w-4 h-4" />
                    {t.undo}
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

    </>,
  );
}
