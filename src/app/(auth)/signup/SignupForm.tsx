"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signup, type FormState } from "../actions";
import { FieldError, PasswordInput, SubmitButton } from "@/components/FormBits";

function toSlug(v: string) {
  return v
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-/, "")
    .slice(0, 30);
}

export function SignupForm({ trialDays }: { trialDays: number }) {
  const [state, action] = useActionState<FormState, FormData>(signup, undefined);
  const [slug, setSlug] = useState(state?.values?.slug ?? "");
  const err = (f: string) => state?.field === f;

  return (
    <>
      <h1 className="text-3xl font-bold">افتح متجرك</h1>
      <p className="mt-2 text-muted">{trialDays} يوم تجربة بكل المزايا. ما نطلب بطاقة.</p>

      <form action={action} className="mt-8 grid gap-5" noValidate>
        <label className="field">
          <span>اسم المتجر</span>
          <input
            name="name"
            className="input"
            required
            defaultValue={state?.values?.name}
            placeholder="مثلاً: لمسة ستور"
            aria-invalid={err("name") || undefined}
            aria-describedby="name-err"
          />
          <FieldError id="name-err" show={err("name")} message={state?.error} />
        </label>

        <label className="field">
          <span>رابط متجرك</span>
          <div className="flex items-stretch rounded-[12px] border border-line bg-surface focus-within:border-bayo overflow-hidden" dir="ltr">
            <span className="px-3 grid place-items-center text-muted bg-paper text-sm border-e border-line">bayo/s/</span>
            <input
              name="slug"
              className="flex-1 min-h-[48px] px-3 outline-none bg-transparent"
              required
              value={slug}
              onChange={(e) => setSlug(toSlug(e.target.value))}
              placeholder="lamsa-store"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={err("slug") || undefined}
              aria-describedby="slug-help slug-err"
            />
          </div>
          <small id="slug-help">حروف إنكليزية وأرقام. هذا الرابط اللي تحطه بالبايو.</small>
          <FieldError id="slug-err" show={err("slug")} message={state?.error} />
        </label>

        <label className="field">
          <span>رقم الواتساب</span>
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
            aria-describedby="phone-help phone-err"
          />
          <small id="phone-help">الطلبات توصلك على هذا الرقم، وبيه تسجّل دخولك.</small>
          <FieldError id="phone-err" show={err("phone")} message={state?.error} />
        </label>

        <label className="field">
          <span>كلمة السر</span>
          <PasswordInput name="password" autoComplete="new-password" invalid={err("password")} describedBy="pw-help pw-err" />
          <small id="pw-help">6 أحرف أو أكثر.</small>
          <FieldError id="pw-err" show={err("password")} message={state?.error} />
        </label>

        <SubmitButton pending="نجهّز متجرك…">افتح متجري</SubmitButton>
      </form>

      <p className="mt-6 text-center text-muted">
        عندك حساب؟{" "}
        <Link href="/login" className="text-bayo font-medium underline-offset-4 hover:underline">
          سجّل دخول
        </Link>
      </p>
    </>
  );
}
