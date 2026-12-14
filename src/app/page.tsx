import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Reveal } from "@/components/landing/Reveal";
import { sells, wall } from "@/components/landing/data";
import { getSettings } from "@/lib/platform";
import { getSession } from "@/lib/auth";

/* eslint-disable @next/next/no-img-element */

const faqs = [
  {
    q: "أحتاج خبرة بالمواقع؟",
    a: "لا. تسجّل برقم موبايلك، تضيف منتجاتك من الموبايل، وتنسخ الرابط للبايو. أغلب المتاجر تجهز بأقل من ساعة.",
  },
  {
    q: "فلوس الزبائن وين تروح؟",
    a: "بالدفع عند الاستلام تستلمها أنت أو شركة التوصيل مالتك. وبالدفع الإلكتروني تروح لحساب Wayl مالتك مباشرة، وبايو ما تمسك فلوسك.",
  },
  {
    q: "شنو يصير بعد ما تخلص التجربة؟",
    a: "تختار باقة وتكمل. إذا ما اخترت، المتجر يتوقف وبياناتك تبقى محفوظة لحد ما ترجع.",
  },
  {
    q: "شلون يصير رابط متجري؟",
    a: "بالفترة التجريبية الرابط يكون على شكل bayo/s/اسم-متجرك. بالباقة الاحترافية تقدر تربط دومينك الخاص.",
  },
  {
    q: "بايو تاخذ عمولة على مبيعاتي؟",
    a: "لا. تدفع الاشتراك الشهري بس. الدفع الإلكتروني عليه رسوم Wayl نفسها، وتطلع من حسابك عندهم.",
  },
];

function WallCard({ item }: { item: (typeof wall)[number] }) {
  return (
    <figure className="relative">
      <img src={item.src} alt="" className="w-full aspect-[4/5] object-cover rounded-[22px]" loading="eager" />
      <span className="tag absolute bottom-3 start-3 text-[0.8rem]">{item.price}</span>
    </figure>
  );
}

