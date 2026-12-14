"use client";

// Ad pixels (Meta, TikTok): one track() for the whole storefront. <Pixels> (in the store layout) loads the
// base snippets and tells this module which IDs the store set; events that happen before that are held briefly.
// Only product/cart facts are ever sent: never a name, phone, address or note.

import { useEffect, useSyncExternalStore } from "react";
import { findPlaced, readPlacedRaw } from "./orderMemory";

export type PixelEvent = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";
export type PixelItem = { id: string; qty: number; price: number };
export type PixelData = {
  /** Product ids (content_ids). Defaults to the items' ids. */
  ids?: string[];
  items?: PixelItem[];
  /** Product name, for single-product events. */
  name?: string;
  value?: number;
};

type Fbq = (...args: unknown[]) => void;
type TtqInstance = { page: () => void; track: (event: string, props?: object, opts?: object) => void };
type PixelWindow = Window & { fbq?: Fbq; ttq?: { instance?: (id: string) => TtqInstance } };

const CURRENCY = "IQD";
/** TikTok's names for the same standard events. */
const TIKTOK: Record<PixelEvent, string> = {
  PageView: "",
  ViewContent: "ViewContent",
  AddToCart: "AddToCart",
  InitiateCheckout: "InitiateCheckout",
  Purchase: "CompletePayment",
};

type Ids = { meta: string; tiktok: string };
let ids: Ids | null = null;
const pending: { event: PixelEvent; data: PixelData; eventId?: string }[] = [];
let last = { key: "", at: 0 };

function send(event: PixelEvent, data: PixelData, eventId?: string) {
  if (!ids || (!ids.meta && !ids.tiktok)) return;
  const w = window as PixelWindow;
  const items = data.items ?? [];
  const contentIds = data.ids ?? items.map((i) => i.id);
  try {
    if (ids.meta && typeof w.fbq === "function") {
      const opts = eventId ? { eventID: eventId } : undefined;
      // trackSingle: only this store's pixel, even if another store's pixel was loaded earlier in this tab.
      if (event === "PageView") w.fbq("trackSingle", ids.meta, "PageView");
      else
        w.fbq(
          "trackSingle",
          ids.meta,
          event,
          {
            content_type: "product",
            content_ids: contentIds,
            ...(data.name ? { content_name: data.name } : {}),
            ...(items.length ? { contents: items.map((i) => ({ id: i.id, quantity: i.qty, item_price: i.price })), num_items: items.reduce((a, i) => a + i.qty, 0) } : {}),
            ...(data.value != null ? { value: data.value, currency: CURRENCY } : {}),
          },
          opts,
        );
    }
    const tt = ids.tiktok && w.ttq?.instance ? w.ttq.instance(ids.tiktok) : null;
    if (tt) {
      if (event === "PageView") tt.page();
      else {
        const contents = items.length
          ? items.map((i) => ({ content_id: i.id, content_type: "product", quantity: i.qty, price: i.price }))
          : contentIds.map((id) => ({ content_id: id, content_type: "product", ...(data.name ? { content_name: data.name } : {}) }));
        tt.track(
          TIKTOK[event],
          { contents, content_type: "product", ...(data.value != null ? { value: data.value, currency: CURRENCY } : {}) },
          eventId ? { event_id: eventId } : undefined,
        );
      }
    }
  } catch {
    /* a blocked or broken pixel must never break the shop */
  }
}

/** Send a standard event to every pixel the store set (none set: nothing happens). */
export function track(event: PixelEvent, data: PixelData = {}, eventId?: string) {
  if (typeof window === "undefined") return;
  // React's dev double-mount and double taps: the same event twice within a second counts once.
  const key = `${event}|${eventId ?? ""}|${JSON.stringify(data)}`;
  const now = Date.now();
  if (key === last.key && now - last.at < 1000) return;
  last = { key, at: now };
  if (!ids) {
    if (pending.length < 20) pending.push({ event, data, eventId });
    return;
  }
  send(event, data, eventId);
}

/** Called by <Pixels> once the base snippets ran (empty strings: the store has no pixels). null on leaving the store. */
export function setPixelIds(next: Ids | null) {
  ids = next;
  if (!next) {
    pending.length = 0;
    return;
  }
  for (const p of pending.splice(0)) send(p.event, p.data, p.eventId);
}

/** Fires one event when it mounts (e.g. ViewContent on a product page). */
export function TrackOnMount({ event, data }: { event: PixelEvent; data: PixelData }) {
  useEffect(() => {
    track(event, data);
    // Once per mount: later changes (quantity, cart edits) are not a new view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

const FIRED_KEY = "bayo:px";
const noop = () => () => {};

/**
 * Purchase, once per order per browser, and only in the browser that placed it (someone opening a shared
 * order link is not a sale). The order ref is the event id, so the ad platforms drop duplicates too.
 */
export function TrackPurchase({ slug, orderRef, value, items }: { slug: string; orderRef: string; value: number; items: PixelItem[] }) {
  const raw = useSyncExternalStore(noop, readPlacedRaw, () => null);
  const mine = !!findPlaced(raw, slug, orderRef);
  useEffect(() => {
    if (!mine) return;
    const key = `${slug}/${orderRef}`;
    try {
      const list = JSON.parse(localStorage.getItem(FIRED_KEY) ?? "[]") as unknown;
      const fired = Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
      if (fired.includes(key)) return;
      localStorage.setItem(FIRED_KEY, JSON.stringify([key, ...fired].slice(0, 50)));
    } catch {
      return; // no storage: we can't promise "once", so don't send
    }
    track("Purchase", { items, value }, orderRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, slug, orderRef]);
  return null;
}
