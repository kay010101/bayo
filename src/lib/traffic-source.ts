/**
 * Where a store visit came from (Pro "traffic sources" report). Pure: used by the storefront <Beacon> to classify the
 * first page of a tab session, by /api/s/[slug]/hit to validate what it stores, and by the dashboard to label it.
 *
 * Stored value: "<bucket>" or "<bucket>:<tag>", where tag is the store link's ?ref= value (e.g. "instagram:ig_story").
 */

export const SOURCES = ["instagram", "tiktok", "facebook", "whatsapp", "google", "direct", "other"] as const;
export type Source = (typeof SOURCES)[number];

/** The ready-made links the dashboard offers (?ref=…), in display order. */
export const READY_TAGS = ["ig_bio", "ig_story", "ad", "tt", "wa", "fb"] as const;
export type ReadyTag = (typeof READY_TAGS)[number];

const TAG = /^[a-z0-9_-]{1,24}$/;
/** What the hit API accepts and stores. */
export const SOURCE_VALUE = /^(instagram|tiktok|facebook|whatsapp|google|direct|other)(?::[a-z0-9_-]{1,24})?$/;

export function isSource(v: unknown): v is Source {
  return typeof v === "string" && (SOURCES as readonly string[]).includes(v);
}

/** "instagram:ig_story" → { source: "instagram", tag: "ig_story" }. Unknown or empty → null source. */
export function splitSource(v: string | null | undefined): { source: Source | null; tag: string } {
  if (!v || !SOURCE_VALUE.test(v)) return { source: null, tag: "" };
  const [s, tag = ""] = v.split(":");
  return { source: s as Source, tag };
}

/** utm_source / ?ref= words: "ig", "instagram", "ig_story", "tt", "tiktok", "fb", "wa", "google"… */
function fromWord(w: string): Source | null {
  if (/^(ig|insta|instagram)(?:[_-]|$)/.test(w)) return "instagram";
  if (/^(tt|tiktok|tik_tok)(?:[_-]|$)/.test(w)) return "tiktok";
  if (/^(fb|facebook|meta|messenger)(?:[_-]|$)/.test(w)) return "facebook";
  if (/^(wa|whatsapp)(?:[_-]|$)/.test(w)) return "whatsapp";
  if (/^(google|gg)(?:[_-]|$)/.test(w)) return "google";
  return null;
}

/** A referrer's host: l.instagram.com (link-in-bio and story links), lm.facebook.com, wa.me, google.iq … */
function fromHost(host: string): Source | null {
  const h = host.toLowerCase().replace(/^www\./, "");
  const is = (d: string) => h === d || h.endsWith(`.${d}`);
  if (is("instagram.com") || is("cdninstagram.com") || h === "instagr.am") return "instagram";
  if (is("tiktok.com") || is("tiktokv.com")) return "tiktok";
  if (is("facebook.com") || is("fb.com") || is("fb.me") || is("messenger.com") || h === "m.me") return "facebook";
  if (h === "wa.me" || is("whatsapp.com") || is("whatsapp.net")) return "whatsapp";
  if (/(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h)) return "google";
  return null;
}

/** In-app browsers say who they are even when they send no referrer. */
function fromAgent(ua: string): Source | null {
  if (/Instagram/i.test(ua)) return "instagram";
  if (/musical_ly|BytedanceWebview|TikTok|trill_\d/i.test(ua)) return "tiktok";
  if (/FBAN|FBAV|FB_IAB|FBIOS|\bMessenger/i.test(ua)) return "facebook";
  if (/WhatsApp/i.test(ua)) return "whatsapp";
  return null;
}

/**
 * Classify the landing page of a visit. Order: utm_source, ?ref=, the referrer's domain, the in-app browser,
 * ad click ids; links with an unknown tag or from another site are "other"; nothing at all is "direct".
 * The ?ref= value is kept as the tag so merchants can compare their bio, story and ad links.
 */
export function classifySource({ url, referrer, ua }: { url: string; referrer: string; ua: string }): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "direct";
  }
  const p = u.searchParams;
  const utm = (p.get("utm_source") ?? "").trim().toLowerCase();
  const refRaw = (p.get("ref") ?? "").trim().toLowerCase();
  let tag = TAG.test(refRaw) ? refRaw : "";
  // Instagram adds these to the profile link on its own.
  if (!tag && /^(ig|instagram)$/.test(utm) && /link_in_bio/i.test(p.get("utm_content") ?? "")) tag = "ig_bio";

  let host = "";
  try {
    host = referrer ? new URL(referrer).hostname : "";
  } catch {
    host = "";
  }
  const external = !!host && host !== u.hostname;

  const source: Source =
    (utm && fromWord(utm)) ||
    (tag && fromWord(tag)) ||
    (external && fromHost(host)) ||
    fromAgent(ua) ||
    (p.has("ttclid") ? "tiktok" : null) ||
    (p.has("gclid") ? "google" : null) ||
    (p.has("fbclid") ? "facebook" : null) ||
    (utm || refRaw || external ? "other" : "direct");
  return tag ? `${source}:${tag}` : source;
}
