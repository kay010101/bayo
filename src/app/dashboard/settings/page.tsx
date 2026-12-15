import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone, GOVERNORATES } from "@/lib/iraq";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { storeAccess } from "@/lib/platform";
import { planFeatures } from "@/lib/plan";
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
  // Staff can't change store settings: requireOwner sends them to the products page.
  const { store } = await requireOwner();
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
      {/* Install + notifications live on their own page so staff (who can't open settings) reach them too. */}
      <section className="panel p-5 md:p-7 grid gap-3 justify-items-start">
        <h2 className="text-xl font-semibold">{m.merchant.push.title}</h2>
        <p className="text-sm text-muted">{m.merchant.push.note}</p>
        <Link href="/dashboard/app" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10">
          {m.dashboard.nav.appOpen}
        </Link>
      </section>
      <MarketingForm meta={store.meta_pixel_id} tiktok={store.tiktok_pixel_id} />

      {/* Pro perks: the storefront's "made with Bayo" line and staff logins. */}
      <section className="panel p-5 md:p-7 grid gap-5 md:grid-cols-2">
        <div className="grid gap-2 content-start justify-items-start">
          <h2 className="text-xl font-semibold">{m.dashboard.plan.brandingTitle}</h2>
          <p className="text-sm text-muted">
            {f(
              !planFeatures(store).hideBranding
                ? m.dashboard.plan.brandingShown
                : store.plan === "trial"
                  ? m.dashboard.plan.brandingTrial
                  : m.dashboard.plan.brandingHidden,
              { line: m.store.footer.madeWith },
            )}
          </p>
          {store.plan !== "pro" && (
            <Link href="/dashboard/billing" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10">
              {m.dashboard.plan.plans}
            </Link>
          )}
        </div>
        <div className="grid gap-2 content-start justify-items-start md:border-s md:border-line md:ps-5">
          <h2 className="text-xl font-semibold">{m.dashboard.plan.teamTitle}</h2>
          <p className="text-sm text-muted">{m.dashboard.plan.teamBody}</p>
          <Link href="/dashboard/team" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10">
            {m.dashboard.plan.teamOpen}
          </Link>
        </div>
      </section>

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
