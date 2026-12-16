/** Dashboard sections and which role sees them where. Shared by the client Nav and the server "more" page. */
import type { Messages } from "@/i18n/messages";

export const items = [
  { href: "/dashboard", key: "home", icon: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/dashboard/products", key: "products", icon: "M4 7h16l-1.5 13h-13zM8 7a4 4 0 0 1 8 0" },
  { href: "/dashboard/orders", key: "orders", icon: "M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 13h6" },
  // Shopping cart: abandoned checkouts (Pro; Basic sees a teaser with its own numbers).
  { href: "/dashboard/carts", key: "carts", icon: "M3 4h2l2.4 11h10.8l2-8H6.2M9.5 21a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6zM17.5 21a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6z" },
  // Two people: customers derived from orders (Pro; Basic sees a teaser).
  { href: "/dashboard/customers", key: "customers", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5" },
  { href: "/dashboard/offers", key: "offers", icon: "M12 3l2.2 5.3L20 9l-4.4 3.8L17 18.5 12 15.6 7 18.5l1.4-5.7L4 9l5.8-.7z" },
  { href: "/dashboard/analytics", key: "analytics", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { href: "/dashboard/coupons", key: "coupons", icon: "M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM9.5 14.5l5-5M9.5 9.5h.01M14.5 14.5h.01" },
  // Bell: the app & notifications page (staff reach it here; owners also from settings and the phone header).
  { href: "/dashboard/app", key: "app", icon: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" },
  // Palette: the store design editor (owners; on phones it is reached from settings).
  { href: "/dashboard/design", key: "design", icon: "M12 21a9 9 0 1 1 9-9c0 2.2-1.8 3.5-3.8 3.5h-1.7a1.8 1.8 0 0 0-1.3 3.1c.9.9.3 2.4-2.2 2.4zM7.5 12h.01M9.5 7.5h.01M14.5 7.5h.01" },
  // Reached from other pages on desktop (products → reviews, orders → couriers, settings → team, the plan card →
  // billing); on phones they are listed on the "more" page.
  { href: "/dashboard/reviews", key: "reviews", icon: "M4 5h16v11H9l-5 4zM8.5 9.5h7M8.5 12.5h4" },
  { href: "/dashboard/couriers", key: "couriers", icon: "M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7M6.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM16.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z" },
  { href: "/dashboard/team", key: "team", icon: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20a7 7 0 0 1 14 0" },
  { href: "/dashboard/billing", key: "billing", icon: "M3 6.5h18v11H3zM3 10h18M7 14.5h4" },
  { href: "/dashboard/more", key: "more", icon: "M5 12h.01M12 12h.01M19 12h.01" },
  { href: "/dashboard/settings", key: "settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" },
] as const;

export type Key = (typeof items)[number]["key"];

/**
 * Staff never see settings (owner only, it would just bounce them). The phone bar keeps five items, the last being
 * "more" (/dashboard/more lists every section the role can open). Previously:
 * owners get settings there (the app page is in the header and in settings), staff get the app page instead.
 * The design editor is in the owner's side nav; on phones it opens from settings, so settings stays lit there.
 */
export const SHOWN: Record<"owner" | "staff", Record<"side" | "bottom", Key[]>> = {
  owner: {
    side: ["home", "products", "orders", "carts", "customers", "offers", "coupons", "analytics", "design", "settings", "app"],
    bottom: ["home", "products", "orders", "settings", "more"],
  },
  staff: { side: ["home", "products", "orders", "carts", "customers", "analytics", "app"], bottom: ["home", "products", "orders", "app", "more"] },
};

/**
 * The phone "more" page: every section the role can open (staff can't open settings, design, coupons, offers, team or
 * billing: those pages are owner only).
 */
const MORE: Record<"owner" | "staff", Key[]> = {
  owner: ["home", "products", "orders", "carts", "customers", "offers", "coupons", "analytics", "reviews", "couriers", "design", "team", "billing", "settings", "app"],
  staff: ["home", "products", "orders", "carts", "customers", "analytics", "reviews", "couriers", "app"],
};

export function moreItems(role: "owner" | "staff") {
  return MORE[role].map((k) => items.find((it) => it.key === k)!);
}

/** A section's name in the nav and on the "more" page (`long`: the app page's longer name, for roomy places). */
export function navLabel(m: Messages, key: Key, long = false): string {
  switch (key) {
    case "coupons":
      return m.dashboard.coupons.nav;
    case "app":
      return long ? m.dashboard.nav.appLong : m.dashboard.nav.app;
    case "reviews":
      return m.dashboard.reviews.title;
    case "couriers":
      return m.merchant.couriers.title;
    case "team":
      return m.dashboard.team.title;
    case "billing":
      return m.dashboard.billing.nav;
    default:
      return m.dashboard.nav[key];
  }
}

/**
 * On the phone bar, "more" is lit on the pages only reachable through it (carts, customers, offers, reports, coupons,
 * reviews, couriers, team, billing…). The design editor keeps lighting settings (it opens from there).
 */
export function moreActive(role: "owner" | "staff", path: string) {
  if (path.startsWith("/dashboard/more")) return true;
  const inBar: Key[] = SHOWN[role].bottom.filter((k) => k !== "more");
  const lit = items.some(
    (it) =>
      inBar.includes(it.key) &&
      (it.href === "/dashboard" ? path === it.href : path.startsWith(it.href) || (it.key === "settings" && path.startsWith("/dashboard/design"))),
  );
  return !lit && MORE[role].some((k) => k !== "home" && path.startsWith(items.find((it) => it.key === k)!.href));
}
