// Client-only helper: is this storefront showing inside the design editor's live preview?
// The editor loads /s/<slug>?design-preview=1 in an iframe. Internal store links don't carry the query,
// so the frame remembers it in window.name (kept by the frame across client navigations and reloads,
// e.g. the language switcher). Outside an iframe it is never on.

const FLAG = "bayo-design-preview";
let on = false;

export function inDesignPreview(): boolean {
  if (on || typeof window === "undefined") return on;
  try {
    if (window.self === window.top) return false;
    if (new URLSearchParams(window.location.search).get("design-preview") === "1") window.name = FLAG;
    on = window.name === FLAG;
  } catch {
    on = false;
  }
  return on;
}
