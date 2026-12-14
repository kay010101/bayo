"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { listPlaced, readPlacedRaw } from "../_ui/orderMemory";
import { ordersByRef, type TrackedOrder } from "./actions";
import { OrderList } from "./OrderList";

const noop = () => () => {};

/**
 * Orders this browser placed at this store (localStorage "bayo:orders"), for one-tap access. They show at
 * once with ref and date; status and total fill in from the server a moment later.
 */
export function MyOrders({ slug }: { slug: string }) {
  const { m } = useI18n();
  const raw = useSyncExternalStore(noop, readPlacedRaw, () => null);
  const local = useMemo(() => listPlaced(raw, slug).slice(0, 10), [raw, slug]);
  const refsKey = local.map((o) => o.ref).join(",");
  const [live, setLive] = useState<Record<string, TrackedOrder>>({});

  useEffect(() => {
    if (!refsKey) return;
    let gone = false;
    ordersByRef(slug, refsKey.split(","))
      .then((rows) => {
        if (!gone) setLive(Object.fromEntries(rows.map((r) => [r.ref, r])));
      })
      .catch(() => {
        /* offline: the list still links to each order */
      });
    return () => {
      gone = true;
    };
  }, [slug, refsKey]);

  if (!local.length) return null;
  const rows = local.map((o) => live[o.ref] ?? { ref: o.ref, at: new Date(o.at).toISOString() });

  return (
    <section aria-labelledby="my-orders-h" className="mb-8">
      <h2 id="my-orders-h" className="sf-display text-lg font-bold mb-3">
        {m.store.track.mine}
      </h2>
      <OrderList slug={slug} orders={rows} />
    </section>
  );
}
