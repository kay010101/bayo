import type { Store } from "./db";

/**
 * What each plan unlocks. Trial stores get the Pro set, so merchants try everything before paying.
 * Every Pro gate in the app must go through this function (no plan === "pro" checks elsewhere).
 */
export type PlanFeatures = {
  /** Hide the "made with Bayo" footer on the storefront. */
  hideBranding: boolean;
  /** Extra staff logins besides the owner. */
  staffSeats: number;
  /** AI product descriptions per calendar month. */
  aiPerMonth: number;
  /** Abandoned checkouts list + one-tap WhatsApp recovery (Basic sees only the count/value teaser). */
  abandonedCarts: boolean;
  /** Automatic offers (free delivery over X, buy N get discount, cart suggestions). */
  autoOffers: boolean;
  /** Customers list, repeat buyers, segments, WhatsApp to a group (Basic sees a teaser). */
  customers: boolean;
  /** Profit (cost price), product performance and traffic-source reports. */
  profitReport: boolean;
  /** Connect the merchant's own domain. */
  customDomain: boolean;
};

const PRO: PlanFeatures = {
  hideBranding: true,
  staffSeats: 3,
  aiPerMonth: 300,
  abandonedCarts: true,
  autoOffers: true,
  customers: true,
  profitReport: true,
  customDomain: true,
};
const BASIC: PlanFeatures = {
  hideBranding: false,
  staffSeats: 0,
  aiPerMonth: 30,
  abandonedCarts: false,
  autoOffers: false,
  customers: false,
  profitReport: false,
  customDomain: false,
};

export function planFeatures(store: Pick<Store, "plan">): PlanFeatures {
  return store.plan === "basic" ? BASIC : PRO;
}

export const PLAN_FEATURES = { pro: PRO, basic: BASIC };
