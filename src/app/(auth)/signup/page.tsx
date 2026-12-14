import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/platform";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "افتح متجرك" };

export default async function SignupPage() {
  const s = await getSettings();
  if (!s.signups_open)
    return (
      <>
        <h1 className="text-3xl font-bold">التسجيل متوقف مؤقتاً</h1>
        <p className="mt-2 text-muted">نرجع نفتحه قريب. إذا عندك متجر من قبل، تگدر تسجّل دخول.</p>
        <Link href="/login" className="btn btn-primary mt-8">سجّل دخول</Link>
      </>
    );
  return <SignupForm trialDays={s.trial_days} />;
}
