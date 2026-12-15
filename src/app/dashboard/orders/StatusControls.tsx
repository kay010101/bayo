"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f, money } from "@/i18n/format";
import { NEXT_STATUS } from "@/lib/order-hooks/status";
import { setStatus, type StatusState } from "./actions";
import { STATUSES } from "./filters";
import { Icon } from "../_ui/kit";

/**
 * The status picker + a one-tap "next step" button on each order card.
 * `paidAmount`: what the customer already paid (transfer confirmed / Wayl paid); cancelling then asks first and
 * reminds the merchant to refund. A refused change (e.g. not enough stock to un-cancel) shows under the row.
 * Keyed by status in the page, so after a change it remounts showing the saved status.
 */
export function StatusControls({ id, orderRef, status, paidAmount }: { id: string; orderRef: string; status: string; paidAmount: number | null }) {
  const { m, locale } = useI18n();
  const t = m.merchant.orders;
  const tf = m.merchant.orderFlow;
  const [state, action] = useActionState<StatusState, FormData>(setStatus, undefined);
  const next = NEXT_STATUS[status];

  // Cancelling an order the customer already paid for: confirm, with the refund amount.
  const guard = (target: string) => (e: React.FormEvent<HTMLFormElement>) => {
    if (target === "cancelled" && status !== "cancelled" && paidAmount != null && paidAmount > 0) {
      if (!window.confirm(f(tf.refundConfirm, { amount: money(paidAmount, locale) }))) e.preventDefault();
    }
  };

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <form
          action={action}
          onSubmit={(e) => {
            const target = String(new FormData(e.currentTarget).get("status") ?? "");
            guard(target)(e);
          }}
          className="flex items-center gap-2 flex-1 sm:flex-none min-w-0"
        >
          <input type="hidden" name="id" value={id} />
          <label className="sr-only" htmlFor={`st-${id}`}>{t.statusLabel}</label>
          <select
            id={`st-${id}`}
            name="status"
            defaultValue={status}
            aria-invalid={state?.error ? true : undefined}
            aria-describedby={state?.error ? `st-err-${id}` : undefined}
            className="input min-h-11 sm:min-h-10 py-1 flex-1 min-w-0 sm:flex-none sm:w-auto"
          >
            {STATUSES.map((k) => (
              <option key={k} value={k}>{m.common.orderStatus[k]}</option>
            ))}
          </select>
          <SubmitButton className="btn btn-sm btn-quiet shrink-0 max-sm:min-h-11">{t.updateStatus}</SubmitButton>
        </form>
        {next && (
          <form action={action} className="max-sm:w-full">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="status" value={next} />
            <SubmitButton
              className="btn btn-sm btn-primary max-sm:w-full max-sm:min-h-11"
              aria-label={f(tf.nextAria, { ref: orderRef, status: m.common.orderStatus[next] })}
            >
              {f(tf.next, { status: m.common.orderStatus[next] })}
              <Icon name="chevron" flip className="w-4 h-4" />
            </SubmitButton>
          </form>
        )}
      </div>
      {state?.error && (
        <p key={state.at} id={`st-err-${id}`} role="alert" className="text-sm font-medium text-bad">
          {state.error}
        </p>
      )}
    </div>
  );
}
