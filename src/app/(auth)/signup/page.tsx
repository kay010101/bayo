import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { getSettings } from "@/lib/platform";
import { SignupForm } from "./SignupForm";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.auth.meta.signup };
}

export default async function SignupPage() {
  const [s, { m }] = await Promise.all([getSettings(), getI18n()]);
  const t = m.auth.signup;
  if (!s.signups_open)
    return (
      <>
        <span className="grid place-items-center w-14 h-14 rounded-full bg-chip text-muted" aria-hidden>
          <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
          </svg>
        </span>
        <h1 className="mt-6 text-[2rem] sm:text-4xl font-bold">{t.closedTitle}</h1>
        <p className="mt-3 text-muted">{t.closedText}</p>
        <Link href="/login" className="btn btn-primary mt-9 max-sm:w-full active:scale-[0.98] motion-reduce:active:scale-100">{t.login}</Link>
      </>
    );
  return <SignupForm trialDays={s.trial_days} />;
}
