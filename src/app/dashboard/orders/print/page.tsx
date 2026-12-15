import Link from "next/link";
import type { Metadata } from "next";
import { requireStore } from "@/lib/auth";
import { isUuid, sql, type Order } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { imgUrl } from "@/lib/img";
import { getI18n } from "@/i18n/server";
import { count, dateFmt, f, money } from "@/i18n/format";
import { AutoPrint, PrintButton } from "./PrintControls";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.orderTools.print.title };
}

const MAX = 200;
/** Lines of items that fit on an A6 label next to everything else. */
const MAX_LINES = 6;

/*
 * Print: the dashboard shell (sidebar, header, bottom nav, this page's toolbar) is hidden by hiding every element
 * that is not #bayo-labels, inside it, or one of its ancestors. Each .bayo-sheet is one A4 page with 2 x 2 A6 labels.
 */
const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
@media print {
  html, body { background: #fff !important; }
  body *:not(#bayo-labels, #bayo-labels *, :has(#bayo-labels)) { display: none !important; }
  :has(#bayo-labels) {
    display: block !important; position: static !important; margin: 0 !important; padding: 0 !important;
    max-width: none !important; width: auto !important; min-height: 0 !important; height: auto !important;
    border: 0 !important; box-shadow: none !important; background: #fff !important; overflow: visible !important;
  }
  #bayo-labels { display: block !important; margin: 0 !important; padding: 0 !important; }
  .bayo-sheet {
    display: grid !important; grid-template-columns: 105mm 105mm !important; grid-template-rows: 148.4mm 148.4mm !important;
    gap: 0 !important; width: 210mm; height: 296.8mm; margin: 0 !important; overflow: hidden;
    break-after: page; page-break-after: always;
  }
  .bayo-sheet:last-child { break-after: auto; page-break-after: auto; }
  .bayo-label {
    width: 105mm; height: 148.4mm; padding: 6mm !important; border-radius: 0 !important;
    border: 0.3mm dashed #888 !important; box-shadow: none !important;
    background: #fff !important; color: #000 !important; overflow: hidden;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .bayo-label * { color: #000 !important; border-color: #000 !important; }
  .bayo-label .lbl-muted { color: #444 !important; }
}`;

function chunk<T>(list: T[], n: number) {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

export default async function PrintLabels({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.merchant.orderTools.print;
  const sep = m.merchant.listSep;
  const raw = (await searchParams).ids;
  // ?ids=a,b,c or ?ids=a&ids=b — kept in the order they were picked.
  const ids = [
    ...new Set(
      (Array.isArray(raw) ? raw : [raw ?? ""])
        .flatMap((v) => v.split(","))
        .map((s) => s.trim().toLowerCase())
        .filter(isUuid),
    ),
  ].slice(0, MAX);

  // Scoped to this store: ids of other stores' orders simply match nothing.
  const rows = ids.length ? await sql<Order[]>`select * from orders where store_id = ${store.id} and id = any(${ids}::uuid[])` : [];
  const byId = new Map(rows.map((o) => [o.id, o]));
  const picked = ids.map((id) => byId.get(id)).filter((o): o is Order => !!o);
  // Cancelled and fake orders never go out with a courier: no label for them, and we say how many were left out.
  const orders = picked.filter((o) => o.status !== "cancelled" && !o.flagged);
  const skipped = picked.length - orders.length;
  const logo = imgUrl(store.logo_image_id, 160);
  const day = dateFmt(locale, { dateStyle: "medium" });

  return (
    <div>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{t.title}</h1>
          {orders.length > 0 && <p className="mt-1 text-sm text-muted max-w-prose">{t.tip}</p>}
          {skipped > 0 && (
            <p role="status" className="mt-1 text-sm font-medium max-w-prose">
              {count(skipped, m.merchant.orderFlow.printSkipped, locale)}
            </p>
          )}
        </div>
        <div className="flex gap-2 max-sm:w-full">
          <Link href="/dashboard/orders" className="btn btn-quiet max-sm:flex-1">{t.back}</Link>
          {orders.length > 0 && <PrintButton label={t.print} />}
        </div>
      </div>

      {orders.length === 0 ? (
        skipped === 0 && <p className="mt-8 panel px-6 py-10 text-center text-muted">{t.none}</p>
      ) : (
        <>
          <AutoPrint />
          <div id="bayo-labels" className="mt-6 grid gap-4">
            {chunk(orders, 4).map((sheet, si) => (
              <div key={si} className="bayo-sheet grid gap-4 sm:grid-cols-2">
                {sheet.map((o) => {
                  const paid = o.payment_method !== "cod" && o.payment_status === "paid";
                  const shown = o.items.length > MAX_LINES ? o.items.slice(0, MAX_LINES - 1) : o.items;
                  const hidden = o.items.length - shown.length;
                  return (
                    <article key={o.id} className="bayo-label panel p-5 flex flex-col gap-2.5 text-[10pt] leading-snug">
                      <header className="flex items-center gap-2 border-b border-line pb-2">
                        {logo && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={logo} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                        )}
                        <span className="font-semibold truncate flex-1 min-w-0">{store.name}</span>
                        <span className="lbl-muted text-muted text-[8.5pt] shrink-0">{day.format(new Date(o.created_at))}</span>
                      </header>

                      <p className="display font-bold text-[24pt] leading-none tracking-wider text-center" dir="ltr">#{o.ref}</p>

                      <div className="grid gap-1">
                        <p>
                          <span className="lbl-muted text-muted">{t.to}: </span>
                          <bdi className="font-bold text-[12.5pt] [overflow-wrap:anywhere]">{o.customer_name}</bdi>
                        </p>
                        <p>
                          <span className="lbl-muted text-muted">{t.phone}: </span>
                          <bdi dir="ltr" className="font-bold text-[12.5pt]">{displayPhone(o.phone)}</bdi>
                        </p>
                        <p className="[overflow-wrap:anywhere]">
                          <span className="lbl-muted text-muted">{t.address}: </span>
                          <span className="font-semibold">{m.common.governorates[o.governorate] ?? o.governorate}</span>
                          {sep}
                          <bdi>{o.address}</bdi>
                        </p>
                        {o.landmark && (
                          <p className="[overflow-wrap:anywhere]">
                            <span className="lbl-muted text-muted">{t.landmark}: </span>
                            <bdi>{o.landmark}</bdi>
                          </p>
                        )}
                      </div>

                      <div className="flex-1 min-h-0 overflow-hidden border-t border-line pt-2">
                        <p className="lbl-muted text-muted text-[8.5pt]">{t.items}</p>
                        <ul className="grid gap-0.5 text-[9.5pt]">
                          {shown.map((it, i) => (
                            <li key={i} className="flex gap-2">
                              <span className="flex-1 min-w-0 truncate">
                                {it.name}
                                {Object.values(it.choices).length > 0 && ` (${Object.values(it.choices).join(sep)})`}
                              </span>
                              <span className="shrink-0 font-semibold">{f(m.merchant.orders.qty, { qty: it.qty })}</span>
                            </li>
                          ))}
                          {hidden > 0 && <li className="lbl-muted text-muted">{f(t.more, { n: hidden })}</li>}
                        </ul>
                      </div>

                      <div className="rounded-[10px] border-2 border-ink px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-[9pt] font-semibold">{t.collect}</span>
                        {paid ? (
                          <span className="text-[10pt] font-bold text-end">{t.paid}</span>
                        ) : (
                          <span className="display text-[19pt] font-bold leading-none whitespace-nowrap">{money(o.total, locale)}</span>
                        )}
                      </div>

                      <p className="text-[9pt] border-b border-dashed border-line pb-1 min-h-[2.2em] [overflow-wrap:anywhere] line-clamp-2">
                        <span className="lbl-muted text-muted">{t.note} </span>
                        <bdi>{o.note}</bdi>
                      </p>
                    </article>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
