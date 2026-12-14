"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/FormBits";
import {
  addAdmin, adminLogin, changeMyPassword, changeSlug, deleteStore, recordPayment,
  resetOwnerPassword, saveNote, saveSettings, type AdminState,
} from "./actions";
import type { PlatformSettings } from "@/lib/platform";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";

function Result({ state }: { state: AdminState }) {
  if (!state) return null;
  if (state.error) return <p role="alert" className="text-sm text-bad">{state.error}</p>;
  return (
    <div role="status" className="text-sm text-ok grid gap-1.5">
      <p>{state.ok}</p>
      {state.secret && (
        <code dir="ltr" className="justify-self-start select-all rounded-lg bg-ink text-paper px-3 py-1.5 text-base tracking-wider">
          {state.secret}
        </code>
      )}
    </div>
  );
}

export function LoginForm() {
  const [state, action] = useActionState(adminLogin, undefined);
  const { m } = useI18n();
  const t = m.admin.login;
  return (
    <form action={action} className="grid gap-4">
      <label className="field">
        <span>{t.email}</span>
        <input name="email" type="email" autoComplete="username" dir="ltr" className="input" required defaultValue={state?.email} key={state?.email} />
      </label>
      <label className="field">
        <span>{t.password}</span>
        <input name="password" type="password" autoComplete="current-password" className="input" required autoFocus={!!state?.email} />
      </label>
      <Result state={state} />
      <SubmitButton pending={t.pending}>{t.submit}</SubmitButton>
    </form>
  );
}

export function PaymentForm({ storeId, plan, prices }: { storeId: string; plan: string; prices: { basic: number; pro: number } }) {
  const [state, action] = useActionState(recordPayment, undefined);
  const { m, locale } = useI18n();
  const t = m.admin.forms.payment;
  const methods = m.admin.methods;
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="storeId" value={storeId} />
      <div className="grid grid-cols-2 gap-3">
        <label className="field">
          <span>{t.plan}</span>
          <select name="plan" className="input" defaultValue={plan === "pro" ? "pro" : "basic"}>
            <option value="basic">{m.common.plans.basic} · {num(prices.basic, locale)}</option>
            <option value="pro">{m.common.plans.pro} · {num(prices.pro, locale)}</option>
          </select>
        </label>
        <label className="field">
          <span>{t.months}</span>
          <input name="months" type="number" min={1} max={24} defaultValue={1} className="input" inputMode="numeric" />
        </label>
        <label className="field">
          <span>{f(t.amount, { currency: m.common.currency })}</span>
          <input name="amount" inputMode="numeric" dir="ltr" className="input" defaultValue={prices.basic} required />
        </label>
        <label className="field">
          <span>{t.method}</span>
          <select name="method" className="input" defaultValue="zaincash">
            {Object.entries(methods).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>{t.note}</span>
        <input name="note" className="input" placeholder={t.notePlaceholder} />
      </label>
      <Result state={state} />
      <SubmitButton className="btn btn-primary" pending={t.pending}>{t.submit}</SubmitButton>
    </form>
  );
}

export function SlugForm({ storeId, slug }: { storeId: string; slug: string }) {
  const [state, action] = useActionState(changeSlug, undefined);
  const { m } = useI18n();
  const t = m.admin.forms.slug;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <label className="field">
        <span>{t.label}</span>
        <div className="flex gap-2" dir="ltr">
          <input name="slug" defaultValue={slug} className="input" required />
          <SubmitButton className="btn btn-sm btn-ghost shrink-0" pending="…">{t.submit}</SubmitButton>
        </div>
      </label>
      <Result state={state} />
    </form>
  );
}

export function NoteForm({ storeId, note }: { storeId: string; note: string }) {
  const [state, action] = useActionState(saveNote, undefined);
  const { m } = useI18n();
  const t = m.admin.forms.note;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <label className="field">
        <span>{t.label}</span>
        <textarea name="note" defaultValue={note} rows={3} className="input py-3 h-auto" placeholder={t.placeholder} />
      </label>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending={m.admin.forms.saving}>{t.submit}</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ storeId }: { storeId: string }) {
  const [state, action] = useActionState(resetOwnerPassword, undefined);
  const { m } = useI18n();
  const t = m.admin.forms.reset;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <p className="text-sm text-muted">{t.help}</p>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending="…">{t.submit}</SubmitButton>
    </form>
  );
}

