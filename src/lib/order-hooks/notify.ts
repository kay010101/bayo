// Owned by the notifications feature. Called by the order API after an order is saved. Must never throw.
import { sql, type Order, type Store } from "@/lib/db";
import { DEFAULT_LOCALE, DIR, HTML_LANG, isLocale, type Locale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { escapeHtml as esc, sendMessage, telegramEnabled, type SendResult } from "@/lib/telegram";
import { pushEnabled, sendPush, type PushPayload } from "@/lib/push";

type NewOrder = Pick<Order, "id" | "ref" | "customer_name" | "phone" | "governorate" | "total" | "items" | "payment_method">;

/** Most item lines in one alert; the rest are summed up as "and N more". */
const MAX_LINES = 15;
const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + "…" : s);

/** The language a store's alerts are written in. */
export function storeAlertLocale(store: Pick<Store, "default_lang">): Locale {
  return isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
}

/** Drop a chat that Telegram says is gone (bot blocked / chat deleted), so the dashboard shows "not connected". */
export async function forgetGoneChat(storeId: string, chatId: string, res: SendResult) {
  if (res.ok || !res.gone) return;
  try {
    await sql`update stores set telegram_chat_id = null where id = ${storeId} and telegram_chat_id = ${chatId}`;
  } catch {
    /* best effort */
  }
}

export function orderAlertText(store: Pick<Store, "name" | "default_lang">, order: NewOrder): string {
  const locale = storeAlertLocale(store);
  const m = messagesFor(locale);
  const t = m.merchant.telegram.bot;
  const items = Array.isArray(order.items) ? order.items : [];

  const lines = items.slice(0, MAX_LINES).map((it) => {
    const choices = Object.values(it.choices ?? {}).filter(Boolean).join(m.merchant.listSep);
    const name = clip(String(it.name ?? ""), 80) + (choices ? ` (${clip(choices, 60)})` : "");
    return `• ${esc(name)} × ${num(Number(it.qty) || 0, locale)}`;
  });
  if (items.length > MAX_LINES) lines.push(`• ${esc(f(t.more, { n: num(items.length - MAX_LINES, locale) }))}`);

  const gov = m.common.governorates[order.governorate] ?? order.governorate;
  const pay = order.payment_method === "wayl" ? t.paymentWayl : order.payment_method === "transfer" ? m.merchant.transfer.telegramPayment : t.paymentCod;

  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  const url = `${base}/dashboard/orders#${encodeURIComponent(order.ref)}`;
  // Telegram only links real public URLs; on localhost show the address as text instead.
  const link = /^https:\/\/[^/]+\.[^/]+/.test(base) ? `<a href="${esc(url)}">${esc(t.open)}</a>` : base ? esc(url) : "";

  return [
    `🛍 <b>${esc(t.newOrder)}</b> · <code>${esc(order.ref)}</code>`,
    `<i>${esc(clip(store.name, 80))}</i>`,
    "",
    `<b>${esc(t.customer)}:</b> ${esc(clip(order.customer_name, 80))}`,
    `<b>${esc(t.governorate)}:</b> ${esc(gov)}`,
    `<b>${esc(t.items)}:</b>`,
    ...lines,
    `<b>${esc(t.total)}:</b> ${esc(money(order.total, locale))}`,
    `<b>${esc(t.payment)}:</b> ${esc(pay)}`,
    ...(link ? ["", link] : []),
  ].join("\n");
}

/**
 * Push notification for the merchant app. Privacy: only the ref, the customer's first name, the governorate and the total
 * (no phone, address or items), since it shows on a lock screen.
 */
export function orderPushPayload(store: Pick<Store, "default_lang">, order: Pick<NewOrder, "ref" | "customer_name" | "governorate" | "total">): PushPayload {
  const locale = storeAlertLocale(store);
  const m = messagesFor(locale);
  const firstName = clip(String(order.customer_name ?? "").trim().split(/\s+/)[0] ?? "", 40);
  const gov = m.common.governorates[order.governorate] ?? order.governorate;
  return {
    title: f(m.merchant.push.newOrderTitle, { ref: order.ref }),
    body: [firstName, gov, money(order.total, locale)].filter(Boolean).join(" · "),
    url: `/dashboard/orders#${encodeURIComponent(order.ref)}`,
    tag: `order-${order.ref}`,
    lang: HTML_LANG[locale],
    dir: DIR[locale],
  };
}

async function telegramAlert(store: Store, order: NewOrder) {
  try {
    const chatId = store.telegram_chat_id;
    if (!chatId || !telegramEnabled()) return;
    const res = await sendMessage(chatId, orderAlertText(store, order));
    await forgetGoneChat(store.id, chatId, res);
  } catch {
    // An alert must never break or slow down an order.
  }
}

async function pushAlert(store: Store, order: NewOrder) {
  try {
    if (!pushEnabled()) return;
    await sendPush(store.id, orderPushPayload(store, order));
  } catch {
    // Same rule as Telegram: never break an order.
  }
}

export async function notifyNewOrder(store: Store, order: NewOrder): Promise<void> {
  // Telegram and push go out side by side; neither waits on or breaks the other.
  await Promise.allSettled([telegramAlert(store, order), pushAlert(store, order)]);
}
