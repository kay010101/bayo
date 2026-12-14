"use client";

import { useActionState, useState } from "react";
import { ImageUploader } from "@/components/ImageUploader";
import { SubmitButton } from "@/components/FormBits";
import type { Product, ProductOption } from "@/lib/db";
import { saveProduct, type ActionState } from "../actions";

const PRESETS: ProductOption[] = [
  { name: "المقاس", values: ["S", "M", "L", "XL"] },
  { name: "اللون", values: ["أسود", "أبيض"] },
];

export function ProductForm({ product, categories }: { product?: Product; categories: string[] }) {
  const [state, action] = useActionState<ActionState, FormData>(saveProduct, undefined);
  const [options, setOptions] = useState<ProductOption[]>(product?.options ?? []);
  const err = (f: string) => state?.field === f;

  const updateOption = (i: number, patch: Partial<ProductOption>) =>
    setOptions((prev) => prev.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  return (
    <form action={action} className="grid gap-6" noValidate>
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="options" value={JSON.stringify(options)} />

      {state?.error && (
        <p role="alert" className="rounded-[12px] bg-bad/10 text-bad px-4 py-3 font-medium">
          {state.error}
        </p>
      )}

      <section className="panel p-5 md:p-6 grid gap-5">
        <ImageUploader name="images" initial={product?.images ?? []} label="صور المنتج" />
        {err("images") && <p className="text-sm text-bad -mt-3">ضيف صورة وحدة على الأقل.</p>}

        <label className="field">
          <span>اسم المنتج</span>
          <input name="name" className="input" defaultValue={product?.name} placeholder="مثلاً: تيشيرت أوفرسايز قطن" aria-invalid={err("name") || undefined} />
        </label>

        <div className="grid sm:grid-cols-2 gap-5">
          <label className="field">
            <span>السعر (د.ع)</span>
            <input name="price" inputMode="numeric" className="input" dir="ltr" defaultValue={product?.price} placeholder="25000" aria-invalid={err("price") || undefined} />
          </label>
          <label className="field">
            <span>السعر قبل الخصم (اختياري)</span>
            <input name="compare_price" inputMode="numeric" className="input" dir="ltr" defaultValue={product?.compare_price ?? ""} placeholder="30000" aria-invalid={err("compare_price") || undefined} />
            <small>يطلع مشطوب جنب السعر الجديد.</small>
          </label>
        </div>

        <label className="field">
          <span>القسم (اختياري)</span>
          <input name="category" className="input" list="cats" defaultValue={product?.category} placeholder="مثلاً: تيشيرتات" />
          <datalist id="cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <small>الزبون يقدر يفلتر المنتجات حسب القسم.</small>
        </label>

        <label className="field">
          <span>الوصف (اختياري)</span>
          <textarea name="description" className="input" defaultValue={product?.description} placeholder="الخامة، القياسات، طريقة الغسيل…" />
        </label>
      </section>

      <section className="panel p-5 md:p-6 grid gap-4">
        <div>
          <h2 className="text-lg font-semibold">المقاسات والألوان</h2>
          <p className="text-sm text-muted">الزبون يختار منها قبل ما يطلب، وتوصلك ويا الطلب.</p>
        </div>
        {options.map((o, i) => (
          <div key={i} className="grid sm:grid-cols-[180px_1fr_auto] gap-3 items-end">
            <label className="field">
              <span className="text-sm">اسم الخيار</span>
              <input className="input" value={o.name} onChange={(e) => updateOption(i, { name: e.target.value })} />
            </label>
            <label className="field">
              <span className="text-sm">القيم، افصل بينها بفارزة</span>
              <input
                className="input"
                value={o.values.join("، ")}
                onChange={(e) => updateOption(i, { values: e.target.value.split(/[,،]\s*/) })}
              />
            </label>
            <button type="button" className="btn btn-sm btn-quiet" onClick={() => setOptions((p) => p.filter((_, j) => j !== i))}>
              احذف
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {PRESETS.filter((p) => !options.some((o) => o.name === p.name)).map((p) => (
            <button key={p.name} type="button" className="btn btn-sm btn-quiet" onClick={() => setOptions((prev) => [...prev, p])}>
              + {p.name}
            </button>
          ))}
          <button type="button" className="btn btn-sm btn-quiet" onClick={() => setOptions((prev) => [...prev, { name: "", values: [] }])}>
            + خيار ثاني
          </button>
        </div>
      </section>

      <label className="panel p-5 flex items-center gap-3 cursor-pointer">
        <input type="checkbox" name="is_visible" defaultChecked={product?.is_visible ?? true} className="w-5 h-5 accent-[var(--color-bayo)]" />
        <span>
          <span className="font-semibold">يطلع بالمتجر</span>
          <span className="block text-sm text-muted">شيل العلامة إذا المنتج نافد وتريد تخفيه مؤقتاً.</span>
        </span>
      </label>

      <div className="sticky bottom-20 md:bottom-4">
        <SubmitButton pending="نحفظ…" className="btn btn-primary w-full md:w-auto md:min-w-56">
          {product ? "احفظ التعديلات" : "ضيف المنتج"}
        </SubmitButton>
      </div>
    </form>
  );
}
