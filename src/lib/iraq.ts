import { latinDigits } from "@/i18n/format";

export const GOVERNORATES = [
  "بغداد",
  "البصرة",
  "نينوى",
  "أربيل",
  "النجف",
  "كربلاء",
  "بابل",
  "ذي قار",
  "الأنبار",
  "ديالى",
  "كركوك",
  "صلاح الدين",
  "واسط",
  "ميسان",
  "القادسية",
  "المثنى",
  "دهوك",
  "السليمانية",
] as const;

/** 1250000 -> "1,250,000 د.ع" */
export function iqd(n: number) {
  return `${Math.round(n).toLocaleString("en-US")} د.ع`;
}

/** Accepts 07xx..., 7xx..., +9647xx..., 009647xx... and returns 9647XXXXXXXXX or null. */
export function normalizeIraqiPhone(input: string): string | null {
  const digits = latinDigits(input).replace(/[^\d]/g, "").replace(/^00/, "");
  let local = digits;
  if (local.startsWith("964")) local = local.slice(3);
  if (local.startsWith("0")) local = local.slice(1);
  if (!/^7\d{9}$/.test(local)) return null;
  return `964${local}`;
}

/** 9647701234567 -> 0770 123 4567 */
export function displayPhone(p: string) {
  const local = p.startsWith("964") ? "0" + p.slice(3) : p;
  return local.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3");
}

export const ORDER_STATUS: Record<string, string> = {
  new: "جديد",
  confirmed: "تم التأكيد",
  shipped: "بالطريق",
  delivered: "وصل",
  cancelled: "ملغي",
};

export const PAYMENT_STATUS: Record<string, string> = {
  unpaid: "الدفع عند الاستلام",
  pending: "بانتظار الدفع",
  paid: "مدفوع",
  failed: "فشل الدفع",
};
