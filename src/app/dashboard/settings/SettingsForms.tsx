"use client";

import { useActionState, useState } from "react";
import { ImageUploader } from "@/components/ImageUploader";
import { SubmitButton } from "@/components/FormBits";
import { CopyButton } from "@/components/CopyButton";
import { saveAppearance, saveDelivery, savePayments, saveStoreInfo, type ActionState } from "../actions";

function Result({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={`text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
      {state.error ?? state.ok}
    </p>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="panel p-5 md:p-7">
      <h2 className="text-xl font-semibold">{title}</h2>
      {note && <p className="text-sm text-muted mt-1">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

type StoreView = {
  name: string;
  tagline: string;
  whatsapp: string;
  instagram: string;
  logo: string | null;
  theme: string;
  accent: string;
  cod: boolean;
  wayl: boolean;
  waylEnv: string;
  hasToken: boolean;
  webhookUrl: string;
};

export function StoreInfoForm({ s }: { s: StoreView }) {
  const [state, action] = useActionState<ActionState, FormData>(saveStoreInfo, undefined);
  return (
    <Section title="معلومات المتجر">
      <form action={action} className="grid gap-5">
        <ImageUploader name="logo" kind="logo" max={1} initial={s.logo ? [s.logo] : []} label="الشعار" />
        <div className="grid sm:grid-cols-2 gap-5">
          <label className="field">
            <span>اسم المتجر</span>
            <input name="name" className="input" defaultValue={s.name} />
          </label>
          <label className="field">
            <span>رقم الواتساب للطلبات</span>
            <input name="whatsapp" className="input" dir="ltr" inputMode="tel" defaultValue={s.whatsapp} />
          </label>
        </div>
        <label className="field">
          <span>جملة قصيرة عن متجرك</span>
          <input name="tagline" className="input" maxLength={120} defaultValue={s.tagline} placeholder="مثلاً: ملابس صيفية قطن، توصيل لكل المحافظات" />
        </label>
        <label className="field">
          <span>يوزر الإنستا</span>
          <input name="instagram" className="input" dir="ltr" defaultValue={s.instagram} placeholder="lamsa.store" />
        </label>
        <div className="flex items-center gap-4">
          <SubmitButton className="btn btn-primary">احفظ المعلومات</SubmitButton>
          <Result state={state} />
        </div>
      </form>
    </Section>
  );
}

const THEMES = [
  { key: "soft", name: "ناعم", bg: "#fff", fg: "#17141f", card: "#f5f4f8", r: 10 },
  { key: "boutique", name: "بوتيك", bg: "#fbf6f4", fg: "#2a1a1f", card: "#f3e9e6", r: 2 },
  { key: "night", name: "ليلي", bg: "#121016", fg: "#f3f1f7", card: "#1d1a24", r: 14 },
];
const SWATCHES = ["#111111", "#4F2BF5", "#C2185B", "#8C2F45", "#0F766E", "#B45309", "#FFD43B", "#1D4ED8"];

export function AppearanceForm({ s }: { s: StoreView }) {
  const [state, action] = useActionState<ActionState, FormData>(saveAppearance, undefined);
  const [theme, setTheme] = useState(s.theme);
  const [accent, setAccent] = useState(s.accent);
  return (
    <Section title="شكل المتجر" note="اختار القالب ولون الأزرار. التغيير يطلع بمتجرك أول ما تحفظ.">
      <form action={action} className="grid gap-6">
        <fieldset>
          <legend className="font-medium mb-3">القالب</legend>
          <div className="grid grid-cols-3 gap-3">
            {THEMES.map((t) => (
              <label key={t.key} className="cursor-pointer">
                <input type="radio" name="theme" value={t.key} checked={theme === t.key} onChange={() => setTheme(t.key)} className="sr-only peer" />
                <div
                  className="rounded-[14px] p-2.5 ring-1 ring-line peer-checked:ring-2 peer-checked:ring-bayo peer-focus-visible:ring-2 peer-focus-visible:ring-bayo"
                  style={{ background: t.bg }}
                  aria-hidden
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="aspect-square" style={{ background: t.card, borderRadius: t.r }} />
                    ))}
                  </div>
                  <div className="mt-2 h-5" style={{ background: accent, borderRadius: t.r + 4 }} />
                </div>
                <span className="block mt-2 text-center font-medium">{t.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-medium mb-3">لون الأزرار</legend>
          <input type="hidden" name="accent" value={accent} />
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAccent(c)}
                aria-label={`اختار اللون ${c}`}
                aria-pressed={accent.toLowerCase() === c.toLowerCase()}
                className="w-10 h-10 rounded-full ring-1 ring-line aria-pressed:ring-[3px] aria-pressed:ring-ink"
                style={{ background: c }}
              />
            ))}
            <label className="flex items-center gap-2 ms-2 text-sm text-muted">
              لون ثاني
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="w-10 h-10 rounded-full cursor-pointer" />
            </label>
          </div>
        </fieldset>
        <div className="flex items-center gap-4">
          <SubmitButton className="btn btn-primary">احفظ الشكل</SubmitButton>
          <Result state={state} />
        </div>
      </form>
    </Section>
  );
}

export function DeliveryForm({ zones }: { zones: { governorate: string; fee: number; enabled: boolean }[] }) {
  const [state, action] = useActionState<ActionState, FormData>(saveDelivery, undefined);
  return (
    <Section title="أجور التوصيل" note="الأجرة تنضاف للمجموع حسب محافظة الزبون. شيل العلامة عن المحافظة اللي ما توصل لها.">
      <form action={action} className="grid gap-5">
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2">
          {zones.map((z) => (
            <div key={z.governorate} className="flex items-center gap-3 py-1.5 border-b border-line">
              <label className="flex items-center gap-2 flex-1 cursor-pointer">
                <input type="checkbox" name={`on:${z.governorate}`} defaultChecked={z.enabled} className="w-4 h-4" />
                {z.governorate}
              </label>
              <label className="sr-only" htmlFor={`fee-${z.governorate}`}>أجرة التوصيل لـ {z.governorate}</label>
              <input
                id={`fee-${z.governorate}`}
                name={`fee:${z.governorate}`}
                defaultValue={z.fee}
                inputMode="numeric"
                dir="ltr"
                className="input min-h-10 py-1 w-28 text-center"
              />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <SubmitButton className="btn btn-primary">احفظ أجور التوصيل</SubmitButton>
          <Result state={state} />
        </div>
      </form>
    </Section>
  );
}

export function PaymentsForm({ s }: { s: StoreView }) {
  const [state, action] = useActionState<ActionState, FormData>(savePayments, undefined);
  const [wayl, setWayl] = useState(s.wayl);
  return (
    <Section title="طرق الدفع">
      <form action={action} className="grid gap-5">
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" name="cod_enabled" defaultChecked={s.cod} className="w-5 h-5 mt-1" />
          <span>
            <span className="font-semibold">الدفع عند الاستلام</span>
            <span className="block text-sm text-muted">الطلب يوصلك على الواتساب واللوحة، وتستلم الفلوس ويا التوصيل.</span>
          </span>
        </label>
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" name="wayl_enabled" checked={wayl} onChange={(e) => setWayl(e.target.checked)} className="w-5 h-5 mt-1" />
          <span>
            <span className="font-semibold">دفع إلكتروني بـ Wayl</span>
            <span className="block text-sm text-muted">كي كارد، FIB، وبطاقات. الفلوس تروح لحساب Wayl مالتك مباشرة.</span>
          </span>
        </label>
        {wayl && (
          <div className="grid gap-4 rounded-[14px] bg-paper p-4">
            <ol className="text-sm text-ink/80 list-decimal ps-5 grid gap-1">
              <li>افتح حساب على wayl.io ووثّقه.</li>
              <li>اطلب توكن الـ API من Wayl.</li>
              <li>الصق التوكن هنا، وابدأ بالوضع التجريبي.</li>
            </ol>
            <label className="field">
              <span>توكن Wayl</span>
              <input
                name="wayl_token"
                className="input"
                dir="ltr"
                type="password"
                autoComplete="off"
                placeholder={s.hasToken ? "التوكن محفوظ. الصق توكن جديد إذا تريد تغيّره" : "الصق التوكن هنا"}
              />
            </label>
            <label className="field">
              <span>الوضع</span>
              <select name="wayl_env" defaultValue={s.waylEnv} className="input">
                <option value="test">تجريبي (ما ينسحب فلوس حقيقية)</option>
                <option value="live">حقيقي</option>
              </select>
            </label>
            <div className="field">
              <span>رابط الإشعارات (webhook)</span>
              <div className="flex gap-2">
                <code className="input flex-1 text-sm truncate" dir="ltr">{s.webhookUrl}</code>
                <CopyButton text={s.webhookUrl} label="انسخ" />
              </div>
              <small>بايو تبعثه لـ Wayl ويا كل طلب، حتى تتحدث حالة الدفع تلقائياً.</small>
            </div>
          </div>
        )}
        <div className="flex items-center gap-4">
          <SubmitButton className="btn btn-primary">احفظ طرق الدفع</SubmitButton>
          <Result state={state} />
        </div>
      </form>
    </Section>
  );
}
