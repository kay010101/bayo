"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { findPlaced, readPlacedRaw } from "../../_ui/orderMemory";

const noop = () => () => {};

/**
 * The delivery address and nearest landmark, shown only in the browser that placed the order
 * (read from its own localStorage). The server never prints them: anyone who guesses a ref would see them.
 */
export function MyDetails({ slug, orderRef, gov }: { slug: string; orderRef: string; gov: string }) {
  const { m } = useI18n();
  const t = m.store.track;
  const raw = useSyncExternalStore(noop, readPlacedRaw, () => null);
  const mine = findPlaced(raw, slug, orderRef);
  if (!mine || !(mine.address || mine.landmark)) return null;

  return (
    <div className="border-t sf-line mt-4 pt-4 text-sm leading-relaxed">
      <p className="font-semibold">{t.yourDetails}</p>
      <p className="mt-1 break-words">{mine.address ? `${gov}${m.store.listSep}${mine.address}` : gov}</p>
      {mine.landmark && <p className="sf-muted break-words">{f(t.landmark, { v: mine.landmark })}</p>}
    </div>
  );
}
