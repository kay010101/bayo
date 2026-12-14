// Orders placed from this browser, kept in localStorage so the order page can show (and send on WhatsApp)
// the customer's own details without the server ever printing them for whoever opens /order/<ref>.

export type PlacedOrder = {
  k: string;
  name: string;
  phone: string;
  address: string;
  /** أقرب نقطة دالة. Optional: orders saved before landmarks existed don't have it. */
  landmark?: string;
  note: string;
  at: number;
};

const KEY = "bayo:orders";
const MAX = 20;
const keyOf = (slug: string, ref: string) => `${slug}/${ref}`;

export function readPlacedRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function findPlaced(raw: string | null, slug: string, ref: string): PlacedOrder | null {
  if (!raw) return null;
  try {
    const list = JSON.parse(raw) as PlacedOrder[];
    return (Array.isArray(list) && list.find((o) => o && o.k === keyOf(slug, ref))) || null;
  } catch {
    return null;
  }
}

/** Orders this browser placed at one store, newest first (for the track page's "my orders"). */
export function listPlaced(raw: string | null, slug: string): (PlacedOrder & { ref: string })[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as PlacedOrder[];
    if (!Array.isArray(list)) return [];
    const prefix = `${slug}/`;
    return list
      .filter((o) => o && typeof o.k === "string" && o.k.startsWith(prefix))
      .map((o) => ({ ...o, ref: o.k.slice(prefix.length) }))
      .filter((o) => /^[A-Z0-9]{6}$/.test(o.ref) && Number.isFinite(o.at))
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

export function rememberPlaced(slug: string, ref: string, c: Omit<PlacedOrder, "k" | "at">) {
  try {
    const raw = localStorage.getItem(KEY);
    const list = (raw ? (JSON.parse(raw) as PlacedOrder[]) : []).filter((o) => o && o.k !== keyOf(slug, ref));
    list.unshift({ ...c, k: keyOf(slug, ref), at: Date.now() });
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* storage unavailable: the order page falls back to the masked view */
  }
}
