import { sql } from "@/lib/db";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { f } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { escapeHtml as esc, LINK_CODE_RE, linkCodeFresh, sendMessage, verifyWebhookSecret } from "@/lib/telegram";

const MAX_BODY = 64 * 1024;
/** "/start <code>" as sent by a t.me/<bot>?start=<code> deep link (also "/start@BotName <code>"). */
const START = /^\/start(?:@[A-Za-z0-9_]+)?\s+(\S{1,64})\s*$/;

/** Telegram retries anything that is not 2xx, so every answer is a plain 200. */
const done = () => new Response("ok", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

type Update = { message?: { text?: unknown; chat?: { id?: unknown; type?: unknown } } };

// Telegram calls this for every update the bot gets (see the setup note in src/lib/telegram.ts).
// Only "/start <code>" from a private chat does anything: it links that chat to the store that made the code.
export async function POST(req: Request) {
  try {
    if (!verifyWebhookSecret(req.headers.get("x-telegram-bot-api-secret-token"))) return done();
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return done();
    const raw = await req.text();
    if (raw.length > MAX_BODY) return done();

    let update: Update;
    try {
      update = JSON.parse(raw) as Update;
    } catch {
      return done();
    }
    const msg = update?.message;
    const chatId = msg?.chat?.id;
    if (!msg || typeof msg.text !== "string" || msg.chat?.type !== "private") return done();
    if (typeof chatId !== "number" || !Number.isSafeInteger(chatId)) return done();

    const code = START.exec(msg.text.trim())?.[1];
    if (!code) return done(); // a plain /start or any other message: ignore

    const ar = messagesFor("ar").merchant.telegram.bot;
    const rows =
      LINK_CODE_RE.test(code) && linkCodeFresh(code)
        ? await sql<{ name: string; default_lang: string }[]>`
            update stores set telegram_chat_id = ${String(chatId)}, telegram_link_code = null
            where telegram_link_code = ${code}
            returning name, default_lang`
        : [];
    const store = rows[0];
    if (!store) {
      await sendMessage(chatId, esc(ar.invalid));
      return done();
    }

    // Arabic always, plus the store's own language when it is a different one.
    const lang = isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
    const parts = [f(ar.linked, { store: store.name })];
    if (lang !== "ar") parts.push(f(messagesFor(lang).merchant.telegram.bot.linked, { store: store.name }));
    await sendMessage(chatId, parts.map(esc).join("\n\n"));
  } catch {
    // Never make Telegram retry: a failed link just means the merchant taps the link again.
  }
  return done();
}
