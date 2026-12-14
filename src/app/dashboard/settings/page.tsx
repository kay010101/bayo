import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone, GOVERNORATES } from "@/lib/iraq";
import { AppearanceForm, DeliveryForm, PaymentsForm, StoreInfoForm } from "./SettingsForms";

export const metadata = { title: "الإعدادات" };

export default async function Settings() {
  const { store } = await requireStore();
  const rows = await sql<{ governorate: string; fee: number; enabled: boolean }[]>`
    select governorate, fee, enabled from delivery_zones where store_id = ${store.id}`;
  const zones = GOVERNORATES.map(
    (g) => rows.find((r) => r.governorate === g) ?? { governorate: g, fee: 7000, enabled: true },
  );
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
  };

  return (
    <div className="grid gap-6">
      <h1 className="text-3xl font-bold">الإعدادات</h1>
      <StoreInfoForm s={s} />
      <AppearanceForm s={s} />
      <DeliveryForm zones={zones} />
      <PaymentsForm s={s} />
    </div>
  );
}
