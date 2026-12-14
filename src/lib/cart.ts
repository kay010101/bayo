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
    value = raw ? (JSON.parse(raw) as CartLine[]) : EMPTY;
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
        ? cur.map((l) => (l.key === key ? { ...l, qty: Math.min(99, l.qty + qty) } : l))
        : [...cur, { ...line, key, qty }];
      write(slug, next);
    },
    [slug],
  );
  const setQty = useCallback(
    (key: string, qty: number) =>
      write(
        slug,
        read(slug)
          .map((l) => (l.key === key ? { ...l, qty: Math.max(0, Math.min(99, qty)) } : l))
          .filter((l) => l.qty > 0),
      ),
    [slug],
  );
  const clear = useCallback(() => write(slug, []), [slug]);

  const count = lines.reduce((a, l) => a + l.qty, 0);
  const subtotal = lines.reduce((a, l) => a + l.qty * l.price, 0);
  return { lines, add, setQty, clear, count, subtotal };
}
