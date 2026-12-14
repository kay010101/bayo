"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const PERIOD = 60_000;

/**
 * Re-renders the order page from the server every 60s while the tab is visible, so the status timeline
 * moves on its own. Hidden tabs and offline phones don't poll; coming back to the tab after a minute or more
 * refreshes at once. Turned off (active=false) once the order is delivered or cancelled.
 */
export function LiveStatus({ active }: { active: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;
    let last = Date.now();
    let timer: number | undefined;

    const tick = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      last = Date.now();
      router.refresh();
    };
    const start = () => {
      if (timer === undefined) timer = window.setInterval(tick, PERIOD);
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (Date.now() - last >= PERIOD) tick();
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, router]);

  return null;
}
