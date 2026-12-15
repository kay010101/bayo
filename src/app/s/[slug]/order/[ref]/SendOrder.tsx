"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { displayPhone, normalizeIraqiPhone } from "@/lib/iraq";
import { WhatsAppIcon } from "../../_ui/icons";
import { findPlaced, readPlacedRaw } from "../../_ui/orderMemory";

type Props = {
  slug: string;
  orderRef: string;
  whatsapp: string;
  /** Message lines without any customer details (store, ref, items, totals, payment). */
  head: string;
  gov: string;
  maskedPhone: string;
  label: string;
  /** "outline" when another step (the transfer receipt) is the main action on the page. */
  variant?: "primary" | "outline";
};

const noop = () => () => {};

/**
 * The "send on WhatsApp" button. The page itself never prints the customer's name, full phone or address:
 * the browser that placed the order adds them from its own localStorage; anyone else gets the governorate
 * and a masked phone only (the store already has the full details in its dashboard). The nearest landmark follows
 * the same rule.
 */
export function SendOrder({ slug, orderRef, whatsapp, head, gov, maskedPhone, label, variant = "primary" }: Props) {
  const { m } = useI18n();
  const w = m.store.wa;
  const raw = useSyncExternalStore(noop, readPlacedRaw, () => null);
  const mine = findPlaced(raw, slug, orderRef);

  const customer = mine
    ? [
        f(w.name, { v: mine.name }),
        f(w.phone, { v: displayPhone(normalizeIraqiPhone(mine.phone) ?? mine.phone) }),
        f(w.address, { gov, address: mine.address }),
        mine.landmark ? f(m.store.track.waLandmark, { v: mine.landmark }) : "",
        mine.note ? f(w.note, { v: mine.note }) : "",
      ]
    : [f(w.phone, { v: maskedPhone })];
  const message = [head, "", ...customer.filter(Boolean)].join("\n");
  const href = `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`;

  return (
    // WhatsApp green, dark enough for white text (5:1).
    <a href={href} target="_blank" rel="noopener" className={variant === "outline" ? "sf-btn sf-btn-outline w-full" : "sf-btn sf-wa w-full text-lg min-h-14"}>
      <WhatsAppIcon />
      {label}
    </a>
  );
}
