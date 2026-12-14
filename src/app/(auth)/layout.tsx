import { Logo } from "@/components/Logo";
import { getSettings } from "@/lib/platform";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <div className="min-h-dvh grid lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Logo />
        <main className="flex-1 grid place-items-center py-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
      </div>
      <aside className="hidden lg:flex flex-col justify-end bg-ink text-paper p-14 relative overflow-hidden" aria-hidden>
        <div className="absolute top-16 start-14 flex flex-col gap-3 opacity-90">
          {["بكم؟", "بكم القياس L؟", "يوصل للنجف؟"].map((t, i) => (
            <span
              key={t}
              className="self-start rounded-[22px] bg-paper/10 px-5 py-2.5 display text-xl line-through decoration-tag decoration-2"
              style={{ marginInlineStart: i * 40 }}
            >
              {t}
            </span>
          ))}
        </div>
        <p className="display text-[2.4rem] leading-tight font-bold max-w-md">
          الأسعار والمقاسات بالمتجر، والطلب يوصلك جاهز.
        </p>
        <span className="tag mt-6 self-start text-lg">من {settings.price_basic.toLocaleString("en-US")} د.ع بالشهر</span>
      </aside>
    </div>
  );
}
