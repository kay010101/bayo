"use client";

import { useEffect, useRef } from "react";

/** Waits for fonts and images (the store logo), then opens the print dialog once. */
export function AutoPrint() {
  const done = useRef(false);
  useEffect(() => {
    let cancelled = false;
    const images = Array.from(document.images).filter((i) => !i.complete);
    Promise.all([
      document.fonts?.ready,
      ...images.map((i) => new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); })),
    ]).then(() => {
      if (cancelled || done.current) return;
      done.current = true;
      window.print();
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary max-sm:flex-1">
      <svg viewBox="0 0 24 24" aria-hidden className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z" />
      </svg>
      {label}
    </button>
  );
}
