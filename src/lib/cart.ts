"use client";

import { useCallback, useSyncExternalStore } from "react";

export type CartLine = {
  key: string; // productId + choices
  productId: string;
  name: string;
  price: number;
  image: string | null;
  choices: Record<string, string>;
  qty: number;
};

const storageKey = (slug: string) => `bayo:cart:${slug}`;
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: CartLine[] }>();
const EMPTY: CartLine[] = [];
/** Same limits the order API enforces. */
export const MAX_LINES = 30;
export const MAX_QTY = 99;

/** localStorage is user-editable: keep only well-formed lines so a bad value can't crash the store. */
function sanitize(v: unknown): CartLine[] {
  if (!Array.isArray(v)) return EMPTY;
  const out: CartLine[] = [];
  for (const l of v) {
    if (!l || typeof l !== "object") continue;
    const x = l as Partial<CartLine>;
    const qty = Math.floor(Number(x.qty));
    const price = Number(x.price);
    if (typeof x.productId !== "string" || typeof x.key !== "string" || !(qty > 0) || !Number.isFinite(price)) continue;
    const choices: Record<string, string> = {};
    if (x.choices && typeof x.choices === "object")
      for (const [k, val] of Object.entries(x.choices)) if (typeof val === "string") choices[k] = val;
    out.push({
      key: x.key,
      productId: x.productId,
      name: String(x.name ?? ""),
      price,
      image: typeof x.image === "string" ? x.image : null,
      choices,
      qty: Math.min(MAX_QTY, qty),
    });
    if (out.length >= MAX_LINES) break;
  }
  return out;
}

function read(slug: string): CartLine[] {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey(slug));
  } catch {
    return EMPTY;
  }
  const hit = cache.get(slug);
  if (hit && hit.raw === raw) return hit.value;
  let value: CartLine[] = EMPTY;
  try {
    value = raw ? sanitize(JSON.parse(raw)) : EMPTY;
  } catch {
    value = EMPTY;
  }
  cache.set(slug, { raw, value });
  return value;
}

function write(slug: string, lines: CartLine[]) {
  try {
    localStorage.setItem(storageKey(slug), JSON.stringify(lines));
  } catch {
    /* storage unavailable: cart lives for this page only */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function useCart(slug: string) {
  const lines = useSyncExternalStore(subscribe, () => read(slug), () => EMPTY);

  const add = useCallback(
    (line: Omit<CartLine, "key" | "qty">, qty = 1) => {
      const key = line.productId + JSON.stringify(line.choices);
      const cur = read(slug);
      const found = cur.find((l) => l.key === key);
      const next = found
        ? cur.map((l) => (l.key === key ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l))
        : cur.length >= MAX_LINES
          ? cur
          : [...cur, { ...line, key, qty: Math.max(1, Math.min(MAX_QTY, Math.floor(qty))) }];
      write(slug, next);
    },
    [slug],
  );
  const setQty = useCallback(
    (key: string, qty: number) =>
      write(
        slug,
        read(slug)
          .map((l) => (l.key === key ? { ...l, qty: Math.max(0, Math.min(MAX_QTY, Math.floor(qty) || 0)) } : l))
          .filter((l) => l.qty > 0),
      ),
    [slug],
  );
  const clear = useCallback(() => write(slug, []), [slug]);
  /** Swap in a whole new list (the checkout's server price/stock refresh). Goes through the same sanitizer. */
  const replace = useCallback((next: CartLine[]) => write(slug, sanitize(next)), [slug]);

  const count = lines.reduce((a, l) => a + l.qty, 0);
  const subtotal = lines.reduce((a, l) => a + l.qty * l.price, 0);
  return { lines, add, setQty, clear, replace, count, subtotal };
}

/* ---------- "Order accepted" marker ----------
 * The checkout sets it when the order API accepts an order, then navigates to the order page; the order page clears
 * the cart and the marker. If the connection drops in between, the cart is still there and the cart page shows
 * "your order arrived: open the order page" instead of letting the customer order twice by mistake. */

export type PlacedMarker = { ref: string; at: number };
const placedKey = (slug: string) => `bayo:placed:${slug}`;
const MARKER_TTL = 24 * 60 * 60_000;

export function markPlaced(slug: string, ref: string) {
  try {
    localStorage.setItem(placedKey(slug), JSON.stringify({ ref, at: Date.now() }));
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}

/** Raw value, for useSyncExternalStore (a string compares by value, so it doesn't loop). */
export function readPlacedMarkerRaw(slug: string): string | null {
  try {
    return localStorage.getItem(placedKey(slug));
  } catch {
    return null;
  }
}

export function parsePlacedMarker(raw: string | null): PlacedMarker | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PlacedMarker>;
    if (typeof v.ref !== "string" || !/^[A-Z0-9]{6}$/.test(v.ref) || typeof v.at !== "number") return null;
    if (Date.now() - v.at > MARKER_TTL) return null;
    return { ref: v.ref, at: v.at };
  } catch {
    return null;
  }
}

export function clearPlacedMarker(slug: string) {
  try {
    localStorage.removeItem(placedKey(slug));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

/** Subscribe to cart / marker changes (this tab and other tabs). */
export const subscribeCart = subscribe;
/** The cart as stored right now (outside React's render, e.g. after an await). */
export const readCart = read;
