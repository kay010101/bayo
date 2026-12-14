import type { Metadata } from "next";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone, GOVERNORATES } from "@/lib/iraq";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { getI18n } from "@/i18n/server";
import { AppearanceForm, DeliveryForm, LanguagesForm, PaymentsForm, StoreInfoForm } from "./SettingsForms";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.settings.title };
}

export default async function Settings() {
  const { store } = await requireStore();
  const { m } = await getI18n();
  const rows = await sql<{ governorate: string; fee: number; enabled: boolean }[]>`
    select governorate, fee, enabled from delivery_zones where store_id = ${store.id}`;
  const zones = GOVERNORATES.map(
    (g) => rows.find((r) => r.governorate === g) ?? { governorate: g, fee: 7000, enabled: true },
  );
  const languages = (store.languages ?? []).filter(isLocale);
  const s = {
    name: store.name,
    tagline: store.tagline,
    whatsapp: displayPhone(store.whatsapp),
    instagram: store.instagram,
    logo: store.logo_image_id,
    theme: store.theme,
    accent: store.accent,
    cod: store.cod_enabled,
    wayl: store.wayl_enabled,
    waylEnv: store.wayl_env,
    hasToken: !!store.wayl_token_enc,
    webhookUrl: `${process.env.APP_URL}/api/wayl/webhook/${store.id}`,
    languages: languages.length ? languages : [DEFAULT_LOCALE],
    defaultLang: isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE,
    allowDark: store.allow_dark,
  };

  return (
    <div className="grid gap-6">
      <h1 className="text-3xl font-bold">{m.merchant.settings.title}</h1>
      <StoreInfoForm s={s} />
      <AppearanceForm s={s} />
      <LanguagesForm s={s} />
      <DeliveryForm zones={zones} />
      <PaymentsForm s={s} />
    </div>
  );
}
