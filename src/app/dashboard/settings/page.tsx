import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone, GOVERNORATES } from "@/lib/iraq";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { count, f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { storeAccess } from "@/lib/platform";
import { planFeatures } from "@/lib/plan";
import { logout } from "../../(auth)/actions";
import { AppearanceCard, DeliveryForm, LanguagesForm, PaymentsForm, StoreInfoForm } from "./SettingsForms";
import { TelegramForm } from "./TelegramForm";
import { MarketingForm } from "./MarketingForm";
import { telegramEnabled } from "@/lib/telegram";
import { SectionNav, type NavGroup } from "./SectionNav";
import AccountSecurity from "./AccountSecurity";
import DomainSection from "./DomainSection";
import { H2, Icon, PageHeader } from "../_ui/kit";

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

  const nav = m.merchant.settingsNav;
  const card = "panel p-5 md:p-6 scroll-mt-32 lg:scroll-mt-24";
  const groups: NavGroup[] = [
    {
      label: nav.groups.store,
      items: [
        { id: "set-info", label: nav.items.info },
        { id: "set-look", label: nav.items.look },
        { id: "set-lang", label: nav.items.languages },
        { id: "set-domain", label: m.merchant.domain.navLabel },
      ],
    },
    {
      label: nav.groups.selling,
      items: [
        { id: "set-delivery", label: nav.items.delivery },
        { id: "set-pay", label: nav.items.payments },
      ],
    },
    {
      label: nav.groups.alerts,
      items: [
        { id: "set-telegram", label: nav.items.telegram },
        { id: "set-app", label: nav.items.app },
        { id: "set-marketing", label: nav.items.marketing },
      ],
    },
    { label: nav.groups.plan, items: [{ id: "set-plan", label: nav.items.plan }] },
    { label: m.merchant.accountNav.title, items: [{ id: "set-account", label: m.merchant.accountNav.title }] },
  ];
  /** A quiet label above each group of cards (the same groups as the section nav). */
  const groupTitle = (text: string) => (
    <p className="px-1 pt-2 first:pt-0 text-sm font-semibold text-muted">{text}</p>
  );

  return (
    <div>
      <PageHeader title={m.merchant.settings.title} />
      {/* Desktop: cards on the start side, a sticky section list on the end side. Phones: jump chips under the header. */}
      <div className="mt-4 lg:mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_11rem] lg:gap-8 lg:items-start">
        <div className="lg:order-2 lg:self-stretch max-lg:contents">
          <SectionNav label={nav.label} groups={groups} />
        </div>
        <div className="grid gap-5 min-w-0 lg:order-1">
          {groupTitle(nav.groups.store)}
          <StoreInfoForm s={s} />
          <AppearanceCard s={s} />
          <LanguagesForm s={s} />
          <DomainSection store={store} />

          {groupTitle(nav.groups.selling)}
          <DeliveryForm zones={zones} />
          <PaymentsForm s={s} />

          {groupTitle(nav.groups.alerts)}
          <TelegramForm available={telegramEnabled()} connected={!!store.telegram_chat_id} />
          {/* Install + notifications live on their own page so staff (who can't open settings) reach them too. */}
          <section id="set-app" aria-labelledby="set-app-title" className={`${card} flex flex-wrap items-center justify-between gap-4`}>
            <div className="min-w-0 flex-1 basis-64">
              <h2 id="set-app-title" className={H2}>{m.merchant.push.title}</h2>
              <p className="mt-1 text-sm text-muted">{m.merchant.push.note}</p>
            </div>
            <Link href="/dashboard/app" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 max-sm:w-full">
              <Icon name="bell" />
              {m.dashboard.nav.appOpen}
            </Link>
          </section>
          <MarketingForm meta={store.meta_pixel_id} tiktok={store.tiktok_pixel_id} />

          {groupTitle(nav.groups.plan)}
          {/* Pro perks: the storefront's "made with Bayo" line and staff logins. */}
          <section id="set-plan" className={`${card} grid gap-6 md:grid-cols-2`}>
            <div className="grid gap-2 content-start justify-items-start">
              <h2 className={H2}>{m.dashboard.plan.brandingTitle}</h2>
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
                <Link href="/dashboard/billing?plan=pro" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 mt-1">
                  <Icon name="card" />
                  {m.dashboard.plan.plans}
                </Link>
              )}
            </div>
            <div className="grid gap-2 content-start justify-items-start max-md:border-t max-md:border-line max-md:pt-6 md:border-s md:border-line md:ps-6">
              <h2 className={H2}>{m.dashboard.plan.teamTitle}</h2>
              <p className="text-sm text-muted">{m.dashboard.plan.teamBody}</p>
              <Link href="/dashboard/team" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 mt-1">
                <Icon name="users" />
                {m.dashboard.plan.teamOpen}
              </Link>
            </div>
          </section>

          {groupTitle(m.merchant.accountNav.title)}
          {/* Password and signed-in devices: the card (id "set-account", the nav target) lives in AccountSecurity.tsx. */}
          <AccountSecurity />

          {/* Phones have no sidebar, so the plan days and logging out live at the end of settings. */}
          <section aria-label={shell.account} className="md:hidden panel p-5 flex flex-wrap items-center justify-between gap-3">
            {access.state === "open" && access.daysLeft != null ? (
              <p className="text-sm text-muted">
                {access.kind === "trial" ? shell.trialLeft : shell.planLeft}{" "}
                <span className="tag tag-flat text-xs tabular-nums">
                  {count(access.daysLeft, shell.days, locale)}
                </span>
              </p>
            ) : (
              <span />
            )}
            <form action={logout}>
              <button className="btn btn-sm btn-quiet min-h-11">
                <Icon name="logout" flip />
                {shell.logout}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
