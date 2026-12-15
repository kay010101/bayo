"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type FormState } from "../actions";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { FieldMsg, PasswordField, invalidCls, labelCls, phoneBlur, phoneInput } from "../fields";
import { errProps, useFormFeedback } from "../useFormFeedback";

export function LoginForm() {
  const { m } = useI18n();
  const t = m.auth.login;
  const [state, action] = useActionState<FormState, FormData>(login, undefined);
  const { formRef, live } = useFormFeedback(state);
  const err = (f: string) => state?.field === f;
  const formErr = state?.error && !state.field ? state.error : undefined;

  return (
    <>
      <h1 className="text-[2rem] sm:text-4xl font-bold">{t.title}</h1>
      <p className="mt-3 text-muted">{t.sub}</p>

      <form ref={formRef} action={action} className="mt-9 grid gap-6" noValidate>
        {live}
        <div className="field">
          <label htmlFor="login-phone" className={labelCls}>{m.auth.phone}</label>
          <input
            id="login-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className={`input ${invalidCls}`}
            dir="ltr"
            required
            defaultValue={state?.values?.phone}
            placeholder="0770 123 4567"
            onInput={phoneInput}
            onBlur={phoneBlur}
            {...errProps(err("phone"), "phone-err")}
          />
          <FieldMsg id="phone-err" message={err("phone") ? state?.error : undefined} />
        </div>
        <div className="field">
          <label htmlFor="login-password" className={labelCls}>{m.auth.password}</label>
          <PasswordField
            id="login-password"
            name="password"
            autoComplete="current-password"
            invalid={err("password")}
            describedBy={err("password") ? "pw-err" : undefined}
          />
          <FieldMsg id="pw-err" message={err("password") ? state?.error : undefined} />
          {/* No SMS or email at Bayo: this page explains how a store owner or a staff member gets back in. */}
          <Link
            href="/login/forgot"
            className="justify-self-end inline-flex items-center min-h-11 -my-2 text-sm text-bayo font-medium underline-offset-4 hover:underline"
          >
            {t.forgot}
          </Link>
        </div>
        <FieldMsg id="form-err" message={formErr} />
        <SubmitButton className="btn btn-primary w-full mt-1 active:scale-[0.98] motion-reduce:active:scale-100" pending={t.pending}>{t.submit}</SubmitButton>
      </form>

      <p className="mt-7 text-center text-muted">
        {t.noStore}{" "}
        <Link href="/signup" className="inline-flex items-center min-h-11 text-bayo font-medium underline underline-offset-4 decoration-1 hover:decoration-2">
          {t.openFree}
        </Link>
      </p>
    </>
  );
}
