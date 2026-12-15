"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Follows the value of a hidden <input name=…> inside `root` (e.g. the ImageUploader's comma-separated ids),
 * which changes without input events. React writes hidden inputs' values to the `value` attribute, so a
 * MutationObserver sees every change.
 */
export function useHiddenValue(root: RefObject<HTMLElement | null>, name: string, initial: string, remount: unknown = 0) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const el = root.current?.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`);
    if (!el || typeof MutationObserver === "undefined") return;
    const read = () => setValue(el.value);
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ["value"] });
    return () => mo.disconnect();
    // `remount`: change it when the input is replaced (e.g. the uploader got a new key), to watch the new one.
  }, [root, name, remount]);
  return value;
}

/** First id of an uploader value ("id1,id2"), or null. */
export const firstOf = (v: string) => v.split(",").map((s) => s.trim()).find(Boolean) ?? null;
