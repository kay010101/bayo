"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";

/** A field's error text. No live role: useFormFeedback decides how it is announced, so it is heard once. */
export function FieldMsg({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-bad flex items-start gap-1.5">
      <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4 mt-[0.2rem] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5v.01" />
      </svg>
      <span>{message}</span>
    </p>
  );
}

/** Label text of a field whose label is a separate <label htmlFor>, styled like `.field > span`. */
export const labelCls = "font-medium text-[0.95rem]";

/** Invalid inputs get a red border too (the text says what is wrong; the color is only a second cue). */
export const invalidCls = "aria-[invalid=true]:border-bad";

/**
 * Password input with its own id (so a <label htmlFor> names it without pulling in the toggle's or the error's
 * text) and a 44px show/hide button. The button's name changes with what it will do (and contains its visible
 * word), so it carries no aria-pressed as well.
 */
export function PasswordField({ id, name, autoComplete, invalid, describedBy, minLength = 6 }: {
  id: string;
  name: string;
  autoComplete: string;
  invalid?: boolean;
  describedBy?: string;
  minLength?: number;
}) {
  const [show, setShow] = useState(false);
  const { m } = useI18n();
  const t = m.dashboard.password;
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        className={`input pe-24 ${invalidCls}`}
        required
        minLength={minLength}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t.hideLabel : t.showLabel}
        aria-controls={id}
        className="absolute inset-y-0 end-1 my-auto h-11 min-w-11 px-3 rounded-full text-sm font-medium text-muted hover:text-ink"
      >
        {show ? t.hide : t.show}
      </button>
    </div>
  );
}
