"use client";

import { useActionState, useState } from "react";
import { ImageUploader } from "@/components/ImageUploader";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import type { Product, ProductOption } from "@/lib/db";
import { saveProduct, type ActionState } from "../actions";
import { AiDescribe } from "./AiDescribe";

export function ProductForm({ product, categories, aiEnabled }: { product?: Product; categories: string[]; aiEnabled?: boolean }) {
  const { m, locale } = useI18n();
  const t = m.dashboard.form;
  const s = m.dashboard.stock;
  const [state, action] = useActionState<ActionState, FormData>(saveProduct, undefined);
  const [options, setOptions] = useState<ProductOption[]>(product?.options ?? []);
  const [tracking, setTracking] = useState(product?.stock != null);
  const err = (k: string) => state?.field === k;
  // Quick-add presets in the merchant's language (what they type is what customers see).
  const presets: ProductOption[] = [t.presets.size, t.presets.color];

  const updateOption = (i: number, patch: Partial<ProductOption>) =>
    setOptions((prev) => prev.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  return (
    <form action={action} onReset={keepFormValues} className="grid gap-6" noValidate>
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="options" value={JSON.stringify(options)} />

      {state?.error && (
        <p role="alert" className="rounded-[12px] bg-bad/10 text-bad px-4 py-3 font-medium">
          {state.error}
        </p>
      )}

      <section className="panel p-5 md:p-6 grid gap-5">
        <ImageUploader name="images" initial={product?.images ?? []} label={t.images} />
        {err("images") && <p className="text-sm text-bad -mt-3">{t.imagesRequired}</p>}

        <label className="field">
          <span>{t.name}</span>
          <input name="name" className="input" defaultValue={product?.name} placeholder={t.namePlaceholder} aria-invalid={err("name") || undefined} />
        </label>

        {/* items-start: the help line under one field must not stretch the other input. */}
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <label className="field">
            <span>{t.price}</span>
            <input name="price" inputMode="numeric" className="input" defaultValue={product?.price} placeholder="25000" aria-invalid={err("price") || undefined} />
          </label>
          <label className="field">
            <span>{t.comparePrice}</span>
            <input name="compare_price" inputMode="numeric" className="input" defaultValue={product?.compare_price ?? ""} placeholder="30000" aria-invalid={err("compare_price") || undefined} />
            <small>{t.compareHelp}</small>
          </label>
        </div>

        <label className="field">
          <span>{t.category}</span>
          <input name="category" className="input" list="cats" defaultValue={product?.category} placeholder={t.categoryPlaceholder} />
          <datalist id="cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <small>{t.categoryHelp}</small>
        </label>

        {/* A div, not a label: the AI button must not sit inside the textarea's label. */}
        <div className="field">
          <label htmlFor="product-description" className="font-medium text-[0.95rem]">{t.description}</label>
          <textarea id="product-description" name="description" className="input" defaultValue={product?.description} placeholder={t.descriptionPlaceholder} />
          <AiDescribe textareaId="product-description" enabled={aiEnabled} />
        </div>
      </section>

      <section className="panel p-5 md:p-6 grid gap-4">
        <div>
          <h2 className="text-lg font-semibold">{t.optionsTitle}</h2>
          <p className="text-sm text-muted">{t.optionsHelp}</p>
        </div>
        {options.map((o, i) => (
          // Phones: each option is its own card so name, values and remove read as one group.
          <div key={i} className="grid sm:grid-cols-[180px_1fr_auto] gap-3 items-end rounded-[18px] bg-paper p-3 sm:p-0 sm:bg-transparent sm:rounded-none">
            <label className="field">
              <span className="text-sm">{t.optionName}</span>
              <input className="input" value={o.name} onChange={(e) => updateOption(i, { name: e.target.value })} />
            </label>
            <label className="field">
              <span className="text-sm">{t.optionValues}</span>
              <input
                className="input"
                value={o.values.join(t.valuesSeparator)}
                onChange={(e) => updateOption(i, { values: e.target.value.split(/\s*[,،]\s*/) })}
              />
            </label>
            <button
              type="button"
              className="btn btn-sm btn-quiet justify-self-start sm:justify-self-auto max-sm:min-h-11 sm:mb-1"
              onClick={() => setOptions((p) => p.filter((_, j) => j !== i))}
            >
              {t.removeOption}
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {presets
            .filter((p) => !options.some((o) => o.name === p.name))
            .map((p) => (
              <button key={p.name} type="button" className="btn btn-sm btn-quiet max-sm:min-h-11" onClick={() => setOptions((prev) => [...prev, p])}>
                <span aria-hidden>+</span> {p.name}
              </button>
            ))}
          <button type="button" className="btn btn-sm btn-quiet max-sm:min-h-11" onClick={() => setOptions((prev) => [...prev, { name: "", values: [] }])}>
            <span aria-hidden>+</span> {t.addOption}
          </button>
        </div>
      </section>

      {/* Stock: off = unlimited (stock null). On + a number = orders take from it; blank still means not tracked. */}
      <section className="panel p-5 grid gap-4">
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="track_stock"
            checked={tracking}
            onChange={(e) => setTracking(e.target.checked)}
            aria-controls="stock-qty"
            className="w-5 h-5 shrink-0 accent-[var(--color-bayo)]"
          />
          <span>
            <span className="font-semibold">{s.track}</span>
            <span className="block text-sm text-muted">{s.trackHelp}</span>
          </span>
        </label>
        <label id="stock-qty" className="field max-w-xs" hidden={!tracking}>
          <span>{s.qty}</span>
          <input
            name="stock"
            inputMode="numeric"
            autoComplete="off"
            className="input"
            defaultValue={product?.stock ?? ""}
            placeholder="10"
            disabled={!tracking}
            aria-invalid={err("stock") || undefined}
          />
          <small>{f(s.qtyHelp, { max: num(100000, locale) })}</small>
        </label>
      </section>

      <label className="panel p-5 flex items-center gap-3 cursor-pointer">
        <input type="checkbox" name="is_visible" defaultChecked={product?.is_draft || (product?.is_visible ?? true)} className="w-5 h-5 shrink-0 accent-[var(--color-bayo)]" />
        <span>
          <span className="font-semibold">{t.visible}</span>
          <span className="block text-sm text-muted">{t.visibleHelp}</span>
        </span>
      </label>

      {/* Floats above the bottom nav on phones (64px + home-indicator inset); the shadow lifts it off the fields it passes over. */}
      <div className="sticky z-10 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-5">
        <SubmitButton
          pending={t.saving}
          className="btn btn-primary w-full md:w-auto md:min-w-56 min-h-[52px] shadow-[0_12px_32px_-10px_rgba(79,43,245,0.55)] dark:shadow-[0_12px_32px_-10px_rgba(0,0,0,0.8)]"
        >
          {product ? t.saveChanges : t.addProduct}
        </SubmitButton>
      </div>
    </form>
  );
}
