"use client";

import { useActionState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { displayPhone, normalizeIraqiPhone } from "@/lib/iraq";
import { SearchIcon } from "../_ui/icons";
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
        <label id="track-form-h" htmlFor="track-phone" className="sf-label">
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
        <button type="submit" className="sf-btn w-full mt-1" disabled={pending} aria-busy={pending}>
          {pending ? <span className="sf-spin" aria-hidden /> : <SearchIcon />}
          {pending ? t.searching : t.submit}
        </button>
        <p id="track-privacy" className="sf-muted text-sm text-pretty">
          {t.privacy}
        </p>
      </form>

      <div aria-live="polite" className="mt-6">
        {state?.error && (
          <p id="track-err" role="alert" className="sf-bad sf-card px-4 py-3 font-medium text-pretty">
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
            <div className="sf-card px-6 py-10 text-center grid justify-items-center">
              <span className="sf-icon-well" aria-hidden>
                <SearchIcon className="w-6 h-6" />
              </span>
              <p className="sf-muted mt-4 max-w-xs text-pretty">{t.none}</p>
            </div>
          ))}
      </div>
    </section>
  );
}
