"use server";

import { revalidatePath } from "next/cache";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { f } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { forgetGoneChat, storeAlertLocale } from "@/lib/order-hooks/notify";
import { escapeHtml as esc, newLinkCode, sendMessage, telegramDeepLink, telegramEnabled } from "@/lib/telegram";

export type TelegramState = { ok?: string; error?: string; link?: string } | undefined;

/** Make a fresh one-time code (replacing any older one) and return the t.me deep link that sends it to the bot. */
export async function createTelegramLink(): Promise<TelegramState> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.merchant.telegram;
  if (!telegramEnabled()) return { error: t.unavailable };
  const code = newLinkCode();
  const link = telegramDeepLink(code);
  if (!link) return { error: t.unavailable };
  try {
    await sql`update stores set telegram_link_code = ${code} where id = ${store.id}`;
  } catch {
    return { error: t.failed };
  }
  return { link };
}

export async function sendTelegramTest(): Promise<TelegramState> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.merchant.telegram;
  if (!telegramEnabled()) return { error: t.unavailable };
  const chatId = store.telegram_chat_id;
  if (!chatId) return { error: t.notConnected };
  const bot = messagesFor(storeAlertLocale(store)).merchant.telegram.bot;
  const res = await sendMessage(chatId, esc(f(bot.test, { store: store.name })));
  if (res.ok) return { ok: t.testSent };
  await forgetGoneChat(store.id, chatId, res);
  if (!res.ok && res.gone) revalidatePath("/dashboard/settings");
  return { error: t.testFailed };
}

export async function disconnectTelegram(): Promise<TelegramState> {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const t = m.merchant.telegram;
  try {
    await sql`update stores set telegram_chat_id = null, telegram_link_code = null where id = ${store.id}`;
  } catch {
    return { error: t.failed };
  }
  revalidatePath("/dashboard/settings");
  return { ok: t.disconnected };
}
