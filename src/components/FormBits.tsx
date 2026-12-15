"use client";

import { useFormStatus } from "react-dom";
import { useState } from "react";
import { useI18n } from "@/i18n/client";

/** A small ring that turns while something is being saved. Honours reduced motion (it just stays still). */
export function Spinner({ className = "w-[18px] h-[18px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 motion-safe:animate-spin ${className}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <circle cx="12" cy="12" r="8.5" opacity="0.25" />
      <path d="M20.5 12A8.5 8.5 0 0 0 12 3.5" />
    </svg>
  );
}

/**
 * Submit button for `<form action>`: disabled with a spinner while the action runs.
 * With its own `pending` label ("Saving…") the label swaps next to the spinner; without one (or with the generic
 * "loading" text) the button keeps its width and the spinner sits over the hidden label, so rows never jump.
 */
export function SubmitButton({ children, pending: pendingLabel, className = "btn btn-primary w-full", disabled, ...rest }: {
  children: React.ReactNode;
  pending?: string;
  className?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children" | "className">) {
  const { pending } = useFormStatus();
  const { m } = useI18n();
  const swap = pending && pendingLabel && pendingLabel !== m.common.loading;
  return (
    <button type="submit" {...rest} className={`relative ${className}`} disabled={pending || disabled} aria-busy={pending}>
      {swap ? (
        <>
          <Spinner />
          {pendingLabel}
        </>
      ) : pending ? (
        <>
          <span className="contents invisible" aria-hidden>
            {children}
          </span>
          <span className="absolute inset-0 grid place-items-center">
            <Spinner />
          </span>
          <span className="sr-only">{m.common.loading}</span>
        </>
      ) : (
        children
      )}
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
    <p id={id} role="alert" className="text-sm font-medium text-bad">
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
        className="absolute inset-y-0 end-1 my-auto h-10 px-3 rounded-full text-sm font-medium text-muted hover:text-ink hover:bg-chip transition-colors duration-(--dur-fast)"
      >
        {show ? t.hide : t.show}
      </button>
    </div>
  );
}
