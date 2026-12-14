"use client";

import { useActionState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { displayPhone, normalizeIraqiPhone } from "@/lib/iraq";
import { listPlaced, readPlacedRaw } from "../_ui/orderMemory";
import { lookupOrders, type LookupState } from "./actions";
import { OrderList } from "./OrderList";

const noop = () => () => {};

/**
 * Phone → recent orders at this store. A server action (POST), so the phone number never lands in the URL,
 * browser history or server logs. The field starts with the number of this browser's last order here.
 */
export function TrackForm({ slug }: { slug: string }) {
  const { m } = useI18n();
  const t = m.store.track;
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupOrders.bind(null, slug), null);
  const raw = useSyncExternalStore(noop, readPlacedRaw, () => null);
  const lastPhone = listPlaced(raw, slug)[0]?.phone ?? "";
  const suggested = lastPhone ? displayPhone(normalizeIraqiPhone(lastPhone) ?? lastPhone) : "";

  return (
    <section aria-labelledby="track-form-h">
      <form action={action} className="sf-card p-5 grid gap-3" noValidate>
        <label id="track-form-h" htmlFor="track-phone" className="font-semibold">
          {t.phone}
        </label>
        <input
          // Remount once the remembered number is known, so it can be the starting value.
          key={suggested}
          id="track-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          required
          maxLength={40}
          defaultValue={suggested}
          placeholder={t.phonePlaceholder}
          className="sf-input text-start"
          aria-invalid={state?.error ? true : undefined}
          aria-describedby={state?.error ? "track-err" : "track-privacy"}
        />
        <button type="submit" className="sf-btn w-full" disabled={pending}>
          {pending ? t.searching : t.submit}
        </button>
        <p id="track-privacy" className="sf-muted text-sm">
          {t.privacy}
        </p>
      </form>

      <div aria-live="polite" className="mt-6">
        {state?.error && (
          <p id="track-err" role="alert" className="sf-bad font-semibold">
            {state.error}
          </p>
        )}
        {state?.orders &&
          (state.orders.length ? (
            <>
              <h2 className="sf-display text-lg font-bold mb-3">{t.results}</h2>
              <OrderList slug={slug} orders={state.orders} />
            </>
          ) : (
            <p className="sf-muted">{t.none}</p>
          ))}
      </div>
    </section>
  );
}
