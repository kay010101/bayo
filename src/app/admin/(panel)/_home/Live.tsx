"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

const EVERY = 30_000;

/**
 * The "Live" pill, and what makes it true: re-renders the page's server components every 30 s
 * (router.refresh keeps scroll, open <details> and chart state), only while the tab is visible.
 * Coming back to the tab after a while refreshes at once.
 */
export function Live({ label, hint }: { label: string; hint: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      last = Date.now();
      start(() => router.refresh());
    };
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, EVERY);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= EVERY) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-chip ps-2.5 pe-3 h-7 text-xs font-semibold" title={hint}>
      <span className="relative grid place-items-center w-2.5 h-2.5" aria-hidden>
        <span className={`absolute inset-0 rounded-full bg-ok/40 motion-safe:animate-ping ${pending ? "opacity-100" : "opacity-0"} transition-opacity duration-(--dur-base)`} />
        <span className="relative w-2 h-2 rounded-full bg-ok" />
      </span>
      {label}
      <span className="sr-only"> · {hint}</span>
    </span>
  );
}