function PhoneStore({ theme }: { theme: "soft" | "boutique" | "night" }) {
  const t = {
    soft: { bg: "#fff", fg: "#17141f", muted: "#6f6a7a", card: "#f5f4f8", r: 12, accent: "#4F2BF5", accentFg: "#fff", font: "var(--font-display)", name: "لمسة ستور", items: [0, 2, 7, 11] },
    boutique: { bg: "#fbf6f4", fg: "#2a1a1f", muted: "#7d6a6f", card: "#f3e9e6", r: 2, accent: "#8C2F45", accentFg: "#fff", font: "var(--font-naskh)", name: "دار العود", items: [1, 8, 3, 6] },
    night: { bg: "#121016", fg: "#f3f1f7", muted: "#a49eb3", card: "#1d1a24", r: 18, accent: "#FFD43B", accentFg: "#121016", font: "var(--font-display)", name: "NOVA", items: [9, 5, 2, 11] },
  }[theme];
  return (
    <div className="rounded-[42px] bg-ink p-2.5 shadow-[0_30px_60px_-30px_rgba(28,20,51,0.55)]" aria-hidden>
      <div className="rounded-[34px] overflow-hidden h-[520px] flex flex-col" style={{ background: t.bg, color: t.fg }}>
        <div className="flex items-center justify-between px-4 pt-5 pb-3">
          <span className="w-7 h-7 rounded-full" style={{ background: t.accent }} />
          <span className="text-lg font-bold" style={{ fontFamily: t.font }}>{t.name}</span>
          <span className="text-xs" style={{ color: t.muted }}>السلة</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 px-3">
          {t.items.map((i) => (
            <div key={i}>
              <img src={wall[i].src} alt="" className="w-full aspect-[4/5] object-cover" style={{ borderRadius: t.r }} />
              <div className="mt-1.5 text-[0.72rem] leading-tight">{wall[i].name}</div>
              <div className="text-[0.72rem] font-bold">{wall[i].price} د.ع</div>
            </div>
          ))}
        </div>
        <div className="mt-auto p-3">
          <div className="h-11 grid place-items-center text-sm font-semibold" style={{ background: t.accent, color: t.accentFg, borderRadius: t.r + 10, fontFamily: t.font }}>
            اطلب الآن
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  const [session, settings] = await Promise.all([getSession(), getSettings()]);
  const days = settings.trial_days;
  const price = (n: number) => n.toLocaleString("en-US");
  const primaryHref = session ? "/dashboard" : "/signup";
  const primaryLabel = session ? "روح للوحة التحكم" : "افتح متجرك ببلاش";
  const cols = [0, 1, 2, 3, 4].map((c) => wall.filter((_, i) => i % 5 === c).concat(wall.filter((_, i) => (i + 2) % 5 === c)));

  return (
    <div className="min-h-dvh overflow-x-clip">
      <Reveal />

      {/* ============ Floating glass nav ============ */}
      <header className="fixed top-3 inset-x-3 z-50">
        <div className="glass mx-auto max-w-6xl h-16 rounded-full ps-5 pe-2 flex items-center justify-between gap-4">
          <Logo />
          <nav className="hidden md:flex items-center gap-1 text-[0.95rem]" aria-label="الأقسام">
            {[
              ["#bakam", "ليش بايو"],
              ["#themes", "القوالب"],
              ["#pricing", "الأسعار"],
            ].map(([h, l]) => (
              <a key={h} href={h} className="px-4 h-10 grid place-items-center rounded-full hover:bg-white/80">
                {l}
              </a>
            ))}
            <Link href="/s/demo" className="px-4 h-10 grid place-items-center rounded-full hover:bg-white/80">
              متجر تجريبي
            </Link>
          </nav>
          <div className="flex items-center gap-1.5">
            {!session && (
              <Link href="/login" className="btn btn-sm hover:bg-white/80">
                دخول
              </Link>
            )}
            <Link href={primaryHref} className="btn btn-sm bg-ink text-white hover:bg-bayo">
              {session ? "لوحة التحكم" : "افتح متجرك"}
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* ============ Hero: a living wall of Iraqi shop products ============ */}
        <section className="relative min-h-[100svh] overflow-hidden grid place-items-center px-4 pt-24 pb-12">
          <div
            className="absolute inset-0 grid grid-cols-3 md:grid-cols-5 gap-4 px-4 [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)]"
            aria-hidden
          >
            {cols.map((col, c) => (
              <div key={c} className={`overflow-hidden ${c > 2 ? "hidden md:block" : ""}`}>
                <div className="mq-col" data-dir={c % 2 ? "down" : "up"} style={{ ["--dur" as string]: `${54 + c * 9}s` }}>
                  {[...col, ...col].map((item, i) => (
                    <WallCard key={i} item={item} />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="relative w-full max-w-[680px]">
            <img
              src="/landing/3d-tag.webp"
              alt=""
              aria-hidden
              className="floaty absolute -top-16 -start-10 md:-start-24 w-28 md:w-40 z-10 pointer-events-none"
              style={{ ["--r" as string]: "-14deg", ["--dur" as string]: "7s" }}
            />
            <div className="glass bg-white/85 rounded-[36px] px-6 py-10 md:px-14 md:py-14 text-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 h-9 text-sm">
                <span className="live-dot" aria-hidden />
                متاجر لبيجات الإنستا بالعراق
              </span>
              <h1 className="mt-6 text-[2.7rem] leading-[1.12] md:text-[4.6rem] md:leading-[1.08] font-medium tracking-tight">
                خلّي رابط البايو
                <br />
                <span className="iris-text font-semibold">يبيع بدالك</span>
              </h1>
              <p className="mt-6 text-lg md:text-xl text-ink/75 max-w-[30rem] mx-auto">
                متجر لبيجك فيه كل منتج بسعره ومقاساته. الزبون يطلب بنفسه، والطلب يوصلك جاهز على الواتساب، والدفع كاش أو إلكتروني.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link href={primaryHref} className="btn btn-primary btn-sheen text-lg min-h-[58px] px-8 w-full sm:w-auto">
                  {primaryLabel}
                </Link>
                <Link href="/s/demo" className="btn bg-surface text-ink min-h-[58px] px-7 w-full sm:w-auto hover:bg-ink hover:text-white">
                  شوف متجر تجريبي
                </Link>
              </div>
              <p className="mt-4 text-sm text-muted">{days} يوم تجربة بكل المزايا. بدون بطاقة ولا عقد.</p>
            </div>
          </div>
        </section>

        {/* ============ What pages sell: horizontal ribbon ============ */}
        <section aria-label="شنو تبيع البيجات على بايو" className="py-6 overflow-hidden border-y border-line bg-white/50">
          <div className="mq-row" style={{ ["--dur" as string]: "45s" }}>
            {[...sells, ...sells].map((s, i) => (
              <span key={i} className="shrink-0 inline-flex items-center gap-3 rounded-full bg-surface px-5 h-12 display text-lg">
                <span className="w-2.5 h-2.5 rounded-full bg-tag ring-[1.5px] ring-ink" aria-hidden />
                {s}
              </span>
            ))}
          </div>
        </section>

        {/* ============ The «بكم؟» moment ============ */}
        <section id="bakam" className="mx-auto max-w-6xl px-5 pt-28 pb-10 scroll-mt-24">
          <div className="grid md:grid-cols-[1.3fr_1fr] items-center gap-6" data-watch>
            <h2 className="display font-semibold leading-none tracking-tight text-[7.5rem] md:text-[13rem]">
              <span className="strike">بكم؟</span>
            </h2>
            <div className="relative">
              <img
                src="/landing/3d-bubble.webp"
                alt=""
                aria-hidden
                className="floaty w-40 md:w-56 mb-4"
                style={{ ["--r" as string]: "8deg", ["--dur" as string]: "6.5s" }}
              />
              <p className="text-2xl md:text-3xl font-medium leading-snug display">
                السؤال اللي يتكرر بالخاص كل يوم. <span className="iris-text">ببايو الجواب يكون بالمتجر</span> قبل ما ينسأل.
              </p>
            </div>
          </div>

          {/* chat → ready order */}
          <div className="seq mt-16 grid md:grid-cols-2 gap-6">
            <div className="card p-6 md:p-8">
              <h3 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>الخاص قبل بايو</h3>
              <div className="mt-5 grid gap-3">
                {[
                  ["noor.k", "بكم؟", "start"],
                  ["ali_92", "بكم هذا؟ يوصل للبصرة؟", "end"],
                  ["zahraa", "بكم القياس M", "start"],
                  ["mustafa.h", "اخي بكم السعر؟؟", "end"],
                ].map(([who, text, side], i) => (
                  <div key={who} data-step style={{ ["--i" as string]: i }} className={`flex ${side === "end" ? "justify-end" : ""}`}>
                    <div className="max-w-[80%] rounded-[20px] bg-paper px-4 py-2.5">
                      <div className="text-[0.72rem] text-muted" dir="ltr">@{who}</div>
                      <div className="font-medium">{text}</div>
                    </div>
                  </div>
                ))}
                <p data-step style={{ ["--i" as string]: 4 }} className="text-sm text-muted text-center pt-2">
                  ونص الزبائن يطلعون قبل ما يوصلهم الرد
                </p>
              </div>
            </div>

            <div className="card p-6 md:p-8 iris-bg">
              <h3 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>نفس الزبون ويا بايو</h3>
              <div className="mt-5 grid gap-3">
                <div data-step style={{ ["--i" as string]: 1 }} className="flex items-center gap-3 rounded-[20px] bg-surface p-3">
                  <img src="/landing/sneakers.webp" alt="" className="w-14 h-16 object-cover rounded-[12px]" />
                  <div className="flex-1">
                    <div className="font-medium">حذاء أبيض، القياس 42</div>
                    <div className="text-sm text-muted">اختاره الزبون بنفسه من المتجر</div>
                  </div>
                  <span className="tag text-sm">38,000</span>
                </div>
                <div data-step style={{ ["--i" as string]: 2 }} className="rounded-[20px] bg-[#dcf8c6] p-4 text-[0.92rem] leading-relaxed shadow-sm">
                  <div className="font-semibold">طلب جديد من متجر لمسة 🛍️</div>
                  <div>رقم الطلب: K7Q2MD</div>
                  <div className="mt-2">• حذاء أبيض (42) × 1 = 38,000 د.ع</div>
                  <div>التوصيل (البصرة): 7,000 د.ع</div>
                  <div className="font-semibold">المجموع: 45,000 د.ع</div>
                  <div className="mt-2 text-ink/70">الاسم والهاتف والعنوان كاملين</div>
                </div>
                <p data-step style={{ ["--i" as string]: 3 }} className="text-sm text-ink/70 text-center pt-2">
                  رسالة وحدة بيها كلشي. تأكد وترسل.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ Bento: what's inside ============ */}
        <section className="mx-auto max-w-6xl px-5 py-24">
          <h2 data-reveal className="text-4xl md:text-[3.2rem] leading-tight font-medium max-w-3xl">
            كل اللي يحتاجه بيج يبيع، <span className="iris-text">بمكان واحد.</span>
          </h2>
          <div className="mt-12 grid md:grid-cols-6 gap-4">
            {/* payments */}
            <article data-reveal className="card p-7 md:col-span-3 md:row-span-2 flex flex-col">
              <h3 className="text-2xl font-semibold">كاش أو إلكتروني، بنفس المتجر</h3>
              <p className="mt-2 text-ink/70">
                الدفع عند الاستلام شغّال من أول يوم. وإذا عندك حساب Wayl، الزبون يدفع بكي كارد أو FIB، والفلوس تروح لحسابك مباشرة.
              </p>
              <div className="mt-auto pt-8 grid gap-3" aria-hidden>
                <div className="flex items-center gap-3 rounded-[18px] ring-2 ring-bayo bg-surface p-4">
                  <span className="w-5 h-5 rounded-full border-[6px] border-bayo" />
                  <span className="font-semibold">الدفع عند الاستلام</span>
                </div>
                <div className="flex items-center gap-3 rounded-[18px] ring-1 ring-line bg-paper/60 p-4">
                  <span className="w-5 h-5 rounded-full ring-2 ring-line bg-surface" />
                  <span className="font-semibold">دفع إلكتروني</span>
                  <span className="ms-auto flex gap-1.5">
                    {["كي كارد", "FIB", "بطاقة"].map((c) => (
                      <span key={c} className="chip bg-surface">{c}</span>
                    ))}
                  </span>
                </div>
              </div>
            </article>

            {/* delivery */}
            <article data-reveal style={{ ["--d" as string]: "0.08s" }} className="card p-7 md:col-span-3">
              <h3 className="text-xl font-semibold">أجور توصيل لكل محافظة</h3>
              <p className="mt-1 text-ink/70">تحددها مرة وحدة، وتنضاف للمجموع حسب محافظة الزبون.</p>
              <ul className="mt-5 grid grid-cols-2 gap-2" aria-hidden>
                {[
                  ["بغداد", "5,000"],
                  ["البصرة", "7,000"],
                  ["أربيل", "8,000"],
                  ["النجف", "6,000"],
                ].map(([g, f]) => (
                  <li key={g} className="flex items-center justify-between rounded-[14px] bg-paper/70 px-4 h-12">
                    <span>{g}</span>
                    <span className="display font-semibold">{f}</span>
                  </li>
                ))}
              </ul>
            </article>

            {/* bakam reply */}
            <article data-reveal style={{ ["--d" as string]: "0.16s" }} className="card p-7 md:col-span-3">
              <h3 className="text-xl font-semibold">رد «بكم؟» جاهز بضغطة</h3>
              <p className="mt-1 text-ink/70">لكل منتج رد فيه السعر والرابط. تنسخه وتلصقه بالخاص.</p>
              <div className="mt-5 flex items-center gap-3" aria-hidden>
                <div className="flex-1 rounded-[18px] bg-paper/70 p-3 text-sm">
                  هلا بيك 🌹 سعر الحقيبة الجلد 52,000 د.ع. تكدر تطلب مباشرة من هنا…
                </div>
                <span className="btn btn-sm btn-primary shrink-0">انسخ الرد</span>
              </div>
            </article>

            {[
              { t: "مقاسات وألوان", b: "الزبون يختار قبل ما يطلب.", ui: (
                <div className="flex gap-2" aria-hidden>
                  {["S", "M", "L", "XL"].map((s) => (
                    <span key={s} className={`w-11 h-11 rounded-full grid place-items-center font-semibold ${s === "M" ? "bg-ink text-white" : "ring-1 ring-line"}`}>{s}</span>
                  ))}
                </div>
              ) },
              { t: "خصومات واضحة", b: "السعر القديم يطلع مشطوب.", ui: (
                <div className="flex items-baseline gap-3" aria-hidden>
                  <span className="display text-2xl font-bold">25,000</span>
                  <s className="text-muted">32,000</s>
                  <span className="chip bg-bayo text-white">خصم 22%</span>
                </div>
              ) },
              { t: "كلشي من الموبايل", b: "تصوّر المنتج وترفعه، والصورة تنضغط تلقائياً.", ui: (
                <div className="flex gap-2" aria-hidden>
                  <img src="/landing/perfume.webp" alt="" className="w-12 h-14 object-cover rounded-[10px]" />
                  <img src="/landing/roses.webp" alt="" className="w-12 h-14 object-cover rounded-[10px]" />
                  <span className="w-12 h-14 rounded-[10px] border-2 border-dashed border-line grid place-items-center text-muted">+</span>
                </div>
              ) },
            ].map((f, i) => (
              <article key={f.t} data-reveal style={{ ["--d" as string]: `${0.08 * i}s` }} className="card p-7 md:col-span-2 flex flex-col gap-5">
                <div>
                  <h3 className="text-xl font-semibold">{f.t}</h3>
                  <p className="mt-1 text-ink/70">{f.b}</p>
                </div>
                <div className="mt-auto">{f.ui}</div>
              </article>
            ))}
          </div>
        </section>

        {/* ============ Themes ============ */}
        <section id="themes" className="py-24 bg-surface scroll-mt-24">
          <div className="mx-auto max-w-6xl px-5">
            <h2 data-reveal className="text-4xl md:text-[3.2rem] leading-tight font-medium">
              متجرك <span className="iris-text">يشبه ماركتك.</span>
            </h2>
            <p data-reveal className="mt-3 text-lg text-ink/70 max-w-xl">ثلاث قوالب، وكل وحدة تاخذ لون متجرك وشعاره. تبدّل بينها بضغطة.</p>
            <div className="mt-14 grid sm:grid-cols-3 gap-8 md:gap-10 max-w-5xl mx-auto">
              {([
                ["soft", "ناعم", "أبيض ونظيف، للملابس والإكسسوارات"],
                ["boutique", "بوتيك", "خط نسخ وألوان دافئة، للعطور والهدايا"],
                ["night", "ليلي", "داكن وجريء، للإلكترونيات والستريت وير"],
              ] as const).map(([k, n, d], i) => (
                <figure key={k} data-reveal style={{ ["--d" as string]: `${i * 0.12}s` }} className={i === 1 ? "sm:-translate-y-6" : ""}>
                  <PhoneStore theme={k} />
                  <figcaption className="mt-5 text-center">
                    <span className="display text-xl font-semibold">{n}</span>
                    <span className="block text-muted">{d}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* ============ Steps (a real sequence) ============ */}
        <section className="mx-auto max-w-6xl px-5 py-24">
          <h2 data-reveal className="text-4xl md:text-[3.2rem] leading-tight font-medium">ثلاث خطوات وتبيع</h2>
          <ol className="mt-12 grid md:grid-cols-3 gap-4">
            {[
              ["سجّل برقم موبايلك", "اسم المتجر ورقم الواتساب وكلمة سر. ما نطلب بطاقة."],
              ["ضيف منتجاتك", "صورة وسعر ومقاسات. المنتج ياخذ أقل من دقيقة من موبايلك."],
              ["حط الرابط بالبايو", "انسخ رابط متجرك وحطه بالبايو، وانتظر أول طلب على الواتساب."],
            ].map(([t, b], i) => (
              <li key={t} data-reveal style={{ ["--d" as string]: `${i * 0.1}s` }} className="card p-8">
                <span className="display text-6xl font-semibold iris-text">{i + 1}</span>
                <h3 className="mt-6 text-xl font-semibold">{t}</h3>
                <p className="mt-2 text-ink/70">{b}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ============ Pricing ============ */}
        <section id="pricing" className="mx-auto max-w-6xl px-5 py-12 scroll-mt-24">
          <h2 data-reveal className="text-4xl md:text-[3.2rem] leading-tight font-medium">
            باقتين بس، <span className="iris-text">وبالدينار.</span>
          </h2>
          <p data-reveal className="mt-3 text-lg text-ink/70">كل باقة تبدأ بتجربة {days} يوم بكل المزايا. بايو ما تاخذ عمولة على مبيعاتك.</p>
          <div className="mt-12 grid md:grid-cols-2 gap-5 max-w-4xl">
            <div data-reveal className="card p-8 md:p-10 flex flex-col">
              <h3 className="text-2xl font-semibold">الأساسية</h3>
              <p className="text-muted">للبيجات اللي تبدي</p>
              <p className="mt-8 flex items-baseline gap-2">
                <span className="display text-6xl font-semibold">{price(settings.price_basic)}</span>
                <span className="text-muted">د.ع بالشهر</span>
              </p>
              <ul className="mt-8 grid gap-3 text-ink/85">
                {["حتى 100 منتج، وطلبات بلا حد", "الدفع عند الاستلام وطلب الواتساب", "أجور توصيل لكل محافظة", "3 قوالب"].map((x) => (
                  <li key={x} className="flex gap-3"><span className="text-bayo" aria-hidden>✓</span>{x}</li>
                ))}
              </ul>
              <Link href={primaryHref} className="btn bg-paper text-ink hover:bg-ink hover:text-white mt-10 w-full min-h-[54px]">
                ابدأ التجربة
              </Link>
            </div>
            <div data-reveal style={{ ["--d" as string]: "0.1s" }} className="relative card p-8 md:p-10 bg-ink text-white flex flex-col overflow-hidden">
              <img src="/landing/3d-bag.webp" alt="" aria-hidden className="floaty absolute -top-4 -end-4 w-32 md:w-40 opacity-95 pointer-events-none" style={{ ["--r" as string]: "10deg" }} />
              <span className="tag self-start">الأكثر طلباً</span>
              <h3 className="mt-4 text-2xl font-semibold">الاحترافية</h3>
              <p className="text-white/60">للبيجات اللي تبيع كل يوم</p>
              <p className="mt-8 flex items-baseline gap-2">
                <span className="display text-6xl font-semibold">{price(settings.price_pro)}</span>
                <span className="text-white/60">د.ع بالشهر</span>
              </p>
              <ul className="mt-8 grid gap-3 text-white/90">
                {["كل اللي بالأساسية، ومنتجات بلا حد", "دفع إلكتروني بكي كارد وFIB عن طريق Wayl", "دومين خاص بمتجرك", "كوبونات خصم وإحصائيات"].map((x) => (
                  <li key={x} className="flex gap-3"><span className="text-tag" aria-hidden>✓</span>{x}</li>
                ))}
              </ul>
              <Link href={primaryHref} className="btn btn-primary btn-sheen mt-10 w-full min-h-[54px]">
                ابدأ التجربة
              </Link>
            </div>
          </div>
          <p className="mt-6 text-muted">
            تريد أحد يجهّزلك المتجر كامل؟ نضيف أول 30 منتج ونسلّمك المتجر خلال 24 ساعة بـ 20,000 د.ع مرة وحدة.
          </p>
        </section>

        {/* ============ FAQ ============ */}
        <section className="mx-auto max-w-3xl px-5 py-24">
          <h2 data-reveal className="text-4xl font-medium">أسئلة تتكرر</h2>
          <div className="mt-8 grid gap-3">
            {faqs.map((f) => (
              <details key={f.q} className="group card px-6 py-5">
                <summary className="cursor-pointer list-none flex items-center justify-between gap-4 text-lg font-semibold">
                  {f.q}
                  <span aria-hidden className="w-9 h-9 shrink-0 rounded-full bg-paper grid place-items-center text-xl transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-ink/75">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ============ Final CTA ============ */}
        <section className="mx-auto max-w-6xl px-5 pb-24">
          <div data-reveal className="relative iris-bg rounded-[40px] px-8 py-16 md:px-16 md:py-24 text-center overflow-hidden">
            <img src="/landing/3d-tag.webp" alt="" aria-hidden className="floaty absolute top-6 start-4 md:start-16 w-24 md:w-36 pointer-events-none" style={{ ["--r" as string]: "-18deg" }} />
            <img src="/landing/3d-bubble.webp" alt="" aria-hidden className="floaty absolute bottom-6 end-4 md:end-16 w-24 md:w-36 pointer-events-none" style={{ ["--r" as string]: "10deg", ["--delay" as string]: "-2s" }} />
            <h2 className="relative text-4xl md:text-[3.6rem] leading-tight font-medium">
              رابط البايو مالتك
              <br />
              <span className="iris-text font-semibold">جاهز يبيع.</span>
            </h2>
            <p className="relative mt-4 text-lg text-ink/70">{days} يوم ببلاش. تلغي بأي وقت.</p>
            <Link href={primaryHref} className="relative btn btn-primary btn-sheen text-lg min-h-[58px] px-9 mt-8">
              {primaryLabel}
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-10 flex flex-wrap items-center justify-between gap-4 text-sm text-muted">
          <Logo />
          <p>صُنع بالعراق لبيجات العراق</p>
        </div>
      </footer>
    </div>
  );
}
