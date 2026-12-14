"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type FormState } from "../actions";
import { FieldError, PasswordInput, SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";

export function LoginForm() {
  const { m } = useI18n();
  const t = m.auth.login;
  const [state, action] = useActionState<FormState, FormData>(login, undefined);
  const err = (f: string) => state?.field === f;

  return (
    <>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="mt-2 text-muted">{t.sub}</p>

      <form action={action} className="mt-8 grid gap-5" noValidate>
        <label className="field">
          <span>{m.auth.phone}</span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className="input"
            dir="ltr"
            required
            defaultValue={state?.values?.phone}
            placeholder="0770 123 4567"
            aria-invalid={err("phone") || undefined}
            aria-describedby="phone-err"
          />
          <FieldError id="phone-err" show={err("phone")} message={state?.error} />
        </label>
        <label className="field">
          <span>{m.auth.password}</span>
          <PasswordInput name="password" autoComplete="current-password" invalid={err("password")} describedBy="pw-err" />
          <FieldError id="pw-err" show={err("password")} message={state?.error} />
        </label>
        <SubmitButton pending={t.pending}>{t.submit}</SubmitButton>
      </form>

      <p className="mt-6 text-center text-muted">
        {t.noStore}{" "}
        <Link href="/signup" className="text-bayo font-medium underline-offset-4 hover:underline">
          {t.openFree}
        </Link>
      </p>
    </>
  );
}
