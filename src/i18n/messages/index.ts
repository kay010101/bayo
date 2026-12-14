import type { Locale } from "../config";
import common_ar from "./common/ar";
import common_ckb from "./common/ckb";
import common_bad from "./common/bad";
import common_en from "./common/en";
import landing_ar from "./landing/ar";
import landing_ckb from "./landing/ckb";
import landing_bad from "./landing/bad";
import landing_en from "./landing/en";
import auth_ar from "./auth/ar";
import auth_ckb from "./auth/ckb";
import auth_bad from "./auth/bad";
import auth_en from "./auth/en";
import dashboard_ar from "./dashboard/ar";
import dashboard_ckb from "./dashboard/ckb";
import dashboard_bad from "./dashboard/bad";
import dashboard_en from "./dashboard/en";
import store_ar from "./store/ar";
import store_ckb from "./store/ckb";
import store_bad from "./store/bad";
import store_en from "./store/en";
import admin_ar from "./admin/ar";
import merchant_ar from "./merchant/ar";
import admin_ckb from "./admin/ckb";
import merchant_ckb from "./merchant/ckb";
import admin_bad from "./admin/bad";
import merchant_bad from "./merchant/bad";
import admin_en from "./admin/en";
import merchant_en from "./merchant/en";

const all = {
  ar: { common: common_ar, landing: landing_ar, auth: auth_ar, dashboard: dashboard_ar, store: store_ar, admin: admin_ar, merchant: merchant_ar },
  ckb: { common: common_ckb, landing: landing_ckb, auth: auth_ckb, dashboard: dashboard_ckb, store: store_ckb, admin: admin_ckb, merchant: merchant_ckb },
  bad: { common: common_bad, landing: landing_bad, auth: auth_bad, dashboard: dashboard_bad, store: store_bad, admin: admin_bad, merchant: merchant_bad },
  en: { common: common_en, landing: landing_en, auth: auth_en, dashboard: dashboard_en, store: store_en, admin: admin_en, merchant: merchant_en },
} satisfies Record<Locale, unknown>;

export type Messages = typeof all.ar;
export const messagesFor = (l: Locale): Messages => all[l];
