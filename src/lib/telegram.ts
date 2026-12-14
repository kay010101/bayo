/*
 * Telegram new-order alerts (server only).
 *
 * Setup for the platform owner (one time):
 *  1. In Telegram, open @BotFather, send /newbot and follow the steps. Keep the token it gives you secret.
 *  2. Set these env vars on the server and redeploy:
 *       TELEGRAM_BOT_TOKEN=123456:ABC...        (from BotFather)
 *       TELEGRAM_BOT_USERNAME=BayoOrdersBot      (the bot's username, without @)
 *       TELEGRAM_WEBHOOK_SECRET=<random 32+ chars, only A-Z a-z 0-9 _ ->   e.g. `openssl rand -hex 32`
 *     APP_URL must be the public https address of the site (used for order links).
 *  3. Point the bot at Bayo (run once, from any machine):
 *       curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
 *         --data-urlencode "url=https://<site>/api/telegram/webhook" \
 *         --data-urlencode "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
 *         --data-urlencode 'allowed_updates=["message"]' \
 *         --data-urlencode "drop_pending_updates=true"
 *     Check it with: curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getWebhookInfo"
 *  Until both TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME are set, the dashboard shows "not available yet".
 *
 * Never log or return the token: it is only ever used to build the request URL below.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const API = "https://api.telegram.org";
const TIMEOUT_MS = 5000;
/** Telegram's hard limit for one message. */
const MAX_TEXT = 4096;
/** A link code works for this long after it is made. */
export const LINK_CODE_TTL_MS = 24 * 60 * 60 * 1000;

export function telegramEnabled(): boolean {
  return !!process.env.TELEGRAM_BOT_TOKEN && !!botUsername();
}

/** The bot's username without a leading @, or null when not configured. */
export function botUsername(): string | null {
  const u = (process.env.TELEGRAM_BOT_USERNAME ?? "").trim().replace(/^@/, "");
  return /^[A-Za-z0-9_]{5,64}$/.test(u) ? u : null;
}

/** https://t.me/<bot>?start=<code> — opening it in Telegram sends "/start <code>" to the bot. */
export function telegramDeepLink(code: string): string | null {
  const u = botUsername();
  return u ? `https://t.me/${u}?start=${encodeURIComponent(code)}` : null;
}

/** Escape text for parse_mode HTML (also safe inside href="..."). */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * One-time link code: 24 random hex chars + "_" + creation time (base36), so it can expire without a DB column.
 * Only uses characters Telegram allows in a start parameter (A-Z a-z 0-9 _ -, max 64).
 */
export function newLinkCode(): string {
  return `${randomBytes(12).toString("hex")}_${Date.now().toString(36)}`;
}

export const LINK_CODE_RE = /^[0-9a-f]{24}_[0-9a-z]{6,10}$/;

/** True when the code is well formed and younger than LINK_CODE_TTL_MS. */
export function linkCodeFresh(code: string, now = Date.now()): boolean {
  if (!LINK_CODE_RE.test(code)) return false;
  const made = parseInt(code.split("_")[1], 36);
  return Number.isFinite(made) && made <= now + 60_000 && now - made < LINK_CODE_TTL_MS;
}

/** Timing-safe check of the X-Telegram-Bot-Api-Secret-Token header. False when the secret is not configured. */
export function verifyWebhookSecret(header: string | null): boolean {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  // Hash both sides so lengths match and the comparison leaks nothing about the secret's length.
  const a = createHash("sha256").update(header).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

export type SendResult =
  | { ok: true }
  | {
      ok: false;
      /** HTTP status from Telegram, or 0 for a network error / timeout / missing config. */
      status: number;
      description: string;
      /** The chat is gone for good (user blocked the bot, deleted the chat, ...): stop sending to it. */
      gone: boolean;
    };

export type SendOptions = {
  /** Default true: order links don't need a preview card. */
  disablePreview?: boolean;
  /** Send without a notification sound. */
  silent?: boolean;
};

/** Send an HTML message. Never throws; the text must already be escaped with escapeHtml where needed. */
export async function sendMessage(chatId: string | number, text: string, opts: SendOptions = {}): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, status: 0, description: "not configured", gone: false };
  const body = {
    chat_id: chatId,
    text: text.length > MAX_TEXT ? text.slice(0, MAX_TEXT - 1) + "…" : text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: opts.disablePreview ?? true },
    disable_notification: opts.silent ?? false,
  };
  try {
    const res = await fetch(`${API}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.ok) return { ok: true };
    let description = "";
    try {
      const j = (await res.json()) as { description?: unknown };
      if (typeof j.description === "string") description = j.description.slice(0, 200);
    } catch {
      /* not JSON */
    }
    const gone = res.status === 403 || (res.status === 400 && /chat not found/i.test(description));
    console.warn(`telegram: sendMessage failed (${res.status}) ${description}`);
    return { ok: false, status: res.status, description, gone };
  } catch (err) {
    // Log only the error kind: a fetch error can carry the request URL, which contains the token.
    const kind = err instanceof Error ? err.name : "error";
    console.warn(`telegram: sendMessage ${kind === "TimeoutError" ? "timed out" : `network error (${kind})`}`);
    return { ok: false, status: 0, description: kind, gone: false };
  }
}
