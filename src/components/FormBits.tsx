"use client";

import { useFormStatus } from "react-dom";
import { useState } from "react";
import { useI18n } from "@/i18n/client";

export function SubmitButton({ children, pending: pendingLabel, className = "btn btn-primary w-full" }: {
  children: React.ReactNode;
  pending?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  const { m } = useI18n();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel ?? m.common.loading : children}
    </button>
  );
}

/**
 * React resets a form's uncontrolled fields after every `<form action>` submit, including refused ones, so the
 * merchant would lose what they typed. Put `onReset={keepFormValues}` on forms that should keep their values
 * (they redirect, re-render from the server, or show an error next to what was typed).
 */
export const keepFormValues = (e: React.FormEvent<HTMLFormElement>) => e.preventDefault();

export function FieldError({ show, message, id }: { show: boolean; message?: string; id: string }) {
  if (!show || !message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-bad">
      {message}
    </p>
  );
}

export function PasswordInput({ name, autoComplete, invalid, describedBy }: {
  name: string;
  autoComplete: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [show, setShow] = useState(false);
  const { m } = useI18n();
  const t = m.dashboard.password;
  return (
    <div className="relative">
      <input
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        className="input pe-24"
        required
        minLength={6}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t.hideLabel : t.showLabel}
        className="absolute inset-y-0 end-1 my-auto h-11 px-3 rounded-full text-sm text-muted hover:text-ink"
      >
        {show ? t.hide : t.show}
      </button>
    </div>
  );
}
