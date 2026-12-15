"use client";

import { useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { f, money } from "@/i18n/format";
import { readPrice } from "./price";

/**
 * What the server will read from a money field, shown live under it: "= 15,000 د.ع", or why it won't take it
 * ("15 د.ع بس؟ …"). Same parser as the server actions, so "15 الف" previews as 15,000 and saves as 15,000.
 */
export function PriceHint({
  raw,
  id,
  allowZero,
  max,
  quiet,
  className = "",
}: {
  raw: string;
  id?: string;
  allowZero?: boolean;
  max?: number;
  /** Long lists (delivery fees): say nothing while the field holds plain digits that are fine. */
  quiet?: boolean;
  className?: string;
}) {
  const { m, locale } = useI18n();
  const t = m.dashboard.priceInput;
  const r = readPrice(raw, t, locale, { allowZero, max });
  if (r.empty) return null;
  if (quiet && !r.error && /^\d+$/.test(raw.trim())) return null;
  return (
    <small id={id} className={`block tabular-nums ${r.error ? "text-bad! font-medium" : "text-muted!"} ${className}`}>
      {r.error ?? f(t.preview, { amount: money(r.value, locale) })}
    </small>
  );
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "value" | "onChange" | "type"> & {
  name: string;
  defaultValue?: string | number | null;
  allowZero?: boolean;
  max?: number;
  /** Classes for the hint line. */
  hintClassName?: string;
  /** See PriceHint. */
  quiet?: boolean;
  onValue?: (raw: string) => void;
};

/** A text input for IQD amounts with the live hint under it. Uncontrolled for the form (the server reads the raw text). */
export function PriceInput({ defaultValue, allowZero, max, hintClassName, quiet, onValue, ...rest }: InputProps) {
  const { m, locale } = useI18n();
  const [raw, setRaw] = useState(defaultValue == null ? "" : String(defaultValue));
  const hintId = useId();
  const hintShown = !!raw.trim() && !(quiet && /^\d+$/.test(raw.trim()) && !readPrice(raw, m.dashboard.priceInput, locale, { allowZero, max }).error);
  return (
    <>
      <input
        {...rest}
        type="text"
        inputMode={rest.inputMode ?? "numeric"}
        autoComplete="off"
        defaultValue={defaultValue ?? ""}
        aria-describedby={[rest["aria-describedby"], hintShown ? hintId : null].filter(Boolean).join(" ") || undefined}
        onChange={(e) => {
          setRaw(e.target.value);
          onValue?.(e.target.value);
        }}
      />
      <PriceHint raw={raw} id={hintId} allowZero={allowZero} max={max} quiet={quiet} className={hintClassName} />
    </>
  );
}
