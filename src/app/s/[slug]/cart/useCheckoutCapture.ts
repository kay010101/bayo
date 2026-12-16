"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_LINES, MAX_QTY, readCart, useCart, type CartLine } from "@/lib/cart";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { inDesignPreview } from "../_ui/designPreview";

/**
 * Abandoned-checkout capture and "refill my cart" links. Both hooks are called from Checkout.tsx (one line each) and
 * keep all of their logic here.
 *
 * useCheckoutCapture: once the shopper has typed a valid Iraqi phone, the phone, name, governorate and cart lines go
 * to /api/s/<slug>/checkout-draft: right after they leave the name / phone / governorate field, 5 s after the last
 * change, and when the tab is hidden (sendBeacon). The same content is never sent twice. Nothing is sent from the
 * design editor's preview iframe. The server keeps one open draft per phone and drops it when the order is placed.
 *
 * useCartRestore: /s/<slug>/cart?restore=<token> (the link the merchant sends on WhatsApp) asks the server for that
 * draft's lines and merges them into this browser's cart, then removes the parameter from the address bar.
 */

const FIELDS = new Set(["name", "phone", "governorate"]);
const DEBOUNCE_MS = 5000;

type Values = { name: string; phone: string; governorate: string };

export function useCheckoutCapture(slug: string, v: Values, lines: CartLine[], locale: string) {
  const url = `/api/s/${slug}/checkout-draft`;
  const phone = normalizeIraqiPhone(v.phone);
  const body =
    phone && lines.length
      ? JSON.stringify({
          phone,
          name: v.name.trim().slice(0, 80),
          governorate: v.governorate,
          locale,
          items: lines.slice(0, MAX_LINES).map((l) => ({ productId: l.productId, choices: l.choices, qty: l.qty, price: l.price })),
          subtotal: lines.reduce((s, l) => s + l.qty * l.price, 0),
        })
      : null;

  const latest = useRef<string | null>(null);
  const sent = useRef<string | null>(null);

  const send = useCallback(
    (beacon: boolean) => {
      const payload = latest.current;
      if (!payload || payload === sent.current || inDesignPreview()) return;
      sent.current = payload;
      try {
        // text/plain keeps sendBeacon a simple request; the server reads the JSON either way.
        if (beacon && typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, new Blob([payload], { type: "text/plain" }))) return;
        fetch(url, { method: "POST", headers: { "Content-Type": "text/plain" }, body: payload, keepalive: true }).catch(() => {
          if (sent.current === payload) sent.current = null;
        });
      } catch {
        sent.current = null;
      }
    },
    [url],
  );

  // Debounced send after the last change (quantity, field edits).
  useEffect(() => {
    latest.current = body;
    if (!body) return;
    const t = setTimeout(() => send(false), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [body, send]);

  // Leaving one of the captured fields, or leaving the page: send now.
  useEffect(() => {
    const onOut = (e: FocusEvent) => {
      const name = e.target instanceof Element ? e.target.getAttribute("name") : null;
      // After this event's own state update has rendered, so the latest value is in the payload.
      if (name && FIELDS.has(name)) setTimeout(() => send(false), 0);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") send(true);
    };
    document.addEventListener("focusout", onOut);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("focusout", onOut);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [send]);
}

type Restored = { productId: string; name: string; price: number; image: string | null; choices: Record<string, string>; qty: number };

const isRestored = (x: unknown): x is Restored => {
  if (!x || typeof x !== "object") return false;
  const r = x as Partial<Restored>;
  return typeof r.productId === "string" && typeof r.name === "string" && Number.isFinite(r.price) && Number.isFinite(r.qty);
};

/** Returns true once a restore link has refilled the cart (the checkout then says "we brought your cart back"). */
export function useCartRestore(slug: string) {
  const { replace } = useCart(slug);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("restore");
    if (!token) return;
    // Drop the parameter right away so a reload or a shared screenshot doesn't carry it.
    params.delete("restore");
    const qs = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
    if (!/^[a-f0-9]{32}$/i.test(token) || inDesignPreview()) return;

    fetch(`/api/s/${slug}/checkout-draft/restore`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { items?: unknown } | null) => {
        const items = Array.isArray(res?.items) ? res.items.filter(isRestored) : [];
        if (!items.length) return;
        // Merge with whatever is in this browser's cart: same line → the larger quantity, new lines appended.
        const cur = readCart(slug);
        const next = [...cur];
        for (const it of items) {
          const key = it.productId + JSON.stringify(it.choices);
          const qty = Math.max(1, Math.min(MAX_QTY, Math.floor(it.qty)));
          const i = next.findIndex((l) => l.key === key);
          if (i >= 0) next[i] = { ...next[i], qty: Math.max(next[i].qty, qty) };
          else if (next.length < MAX_LINES)
            next.push({ key, productId: it.productId, name: it.name, price: it.price, image: it.image, choices: it.choices, qty });
        }
        replace(next);
        setRestored(true);
      })
      .catch(() => {
        /* offline: the customer can still add the items by hand */
      });
  }, [slug, replace]);
  return restored;
}
