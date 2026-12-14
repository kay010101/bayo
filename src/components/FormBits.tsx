"use client";

import { useFormStatus } from "react-dom";
import { useState } from "react";

export function SubmitButton({ children, pending: pendingLabel, className = "btn btn-primary w-full" }: {
  children: React.ReactNode;
  pending?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel ?? "لحظة…" : children}
    </button>
  );
}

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
  return (
    <div className="relative">
      <input
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        className="input pe-20"
        required
        minLength={6}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 end-2 my-auto h-9 px-3 rounded-full text-sm text-muted hover:text-ink"
      >
        {show ? "إخفاء" : "إظهار"}
      </button>
    </div>
  );
}
