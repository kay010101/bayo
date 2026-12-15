"use client";

import { useActionState, useEffect, useState } from "react";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { FieldMsg, PasswordField, labelCls } from "../../(auth)/fields";
import { errProps, useFormFeedback } from "../../(auth)/useFormFeedback";
import { SW_SCOPE } from "../PwaRegister";
import { Icon } from "../_ui/kit";
import { changePassword, signOutOtherDevices, type AccountState } from "./account-actions";

/** This browser's push endpoint, so signing out other devices keeps this device's order notifications. */
function useOwnPushEndpoint() {
  const [endpoint, setEndpoint] = useState("");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let alive = true;
    navigator.serviceWorker
      .getRegistration(SW_SCOPE)
      .then((reg) => reg?.pushManager?.getSubscription())
      .then((sub) => alive && sub && setEndpoint(sub.endpoint))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return endpoint;
}

function Done({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p className="inline-flex items-center gap-1.5 text-sm font-medium text-ok transition-opacity duration-(--dur-base) starting:opacity-0 motion-reduce:transition-none">
      <Icon name="check" className="w-4 h-4" />
      {text}
    </p>
  );
}

export function AccountSecurityForms() {
  const { m } = useI18n();
  const t = m.dashboard.accountSecurity;
  const endpoint = useOwnPushEndpoint();

  const [pw, pwAction] = useActionState<AccountState, FormData>(changePassword, undefined);
  const { formRef: pwRef, live: pwLive } = useFormFeedback(pw);
  const pwErr = (f: string) => pw?.field === f;
  const pwFormErr = pw?.error && !pw.field ? pw.error : undefined;

  const [out, outAction] = useActionState<AccountState, FormData>(signOutOtherDevices, undefined);
  const { formRef: outRef, live: outLive } = useFormFeedback(out);

  // A refused change keeps what was typed (onReset below); a done one empties the three fields.
    useEffect(() => {
    if (!pw?.ok) return;
    for (const name of ["current", "next", "confirm"]) {
      const el = pwRef.current?.elements.namedItem(name);
      if (el instanceof HTMLInputElement) el.value = "";
    }
  }, [pw?.nonce, pw?.ok, pwRef]);

  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-8">
      <form ref={pwRef} action={pwAction} onReset={keepFormValues} className="grid gap-4 content-start" noValidate>
        {pwLive}
        <h3 className="font-semibold">{t.passwordTitle}</h3>
        <input type="hidden" name="keep_endpoint" value={endpoint} />
        <div className="field">
          <label htmlFor="acc-current" className={labelCls}>{t.current}</label>
          <PasswordField
            id="acc-current"
            name="current"
            autoComplete="current-password"
            minLength={1}
            invalid={pwErr("current")}
            describedBy={errProps(pwErr("current"), "acc-current-err")["aria-describedby"]}
          />
          <FieldMsg id="acc-current-err" message={pwErr("current") ? pw?.error : undefined} />
        </div>
        <div className="field">
          <label htmlFor="acc-next" className={labelCls}>{t.next}</label>
          <PasswordField
            id="acc-next"
            name="next"
            autoComplete="new-password"
            invalid={pwErr("next")}
            describedBy={errProps(pwErr("next"), "acc-next-err", "acc-next-help")["aria-describedby"]}
          />
          <small id="acc-next-help">{t.help}</small>
          <FieldMsg id="acc-next-err" message={pwErr("next") ? pw?.error : undefined} />
        </div>
        <div className="field">
          <label htmlFor="acc-confirm" className={labelCls}>{t.confirm}</label>
          <PasswordField
            id="acc-confirm"
            name="confirm"
            autoComplete="new-password"
            invalid={pwErr("confirm")}
            describedBy={errProps(pwErr("confirm"), "acc-confirm-err")["aria-describedby"]}
          />
          <FieldMsg id="acc-confirm-err" message={pwErr("confirm") ? pw?.error : undefined} />
        </div>
        <FieldMsg id="acc-pw-form-err" message={pwFormErr} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SubmitButton className="btn btn-primary btn-sm min-h-11 sm:min-h-10 max-sm:w-full" pending={t.saving}>
            {t.save}
          </SubmitButton>
          <Done text={pw?.ok} />
        </div>
      </form>

      <form
        ref={outRef}
        action={outAction}
        className="grid gap-3 content-start max-md:border-t max-md:border-line max-md:pt-6 md:border-s md:border-line md:ps-8"
      >
        {outLive}
        <input type="hidden" name="keep_endpoint" value={endpoint} />
        <h3 className="font-semibold">{t.devicesTitle}</h3>
        <p className="text-sm text-muted leading-relaxed">{t.devicesText}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-1">
          <SubmitButton className="btn btn-quiet btn-sm min-h-11 sm:min-h-10 max-sm:w-full" pending={t.signingOut}>
            <Icon name="logout" flip />
            {t.signOutOthers}
          </SubmitButton>
          <Done text={out?.ok} />
        </div>
        <FieldMsg id="acc-out-err" message={out?.error} />
      </form>
    </div>
  );
}