export function DeleteStoreForm({ storeId, slug }: { storeId: string; slug: string }) {
  const [state, action] = useActionState(deleteStore, undefined);
  const { m } = useI18n();
  const t = m.admin.forms.del;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <p className="text-sm text-muted">
        {t.help}{" "}
        <b dir="ltr">{slug}</b>
      </p>
      <input name="confirm" dir="ltr" className="input" autoComplete="off" aria-label={t.confirmLabel} />
      <Result state={state} />
      <SubmitButton className="btn btn-sm justify-self-start bg-bad text-white dark:text-paper hover:opacity-90" pending={t.pending}>
        {t.submit}
      </SubmitButton>
    </form>
  );
}

export function SettingsForm({ s }: { s: PlatformSettings }) {
  const [state, action] = useActionState(saveSettings, undefined);
  const { m } = useI18n();
  const t = m.admin.forms.settings;
  const wa = s.support_whatsapp ? "0" + s.support_whatsapp.slice(3) : "";
  return (
    <form action={action} className="grid gap-5">
      <label className="flex items-center gap-3">
        <input type="checkbox" name="signups_open" defaultChecked={s.signups_open} className="w-5 h-5 accent-[var(--color-bayo)]" />
        <span>
          <b>{t.signupsOpen}</b>
          <small className="block text-muted">{t.signupsHelp}</small>
        </span>
      </label>
      <div className="grid sm:grid-cols-3 gap-4">
        <label className="field">
          <span>{t.trialDays}</span>
          <input name="trial_days" type="number" min={1} max={90} defaultValue={s.trial_days} className="input" />
          <small>{t.trialHelp}</small>
        </label>
        <label className="field">
          <span>{f(t.price, { plan: m.common.plans.basic })}</span>
          <input name="price_basic" inputMode="numeric" dir="ltr" defaultValue={s.price_basic} className="input" />
        </label>
        <label className="field">
          <span>{f(t.price, { plan: m.common.plans.pro })}</span>
          <input name="price_pro" inputMode="numeric" dir="ltr" defaultValue={s.price_pro} className="input" />
        </label>
      </div>
      <label className="field">
        <span>{t.support}</span>
        <input name="support_whatsapp" inputMode="tel" dir="ltr" defaultValue={wa} placeholder="0770 123 4567" className="input" />
        <small>{t.supportHelp}</small>
      </label>
      <fieldset className="grid gap-3 rounded-[var(--radius-field)] ring-1 ring-line p-4">
        <legend className="px-1 font-semibold">{t.announcement}</legend>
        <textarea name="announcement" defaultValue={s.announcement.text} rows={2} maxLength={280} className="input py-3 h-auto" placeholder={t.announcementPlaceholder} />
        <label className="flex items-center gap-3">
          <input type="checkbox" name="announcement_active" defaultChecked={s.announcement.active} className="w-5 h-5 accent-[var(--color-bayo)]" />
          {t.announcementShow}
        </label>
      </fieldset>
      <Result state={state} />
      <SubmitButton className="btn btn-primary justify-self-start" pending={m.admin.forms.saving}>{t.submit}</SubmitButton>
    </form>
  );
}

export function AddAdminForm() {
  const [state, action] = useActionState(addAdmin, undefined);
  const { m } = useI18n();
  const t = m.admin.forms.addAdmin;
  return (
    <form action={action} className="grid gap-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="field">
          <span>{t.name}</span>
          <input name="name" className="input" required />
        </label>
        <label className="field">
          <span>{t.email}</span>
          <input name="email" type="email" dir="ltr" className="input" required />
        </label>
      </div>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending="…">{t.submit}</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changeMyPassword, undefined);
  const { m } = useI18n();
  const t = m.admin.forms.password;
  return (
    <form action={action} className="grid gap-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="field">
          <span>{t.current}</span>
          <input name="current" type="password" autoComplete="current-password" className="input" required />
        </label>
        <label className="field">
          <span>{t.next}</span>
          <input name="next" type="password" autoComplete="new-password" minLength={10} className="input" required />
        </label>
      </div>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending="…">{t.submit}</SubmitButton>
    </form>
  );
}
