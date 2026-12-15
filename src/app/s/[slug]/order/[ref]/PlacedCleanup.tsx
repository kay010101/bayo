"use client";

import { useEffect } from "react";
import { clearPlacedMarker, parsePlacedMarker, readPlacedMarkerRaw, useCart } from "@/lib/cart";

/**
 * The checkout leaves the cart alone until this page opens (so a dropped connection never loses it). Here, in the
 * browser that placed this order, the cart is emptied and the "order accepted" marker is removed.
 */
export function PlacedCleanup({ slug, orderRef }: { slug: string; orderRef: string }) {
  const { clear } = useCart(slug);
  useEffect(() => {
    const marker = parsePlacedMarker(readPlacedMarkerRaw(slug));
    if (!marker || marker.ref !== orderRef) return;
    clear();
    clearPlacedMarker(slug);
  }, [slug, orderRef, clear]);
  return null;
}
