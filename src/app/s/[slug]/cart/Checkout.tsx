"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/lib/cart";
import { iqd } from "@/lib/iraq";

type Props = { slug: string; zones: { governorate: string; fee: number }[]; cod: boolean; online: boolean };

export function Checkout({ slug, zones, cod, online }: Props) {
  const router = useRouter();
  const { lines, setQty, clear, subtotal, count } = useCart(slug);
  const [gov, setGov] = useState("");
  const [method, setMethod] = useState<"cod" | "wayl">(cod ? "cod" : "wayl");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const fee = zones.find((z) => z.governorate === gov)?.fee ?? 0;
  const total = subtotal + (gov ? fee : 0);

  if (count === 0)
    return (
      <div className="py-16 text-center">
        <p className="sf-muted text-lg">سلتك فارغة.</p>
        <Link href={`/s/${slug}`} className="sf-btn mt-6">
          تصفّح المنتجات
        </Link>
      </div>
    );

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const res = await fetch(`/api/s/${slug}/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          phone: fd.get("phone"),
          governorate: gov,
          address: fd.get("address"),
          note: fd.get("note"),
          website: fd.get("website"),
          method,
          items: lines.map((l) => ({ productId: l.productId, qty: l.qty, choices: l.choices })),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError({ field: body.field, message: body.error ?? "ما وصل الطلب. جرّب مرة ثانية" });
        setBusy(false);
        return;
      }
      clear();
      if (body.payUrl) window.location.href = body.payUrl;
      else router.push(`/s/${slug}/order/${body.ref}`);
    } catch {
      setError({ message: "ما قدرنا نوصل للمتجر. تأكد من الإنترنت وجرّب مرة ثانية" });
      setBusy(false);
    }
  }

  const fieldErr = (f: string) => (error?.field === f ? error.message : "");

  return (
    <div className="mt-6 grid lg:grid-cols-[1fr_380px] gap-8 items-start">
      <form onSubmit={submit} className="grid gap-5 order-2 lg:order-1" noValidate>
        <h2 className="sf-display text-xl font-bold">معلومات التوصيل</h2>
        {/* honeypot against spam bots */}
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <label className="grid gap-1.5">
          <span className="font-medium">الاسم</span>
          <input name="name" className="sf-input" autoComplete="name" required aria-invalid={!!fieldErr("name") || undefined} />
          {fieldErr("name") && <span role="alert" className="text-sm text-red-600">{fieldErr("name")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">رقم الموبايل</span>
          <input name="phone" className="sf-input" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="0770 123 4567" required aria-invalid={!!fieldErr("phone") || undefined} />
          {fieldErr("phone") && <span role="alert" className="text-sm text-red-600">{fieldErr("phone")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">المحافظة</span>
          <select className="sf-input" value={gov} onChange={(e) => setGov(e.target.value)} required aria-invalid={!!fieldErr("governorate") || undefined}>
            <option value="">اختار المحافظة</option>
            {zones.map((z) => (
              <option key={z.governorate} value={z.governorate}>
                {z.governorate} (التوصيل {iqd(z.fee)})
              </option>
            ))}
          </select>
          {fieldErr("governorate") && <span role="alert" className="text-sm text-red-600">{fieldErr("governorate")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">العنوان</span>
          <input name="address" className="sf-input" autoComplete="street-address" placeholder="المنطقة وأقرب نقطة دالة" required aria-invalid={!!fieldErr("address") || undefined} />
          {fieldErr("address") && <span role="alert" className="text-sm text-red-600">{fieldErr("address")}</span>}
        </label>
        <label className="grid gap-1.5">
          <span className="font-medium">ملاحظة (اختياري)</span>
          <input name="note" className="sf-input" placeholder="مثلاً: اتصل قبل التوصيل" />
        </label>

        <fieldset className="grid gap-2">
          <legend className="font-medium mb-1">طريقة الدفع</legend>
          {cod && (
            <label className="flex items-center gap-3 sf-card p-4 cursor-pointer">
              <input type="radio" name="method" checked={method === "cod"} onChange={() => setMethod("cod")} className="w-5 h-5" />
              <span>
                <span className="font-semibold block">الدفع عند الاستلام</span>
                <span className="sf-muted text-sm">تدفع للمندوب لما يوصلك الطلب</span>
              </span>
            </label>
          )}
          {online && (
            <label className="flex items-center gap-3 sf-card p-4 cursor-pointer">
              <input type="radio" name="method" checked={method === "wayl"} onChange={() => setMethod("wayl")} className="w-5 h-5" />
              <span>
                <span className="font-semibold block">دفع إلكتروني</span>
                <span className="sf-muted text-sm">كي كارد، FIB، أو بطاقة، عن طريق Wayl</span>
              </span>
            </label>
          )}
        </fieldset>

        {error && !error.field && (
          <p role="alert" className="text-red-600 font-medium">
            {error.message}
          </p>
        )}

        <button className="sf-btn w-full text-lg" disabled={busy} aria-busy={busy}>
          {busy ? "نرسل طلبك…" : method === "wayl" ? `ادفع ${iqd(total)}` : `أكّد الطلب، ${iqd(total)}`}
        </button>
      </form>

      <aside className="sf-card p-5 order-1 lg:order-2 lg:sticky lg:top-6" aria-label="ملخص الطلب">
        <ul className="grid gap-4">
          {lines.map((l) => (
            <li key={l.key} className="flex gap-3">
              {l.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/img/${l.image}`} alt="" className="w-16 h-20 object-cover rounded-[10px]" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium leading-snug">{l.name}</p>
                {Object.values(l.choices).length > 0 && <p className="sf-muted text-sm">{Object.values(l.choices).join("، ")}</p>}
                <div className="mt-1 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <button type="button" className="w-8 h-8 rounded-full border sf-line" onClick={() => setQty(l.key, l.qty - 1)} aria-label={`قلّل ${l.name}`}>
                      −
                    </button>
                    <span className="w-6 text-center">{l.qty}</span>
                    <button type="button" className="w-8 h-8 rounded-full border sf-line" onClick={() => setQty(l.key, l.qty + 1)} aria-label={`زيد ${l.name}`}>
                      +
                    </button>
                  </div>
                  <span className="font-semibold">{iqd(l.price * l.qty)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <dl className="mt-5 pt-4 border-t sf-line grid gap-1.5">
          <div className="flex justify-between"><dt className="sf-muted">المنتجات</dt><dd>{iqd(subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="sf-muted">التوصيل</dt><dd>{gov ? iqd(fee) : "اختار المحافظة"}</dd></div>
          <div className="flex justify-between text-lg font-bold mt-1"><dt>المجموع</dt><dd>{iqd(total)}</dd></div>
        </dl>
      </aside>
    </div>
  );
}
