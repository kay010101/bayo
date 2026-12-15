import { NextResponse, type NextRequest } from "next/server";
import { getMerchant } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { parseFilter } from "../filters";
import { findOrders } from "../query";

/** Upper bound for one file; the page shows 200, a spreadsheet can take far more. */
const MAX_ROWS = 20_000;

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (= + - @, tab, CR) gets a leading apostrophe:
 * names and addresses come from strangers filling the store's checkout.
 */
function cell(v: string | number) {
  if (typeof v === "number") return String(v);
  let s = v.replace(/\r\n|\r|\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\s]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest) {
  // Same check as requireStore(): a valid session whose user still owns the store.
  const me = await getMerchant();
  if (!me) return NextResponse.redirect(new URL("/login", req.url));
  const { store } = me;
  const { m } = await getI18n();
  const t = m.merchant.orderTools.csv;
  const o = m.merchant.orders;
  const sep = m.merchant.listSep;
  const sp = req.nextUrl.searchParams;
  const filter = parseFilter({ s: sp.get("s") ?? "", q: sp.get("q") ?? "", range: sp.get("range") ?? "" });

  const rows = await findOrders<{ at: string; courier_name: string | null }>(
    store.id,
    filter,
    MAX_ROWS,
    sql`, to_char(created_at at time zone 'Asia/Baghdad', 'YYYY-MM-DD HH24:MI') as at,
        (select c.name from couriers c where c.id = orders.courier_id and c.store_id = orders.store_id) as courier_name`,
  );
  const tf = m.merchant.orderFlow;

  const header = [t.ref, t.date, t.status, t.customer, t.phone, t.governorate, t.address, t.landmark, t.items, t.subtotal, t.delivery, t.discount, tf.csvCoupon, t.total, t.payment, tf.csvCourier];
  const lines = [header.map(cell).join(",")];
  for (const r of rows) {
    const status = m.common.orderStatus[r.status] ?? r.status;
    const items = r.items
      .map((it) => {
        const choices = Object.values(it.choices);
        return `${it.name}${choices.length ? ` (${choices.join(sep)})` : ""} ${f(o.qty, { qty: it.qty })}`;
      })
      .join(" | ");
    const payment =
      r.payment_method === "cod"
        ? o.paymentCod
        : `${r.payment_method === "transfer" ? m.merchant.transfer.telegramPayment : f(o.paymentOnline, { status: "" }).replace(/[،,]\s*$/, "")} - ${m.common.paymentStatus[r.payment_status] ?? r.payment_status}`;
    lines.push(
      [
        r.ref,
        r.at,
        r.flagged ? `${status} (${m.merchant.orderTools.flagged})` : status,
        r.customer_name,
        // "0770 123 4567": the spaces keep it text, so Excel keeps the leading 0.
        displayPhone(r.phone),
        m.common.governorates[r.governorate] ?? r.governorate,
        r.address,
        r.landmark,
        items,
        r.subtotal,
        r.delivery_fee,
        r.discount,
        r.coupon_code ?? "",
        r.total,
        payment,
        r.courier_name ?? "",
      ]
        .map(cell)
        .join(","),
    );
  }

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(new Date()); // YYYY-MM-DD
  // BOM first: without it Excel reads UTF-8 as Windows-1256/1252 and the Arabic turns to garbage.
  const body = "﻿" + lines.join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bayo-orders-${today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
