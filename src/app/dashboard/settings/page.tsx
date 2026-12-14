import type { Metadata } from "next";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone, GOVERNORATES } from "@/lib/iraq";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { storeAccess } from "@/lib/platform";
import { logout } from "../../(auth)/actions";
import { AppearanceForm, DeliveryForm, LanguagesForm, PaymentsForm, StoreInfoForm } from "./SettingsForms";
import { TelegramForm } from "./TelegramForm";
import { MarketingForm } from "./MarketingForm";
import { telegramEnabled } from "@/lib/telegram";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.merchant.settings.title };
}

export default async function Settings() {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const shell = m.dashboard.shell;
  const access = storeAccess(store);
  const rows = await sql<{ governorate: string; fee: number; enabled: boolean }[]>`
    select governorate, fee, enabled from delivery_zones where store_id = ${store.id}`;
  const zones = GOVERNORATES.map(
    (g) => rows.find((r) => r.governorate === g) ?? { governorate: g, fee: 7000, enabled: true },
  );
  const languages = (store.languages ?? []).filter(isLocale);
  const s = {
    transferEnabled: store.transfer_enabled,
    transferAccounts: store.transfer_accounts,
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
      <TelegramForm available={telegramEnabled()} connected={!!store.telegram_chat_id} />
      <MarketingForm meta={store.meta_pixel_id} tiktok={store.tiktok_pixel_id} />

      {/* Phones have no sidebar, so the plan days and logging out live at the end of settings. */}
      <section aria-label={shell.account} className="md:hidden panel p-5 flex flex-wrap items-center justify-between gap-3">
        {access.state === "open" && access.daysLeft != null ? (
          <p className="text-sm text-muted">
            {access.kind === "trial" ? shell.trialLeft : shell.planLeft}{" "}
            <span className="tag tag-flat text-xs">
              {f(access.daysLeft === 1 ? shell.days.one : shell.days.other, { n: num(access.daysLeft, locale) })}
            </span>
          </p>
        ) : (
          <span />
        )}
        <form action={logout}>
          <button className="btn btn-sm btn-quiet min-h-11">{shell.logout}</button>
        </form>
      </section>
    </div>
  );
}
