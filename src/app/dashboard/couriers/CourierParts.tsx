"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { addCourier, type CourierState } from "./actions";
import { CARD, H2 } from "../_ui/kit";

/** Name + phone. On success the fields clear (React resets the form) and the new courier shows in the list above. */
export function AddCourierForm() {
  const [state, action] = useActionState<CourierState, FormData>(addCourier, undefined);
  const { m } = useI18n();
  const t = m.merchant.couriers.add;
  return (
    <section aria-labelledby="couriers-add" className={`${CARD} grid gap-5 scroll-mt-24`}>
      <h2 id="couriers-add" className={`${H2} scroll-mt-24`}>{t.title}</h2>
      <form
        action={action}
        // Keep what was typed when the server refuses it; a saved courier clears the form.
        onReset={(e) => {
          if (state?.error) e.preventDefault();
        }}
        className="grid gap-5"
      >
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <label className="field">
            <span>{t.name}</span>
            <input
              name="name"
              className="input"
              maxLength={60}
              required
              autoComplete="off"
              aria-invalid={state?.field === "name" || undefined}
            />
          </label>
          <label className="field">
            <span>{t.phone}</span>
            <input
              name="phone"
              className="input rtl:text-right"
              dir="ltr"
              inputMode="tel"
              autoComplete="off"
              required
              placeholder="0770 123 4567"
              aria-invalid={state?.field === "phone" || undefined}
            />
            <small>{t.phoneHelp}</small>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SubmitButton className="btn btn-primary max-sm:w-full" pending={m.common.loading}>
            {t.submit}
          </SubmitButton>
          {(state?.error || state?.ok) && (
            <p key={state.nonce} role={state.error ? "alert" : "status"} className={`text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
              {state.error ?? state.ok}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
