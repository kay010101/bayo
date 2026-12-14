"use client";

import { useEffect, useRef } from "react";

/**
 * What a form does after its server action answers, so every result is heard exactly once:
 * - An error about one field: focus moves to that field. Its error is linked with aria-describedby, so a screen
 *   reader reads the label, "invalid" and the error together. If the field already had focus (Enter pressed in it),
 *   moving focus would read nothing, so the error goes to the alert region instead.
 * - Any other error: read out by the alert region.
 * - Success: read out by the status region.
 * The visible messages carry no live role themselves; the regions below are the only things that speak.
 * If the disabled (or removed) submit button dropped focus to the page, focus goes to the element marked
 * data-focus-after, else back to the submit button.
 *
 * Render `live` once inside the form.
 */
export function useFormFeedback(result: { error?: string; ok?: string; field?: string } | undefined) {
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLSpanElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form || !result) return;
    const { error, ok, field } = result;
    const target = field ? form.elements.namedItem(field) : null;
    const active = document.activeElement;

    if (error && target instanceof HTMLElement && active !== target) {
      target.focus();
      return;
    }
    const region = error ? alertRef.current : statusRef.current;
    const text = error ?? ok;
    if (region && text) {
      // Clear first so the same message twice in a row is still read.
      region.textContent = "";
      window.setTimeout(() => (region.textContent = text), 60);
    }
    if (!active || active === document.body) {
      // A form can name a better place to land (e.g. the copy button next to a new password).
      const next =
        form.querySelector<HTMLElement>("[data-focus-after]:not([disabled])") ??
        form.querySelector<HTMLElement>("[type=submit]:not([disabled])");
      next?.focus();
    }
  }, [result]);

  const live = (
    <>
      <span ref={alertRef} role="alert" className="sr-only" />
      <span ref={statusRef} role="status" className="sr-only" />
    </>
  );
  return { formRef, live };
}

/** aria props for an input whose error may be shown in the element with id `errId`. */
export function errProps(invalid: boolean, errId: string, helpId?: string) {
  const ids = [helpId, invalid ? errId : undefined].filter(Boolean).join(" ");
  return { "aria-invalid": invalid || undefined, "aria-describedby": ids || undefined } as const;
}
