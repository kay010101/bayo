// Push subscriptions of the signed-in merchant's devices.
//   POST { subscription: PushSubscriptionJSON }  → save (or move) this device; keeps the newest 10 per user.
//   POST { test: true, endpoint }                → send a test notification to this device only.
//   DELETE { endpoint }                          → forget this device.
import { DIR, HTML_LANG } from "@/i18n/config";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { getMerchant } from "@/lib/auth";
import { sql } from "@/lib/db";
import { MAX_DEVICES_PER_USER, pushEnabled, sendPush } from "@/lib/push";

const MAX_BODY = 4 * 1024;
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Push services only use https endpoints; keep the column small and the value a real URL. */
function cleanEndpoint(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 1024) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

const cleanKey = (v: unknown, min: number, max: number) =>
  typeof v === "string" && v.length >= min && v.length <= max && B64URL.test(v) ? v : null;

/** Same-site JSON only: the session cookie is SameSite=Lax, and this also refuses a different Origin. */
async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(req.url).host && new URL(origin).host !== req.headers.get("host")) return null;
    } catch {
      return null;
    }
  }
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return null;
  const text = await req.text();
  if (text.length > MAX_BODY) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const me = await getMerchant();
  if (!me) return json({ error: "auth" }, 401);
  if (!pushEnabled()) return json({ error: "unavailable" }, 503);
  const body = await readBody(req);
  if (!body) return json({ error: "bad_request" }, 400);

  if (body.test === true) {
    const endpoint = cleanEndpoint(body.endpoint);
    if (!endpoint) return json({ error: "bad_request" }, 400);
    const { m, locale } = await getI18n();
    const t = m.merchant.push;
    const r = await sendPush(
      me.store.id,
      {
        title: t.testTitle,
        body: f(t.testBody, { store: me.store.name }),
        url: "/dashboard/settings",
        tag: "bayo-test",
        lang: HTML_LANG[locale],
        dir: DIR[locale],
      },
      { userId: me.session.uid, endpoint },
    );
    return r.sent > 0 ? json({ ok: true }) : json({ error: r.failed ? "send_failed" : "not_found" }, r.failed ? 502 : 404);
  }

  const sub = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
  const endpoint = cleanEndpoint(sub?.endpoint);
  // P-256 public key is 65 bytes (87 chars base64url), auth secret 16 bytes (22 chars); allow some padding slack.
  const p256dh = cleanKey(sub?.keys?.p256dh, 80, 100);
  const auth = cleanKey(sub?.keys?.auth, 16, 32);
  if (!endpoint || !p256dh || !auth) return json({ error: "bad_request" }, 400);

  try {
    await sql.begin(async (tx) => {
      // A device that was signed in to another account moves to this one.
      await tx`
        insert into push_subscriptions (user_id, store_id, endpoint, p256dh, auth)
        values (${me.session.uid}, ${me.store.id}, ${endpoint}, ${p256dh}, ${auth})
        on conflict (endpoint) do update
          set user_id = excluded.user_id, store_id = excluded.store_id, p256dh = excluded.p256dh, auth = excluded.auth,
              created_at = now()`;
      await tx`
        delete from push_subscriptions where id in (
          select id from push_subscriptions where user_id = ${me.session.uid}
          order by created_at desc, id offset ${MAX_DEVICES_PER_USER})`;
    });
  } catch {
    return json({ error: "failed" }, 500);
  }
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  const me = await getMerchant();
  if (!me) return json({ error: "auth" }, 401);
  const body = await readBody(req);
  const endpoint = cleanEndpoint(body?.endpoint);
  if (!endpoint) return json({ error: "bad_request" }, 400);
  try {
    await sql`delete from push_subscriptions where endpoint = ${endpoint} and user_id = ${me.session.uid}`;
  } catch {
    return json({ error: "failed" }, 500);
  }
  return json({ ok: true });
}
