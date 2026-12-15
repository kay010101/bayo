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
};

const PRO: PlanFeatures = { hideBranding: true, staffSeats: 3, aiPerMonth: 300 };
const BASIC: PlanFeatures = { hideBranding: false, staffSeats: 0, aiPerMonth: 30 };

export function planFeatures(store: Pick<Store, "plan">): PlanFeatures {
  return store.plan === "basic" ? BASIC : PRO;
}

export const PLAN_FEATURES = { pro: PRO, basic: BASIC };
