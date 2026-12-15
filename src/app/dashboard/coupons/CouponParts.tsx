"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { createCoupon, deleteCoupon, type CouponState } from "./actions";
import { CARD, H2 } from "../_ui/kit";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I, easy to read off a story

function randomCode(len = 6) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/** Today in Baghdad as YYYY-MM-DD (Iraq is UTC+3 all year): the earliest expiry date. */
const baghdadToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

type Kind = "percent" | "fixed";
type Values = { code: string; kind: Kind; value: string; min: string; maxUses: string; expires: string };
const EMPTY: Values = { code: "", kind: "percent", value: "", min: "", maxUses: "", expires: "" };

export function CreateCouponForm() {
  const { m } = useI18n();
  const t = m.dashboard.coupons;
  // Keep the success stamp across failed attempts, so the fields (keyed on it) only clear after a coupon is added.
  const [state, action] = useActionState<CouponState, FormData>(async (prev, fd) => {
    const r = await createCoupon(prev, fd);
    return r?.ok ? r : { ...r, at: prev?.at };
  }, undefined);

  return (
    <section className={CARD} aria-labelledby="new-coupon">
      <h2 id="new-coupon" className={H2}>
        {t.newTitle}
      </h2>
      <form action={action} className="mt-5 grid gap-5" noValidate>
        <Fields key={state?.at ?? 0} state={state} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <SubmitButton className="btn btn-primary max-sm:w-full" pending={m.common.loading}>
            {t.create}
          </SubmitButton>
          {state && (state.ok || (state.error && !state.field)) && (
            <p role={state.error ? "alert" : "status"} className={`text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
              {state.error ?? state.ok}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}

function Fields({ state }: { state: CouponState }) {
  const { m } = useI18n();
  const t = m.dashboard.coupons;
  // Controlled, so a refused save keeps what the merchant typed.
  const [v, setV] = useState<Values>(EMPTY);
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) => setV((cur) => ({ ...cur, [k]: e.target.value }));
  const err = (field: string) => (state?.error && state.field === field ? state.error : "");
  const a11y = (field: string) =>
    err(field) ? { "aria-invalid": true as const, "aria-describedby": `cerr-${field}` } : {};
  const errLine = (field: string) =>
    err(field) ? (
      <p id={`cerr-${field}`} role="alert" className="text-sm font-medium text-bad">
        {err(field)}
      </p>
    ) : null;

  return (
    <>
      <div className="grid sm:grid-cols-2 gap-5 items-start">
        <div className="field">
          <label htmlFor="c-code" className="font-medium text-[0.95rem]">
            {t.code}
          </label>
          <div className="flex gap-2">
            <input
              id="c-code"
              name="code"
              className="input flex-1 min-w-0 uppercase tracking-wide rtl:text-right"
              dir="ltr"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              placeholder="EID10"
              value={v.code}
              onChange={set("code")}
              {...a11y("code")}
            />
            <button type="button" className="btn btn-quiet shrink-0 min-h-12" onClick={() => setV((cur) => ({ ...cur, code: randomCode() }))}>
              {t.generate}
            </button>
          </div>
          {errLine("code") ?? <small>{t.codeHelp}</small>}
        </div>

        <fieldset className="field">
          <legend className="font-medium text-[0.95rem] mb-1.5">{t.kind}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["percent", "fixed"] as const).map((k) => (
              <label
                key={k}
                className={`flex items-center gap-2 rounded-[12px] px-3 min-h-12 cursor-pointer ring-1 text-sm transition-colors duration-(--dur-fast) ${
                  v.kind === k ? "ring-2 ring-bayo bg-chip font-semibold" : "ring-field bg-surface hover:bg-chip"
                }`}
              >
                <input
                  type="radio"
                  name="kind"
                  value={k}
                  checked={v.kind === k}
                  onChange={() => setV((cur) => ({ ...cur, kind: k }))}
                  className="w-4 h-4 shrink-0 accent-bayo"
                />
                {k === "percent" ? t.percent : t.fixed}
              </label>
            ))}
          </div>
          {errLine("kind")}
        </fieldset>
      </div>

      <div className="grid sm:grid-cols-2 gap-5 items-start">
        <label className="field">
          <span>{t.value}</span>
          <input
            name="value"
            className="input rtl:text-right"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            placeholder={v.kind === "percent" ? "10" : "5000"}
            value={v.value}
            onChange={set("value")}
            {...a11y("value")}
          />
          {errLine("value") ?? <small>{v.kind === "percent" ? t.valuePercentHelp : t.valueFixedHelp}</small>}
        </label>
        <label className="field">
          <span>{t.min}</span>
          <input
            name="min_subtotal"
            className="input rtl:text-right"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            placeholder="25000"
            value={v.min}
            onChange={set("min")}
            {...a11y("min_subtotal")}
          />
          {errLine("min_subtotal") ?? <small>{t.minHelp}</small>}
        </label>
      </div>

      <div className="grid sm:grid-cols-2 gap-5 items-start">
        <label className="field">
          <span>{t.maxUses}</span>
          <input
            name="max_uses"
            className="input rtl:text-right"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            placeholder="50"
            value={v.maxUses}
            onChange={set("maxUses")}
            {...a11y("max_uses")}
          />
          {errLine("max_uses") ?? <small>{t.maxUsesHelp}</small>}
        </label>
        <label className="field">
          <span>{t.expiry}</span>
          <input
            name="expires"
            type="date"
            className="input"
            min={baghdadToday()}
            value={v.expires}
            onChange={set("expires")}
            {...a11y("expires")}
          />
          {errLine("expires") ?? <small>{t.expiryHelp}</small>}
        </label>
      </div>
    </>
  );
}

/** Delete with a confirm step; past orders keep their own copy of the code and discount. */
export function DeleteCouponButton({ id, code }: { id: string; code: string }) {
  const { m } = useI18n();
  const t = m.dashboard.coupons;
  return (
    <form
      action={deleteCoupon}
      onSubmit={(e) => {
        if (!window.confirm(f(t.confirmRemove, { code }))) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <SubmitButton className="btn btn-sm btn-quiet text-bad max-sm:min-h-11" pending={m.common.loading}>
        <span aria-hidden>{t.remove}</span>
        <span className="sr-only">{f(t.removeLabel, { code })}</span>
      </SubmitButton>
    </form>
  );
}
