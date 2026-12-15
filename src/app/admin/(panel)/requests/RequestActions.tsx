"use client";

import { useActionState, useId, useState } from "react";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { confirmSubscription, rejectSubscription, type RequestState } from "../../requests-actions";

/** Success text: darker green in light mode for 4.5:1 on white. */
const okText = "text-[#14653f] dark:text-ok";
const dangerBtn = "btn btn-sm bg-bad text-white dark:text-paper hover:opacity-90 max-sm:min-h-11";

/** Confirm (two steps, it extends the plan) or reject (optional reason) one pending transfer request. */
export function RequestActions({ id, store, months }: { id: string; store: string; months: string }) {
  const { m } = useI18n();
  const t = m.admin.requests;
  const [mode, setMode] = useState<"idle" | "confirm" | "reject">("idle");
  const [cState, confirmAction] = useActionState<RequestState, FormData>(confirmSubscription, undefined);
  const [rState, rejectAction] = useActionState<RequestState, FormData>(rejectSubscription, undefined);
  const state = mode === "reject" ? rState : cState;
  const reasonId = useId();

  return (
    <div className="grid gap-3">
      {mode === "idle" && (
        <div className="grid grid-cols-2 sm:flex gap-2">
          <button type="button" className="btn btn-sm btn-primary max-sm:min-h-11" onClick={() => setMode("confirm")}>
            {t.confirm}
          </button>
          <button type="button" className="btn btn-sm btn-quiet text-bad max-sm:min-h-11" onClick={() => setMode("reject")}>
            {t.reject}
          </button>
        </div>
      )}

      {mode === "confirm" && (
        <form action={confirmAction} className="grid gap-3 rounded-[16px] bg-chip p-3">
          <input type="hidden" name="id" value={id} />
          <p className="text-sm">{f(t.confirmQ, { store, months })}</p>
          <div className="flex flex-wrap gap-2">
            <SubmitButton className="btn btn-sm btn-primary max-sm:min-h-11" pending={m.admin.forms.saving}>
              {t.confirmYes}
            </SubmitButton>
            <button type="button" className="btn btn-sm btn-quiet max-sm:min-h-11" onClick={() => setMode("idle")}>
              {t.cancel}
            </button>
          </div>
        </form>
      )}

      {mode === "reject" && (
        <form action={rejectAction} className="grid gap-3 rounded-[16px] bg-chip p-3">
          <input type="hidden" name="id" value={id} />
          <div className="field">
            <label htmlFor={reasonId} className="text-sm font-medium">
              {t.reasonLabel}
            </label>
            <input id={reasonId} name="reason" maxLength={200} className="input" placeholder={t.reasonPlaceholder} />
          </div>
          <div className="flex flex-wrap gap-2">
            <SubmitButton className={dangerBtn} pending={m.admin.forms.saving}>
              {t.rejectSubmit}
            </SubmitButton>
            <button type="button" className="btn btn-sm btn-quiet max-sm:min-h-11" onClick={() => setMode("idle")}>
              {t.cancel}
            </button>
          </div>
        </form>
      )}

      {state && (
        <p role={state.error ? "alert" : "status"} className={`text-sm font-medium ${state.error ? "text-bad" : okText}`}>
          {state.error ?? state.ok}
        </p>
      )}
    </div>
  );
}
