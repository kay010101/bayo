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
      <main className="mx-auto w-full max-w-xl px-4 pt-5 pb-16">{children}</main>
    </div>
  );

  // Unknown or stopped links get the same polite page: it doesn't tell whether a link ever existed.
  if (!c || !c.active) {
    return wrap(
      <div className="mt-16 panel px-6 py-10 text-center">
        <span aria-hidden className="mx-auto w-14 h-14 rounded-full bg-chip text-muted grid place-items-center">
          <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16" />
          </svg>
        </span>
        <h1 className="mt-4 text-xl font-bold">{t.disabled.title}</h1>
        <p className="mt-2 text-muted leading-relaxed">{t.disabled.body}</p>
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

  const stat = "rounded-[20px] bg-surface ring-1 ring-line p-3 grid gap-0.5 content-start";
  const action = "btn btn-quiet min-h-12 px-2 text-[0.95rem] w-full";

  return wrap(
    <>
      <header className="flex items-center gap-3">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" width={48} height={48} className="w-12 h-12 shrink-0 rounded-full object-cover ring-1 ring-line" />
        ) : (
          <span aria-hidden className="w-12 h-12 shrink-0 rounded-full grid place-items-center font-bold bg-bayo-solid text-white">
            {c.store_name.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight truncate">{c.store_name}</h1>
          <p className="text-sm text-muted truncate">{f(t.hello, { name: c.name })}</p>
        </div>
        {/* A plain link back to this page: re-reads the list without the last notice. */}
        <a href={`/c/${token}`} className="btn btn-sm btn-quiet shrink-0">{t.refresh}</a>
      </header>

      {notice && (
        <p
          role={notice.tone === "bad" ? "alert" : "status"}
          className={`mt-4 rounded-[16px] px-4 py-3 font-medium ${notice.tone === "bad" ? "bg-bad/10 text-bad" : "bg-ok/10 text-ok"}`}
        >
          {notice.text}
        </p>
      )}

      <dl className="mt-4 grid grid-cols-3 gap-2">
        <div className={stat}>
          <dt className="text-xs text-muted">{t.left}</dt>
          <dd className="text-2xl font-bold">{num(open.length, lang)}</dd>
        </div>
        <div className={stat}>
          <dt className="text-xs text-muted">{t.toCollect}</dt>
          <dd className="font-bold leading-snug">{money(stillToCollect, lang)}</dd>
        </div>
        <div className={stat}>
          <dt className="text-xs text-muted">{t.collectedToday}</dt>
          <dd className="font-bold leading-snug text-ok">{money(collectedToday, lang)}</dd>
        </div>
      </dl>

      <section aria-labelledby="c-open" className="mt-7">
        <h2 id="c-open" className="text-lg font-bold">{t.open}</h2>
        {open.length === 0 ? (
          <p className="mt-3 panel px-5 py-8 text-center text-muted leading-relaxed">{t.none}</p>
        ) : (
          <ul className="mt-3 grid gap-4">
            {open.map((o) => {
              const amount = toCollect(o);
              const wa = `https://wa.me/${o.phone}?text=${encodeURIComponent(f(t.waMessage, { name: o.customer_name, store: c.store_name, ref: o.ref }))}`;
              // Governorates are stored in Arabic, which Maps understands; the address is as the customer wrote it.
              const place = [o.address, o.governorate, "Iraq"].filter(Boolean).join(", ");
              const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
              return (
                <li key={o.id} className="panel p-4 grid gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-muted"><bdi dir="ltr">#{o.ref}</bdi></p>
                      <h3 className="text-xl font-bold leading-snug [overflow-wrap:anywhere]">{o.customer_name}</h3>
                      <p className="text-sm text-muted"><bdi dir="ltr">{displayPhone(o.phone)}</bdi></p>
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

                  <div className="rounded-[16px] bg-paper/70 p-3 text-[0.95rem] grid gap-1">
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
                    <p className="text-muted">{f(t.items, { n: num(pieces(o), lang) })}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <a href={`tel:+${o.phone}`} className={action}>{t.call}</a>
                    <a href={wa} target="_blank" rel="noopener noreferrer" className={action}>{t.whatsapp}</a>
                    <a href={map} target="_blank" rel="noopener noreferrer" className={action}>{t.map}</a>
                  </div>

                  <form action={markDelivered}>
                    <input type="hidden" name="token" value={token} />
                    <input type="hidden" name="id" value={o.id} />
                    <SubmitButton
                      pending={m.common.loading}
                      className="btn w-full min-h-14 text-lg bg-[#16794a] text-white hover:bg-[#11643c] dark:bg-[#1f8a57]"
                    >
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
              <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate">{o.customer_name}</p>
                  <p className="text-sm text-muted">
                    <bdi dir="ltr">#{o.ref}</bdi>
                    {m.store.listSep}
                    {o.cash_collected ? f(t.cash, { amount: money(o.total, lang) }) : t.paid}
                  </p>
                </div>
                <form action={undoDelivered}>
                  <input type="hidden" name="token" value={token} />
                  <input type="hidden" name="id" value={o.id} />
                  <SubmitButton pending={m.common.loading} className="btn btn-sm btn-quiet">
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
