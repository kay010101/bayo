import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin";
import { LoginForm } from "../forms";

export const metadata = { title: "دخول الأدمن", robots: { index: false, follow: false } };

export default async function AdminLogin() {
  if (await getAdmin()) redirect("/admin");
  return (
    <main className="min-h-dvh grid place-items-center bg-ink px-4">
      <div className="w-full max-w-sm panel p-7">
        <p className="flex items-center gap-2 font-bold display text-lg">
          <span className="w-8 h-8 rounded-full bg-tag grid place-items-center text-sm" aria-hidden>ب</span>
          بايو · أدمن
        </p>
        <h1 className="mt-5 text-2xl font-bold">دخول لوحة المنصة</h1>
        <p className="text-sm text-muted mt-1">هاي اللوحة لإدارة بايو، مو لأصحاب المتاجر.</p>
        <div className="mt-6">
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
