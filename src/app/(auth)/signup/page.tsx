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
        <h1 className="text-3xl font-bold">{t.closedTitle}</h1>
        <p className="mt-2 text-muted">{t.closedText}</p>
        <Link href="/login" className="btn btn-primary mt-8">{t.login}</Link>
      </>
    );
  return <SignupForm trialDays={s.trial_days} />;
}
