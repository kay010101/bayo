// Web Push for the merchant app (installed dashboard). Server only.
// Needs VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (mailto:... or https://...); without them the feature hides.
import { sendNotification, type PushSubscription as WebPushSubscription } from "web-push";
import { sql } from "@/lib/db";

/** What the service worker (public/sw.js) reads from a push. Keep it small: no phone, address or items. */
export type PushPayload = {
  title: string;
  body: string;
  /** Same-origin dashboard path, e.g. /dashboard/orders#AB12. */
  url: string;
  /** Notifications with the same tag replace each other. */
  tag?: string;
  lang?: string;
  dir?: "rtl" | "ltr";
};

type Vapid = { subject: string; publicKey: string; privateKey: string };

function vapid(): Vapid | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject = process.env.VAPID_SUBJECT?.trim() ?? "";
  if (!publicKey || !privateKey || !/^(mailto:|https:\/\/)/.test(subject)) return null;
  return { subject, publicKey, privateKey };
}

/** True when push can be sent. */
export const pushEnabled = () => vapid() !== null;

/** The public key the browser subscribes with, or null when push isn't set up (the card then shows "not available"). */
export const pushPublicKey = () => vapid()?.publicKey ?? null;

/** Most devices one user can get alerts on; the oldest drop off first. */
export const MAX_DEVICES_PER_USER = 10;

type Row = { id: string; endpoint: string; p256dh: string; auth: string };

/**
 * Sends one notification to every subscribed device of a store (optionally only one user's, or one endpoint).
 * Drops subscriptions the push service says are gone (404/410). Never throws.
 */
export async function sendPush(
  storeId: string,
  payload: PushPayload,
  only?: { userId?: string; endpoint?: string },
): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  try {
    const keys = vapid();
    if (!keys) return result;
    const rows = await sql<Row[]>`
      select id, endpoint, p256dh, auth from push_subscriptions
      where store_id = ${storeId}
        ${only?.userId ? sql`and user_id = ${only.userId}` : sql``}
        ${only?.endpoint ? sql`and endpoint = ${only.endpoint}` : sql``}`;
    if (!rows.length) return result;

    const body = JSON.stringify(payload);
    const gone: string[] = [];
    await Promise.all(
      rows.map(async (r) => {
        const sub: WebPushSubscription = { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } };
        try {
          await sendNotification(sub, body, {
            vapidDetails: keys,
            TTL: 60 * 60 * 24, // a day: an order alert older than that is noise
            urgency: "high",
            timeout: 10_000,
          });
          result.sent++;
        } catch (e) {
          result.failed++;
          const status = (e as { statusCode?: number } | null)?.statusCode;
          if (status === 404 || status === 410) gone.push(r.id);
        }
      }),
    );
    if (gone.length) {
      try {
        await sql`delete from push_subscriptions where id in ${sql(gone)}`;
      } catch {
        /* best effort */
      }
    }
  } catch {
    // A notification must never break the caller (order flow, settings).
  }
  return result;
}
