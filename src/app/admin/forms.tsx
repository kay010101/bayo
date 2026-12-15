"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import {
  addAdmin, adminLogin, changeMyPassword, changeSlug, deleteStore, recordPayment,
  resetOwnerPassword, saveNote, saveSettings, suspendStore, unsuspendStore, type AdminState,
} from "./actions";
import type { PlatformSettings } from "@/lib/platform";
import { useI18n } from "@/i18n/client";
import { f, money, num } from "@/i18n/format";
import { parseIqd } from "@/lib/money";
import { FieldMsg, PasswordField, invalidCls, labelCls } from "../(auth)/fields";
import { iconProps, okText } from "./tones";
import { errProps, useFormFeedback } from "../(auth)/useFormFeedback";

/** Filled red button for the last step of a destructive action. Both pairs pass 4.5:1 (5.6:1 light, 7.7:1 dark). */
const dangerBtn = "btn btn-sm bg-bad text-white dark:text-paper hover:opacity-90 active:scale-[0.98] motion-reduce:active:scale-100";
/** Secondary actions inside a panel: quiet, so each section keeps one clear primary at most. */
const quietBtn = "btn btn-sm btn-quiet min-h-11 justify-self-start active:scale-[0.98] motion-reduce:active:scale-100";
/** Things that appear after an action (results, the confirm question): fade in and rise 8px, unless motion is reduced. */
const appear = "transition-[opacity,translate] duration-(--dur-base) ease-(--ease-soft) starting:opacity-0 starting:translate-y-2 motion-reduce:transition-none";

/**
 * Live reading of a money field, with the same parser the server uses: "15 الف" → "= 15,000 د.ع".
 * Says nothing while the field is empty or not a clean amount (the server answers that on submit).
 */
function IqdHint({ value }: { value: string }) {
  const { m, locale } = useI18n();
  const v = parseIqd(value);
  // Not a live region: it changes on every key press; the server's answer is what gets announced.
  return (
    <small className="min-h-5 tabular-nums">
      {v !== null && value.trim() ? f(m.admin.fixes.money.preview, { amount: money(v, locale) }) : ""}
    </small>
  );
}

/**
 * One admin form's state: the action, focus/announcement handling, and `fp(name)` to give an input its id
 * and, when the error is about it, aria-invalid plus a link to the message.
 */
function useAdminForm(fn: (s: AdminState, f: FormData) => Promise<AdminState>) {
  const [state, action] = useActionState(fn, undefined);
  const { formRef, live } = useFormFeedback(state);
  const base = useId();
  const msgId = `${base}msg`;
  const fp = (name: string) => ({
    id: `${base}${name}`,
    name,
    ...errProps(!!state?.error && state.field === name, msgId),
  });
  return { state, action, formRef, live, msgId, fp, id: (name: string) => `${base}${name}` };
}

/** The visible result. No live role: useFormFeedback announces it once. */
function Result({ state, id }: { state: AdminState; id: string }) {
  const { m } = useI18n();
  const [copied, setCopied] = useState<string | null>(null);
  if (!state) return null;
  if (state.error) return <FieldMsg id={id} message={state.error} />;
  const secret = state.secret;
  return (
    <div id={id} className={`text-sm font-medium ${okText} grid gap-2 ${appear}`}>
      <p className="flex items-start gap-1.5">
        <svg {...iconProps} className="w-4 h-4 mt-[0.2rem] shrink-0">
          <circle cx="12" cy="12" r="9" />
          <path d="M8 12.5l2.7 2.7L16 9.8" />
        </svg>
        <span>{state.ok}</span>
      </p>
      {secret && (
        <div className="flex flex-wrap items-center gap-2">
          <code dir="ltr" className="select-all rounded-[12px] bg-chip text-ink ring-1 ring-line px-4 min-h-11 inline-flex items-center text-base font-semibold tracking-wider">
            {secret}
          </code>
          <button
            type="button"
            data-focus-after
            className="btn btn-sm btn-quiet min-h-11 active:scale-[0.98] motion-reduce:active:scale-100"
            onClick={() => navigator.clipboard?.writeText(secret).then(() => setCopied(secret), () => {})}
          >
            <svg {...iconProps} className="w-4 h-4">
              {copied === secret ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M9 9h10v11H9zM5 15V4h10" />}
            </svg>
            {copied === secret ? m.admin.forms.copied : m.admin.forms.copy}
          </button>
          <span role="status" className="sr-only">{copied === secret ? m.admin.forms.copied : ""}</span>
        </div>
      )}
    </div>
  );
}

export function LoginForm() {
  const { state, action, formRef, live, msgId, fp } = useAdminForm(adminLogin);
  const { m } = useI18n();
  const t = m.admin.login;
  const pw = fp("password");
  return (
    <form ref={formRef} action={action} className="grid gap-5" noValidate>
      {live}
      <label className="field">
        <span>{t.email}</span>
        <input {...fp("email")} type="email" autoComplete="username" dir="ltr" className={`input ${invalidCls}`} required defaultValue={state?.email} key={state?.email} />
      </label>
      <div className="field">
        <label htmlFor={pw.id} className={labelCls}>{t.password}</label>
        <PasswordField id={pw.id} name="password" autoComplete="current-password" invalid={!!pw["aria-invalid"]} describedBy={pw["aria-describedby"]} minLength={1} />
      </div>
      <Result state={state} id={msgId} />
      <SubmitButton pending={t.pending}>{t.submit}</SubmitButton>
    </form>
  );
}

export function PaymentForm({ storeId, plan, prices }: { storeId: string; plan: string; prices: { basic: number; pro: number } }) {
  const { state, action, formRef, live, msgId, fp } = useAdminForm(recordPayment);
  const { m, locale } = useI18n();
  const t = m.admin.forms.payment;
  const methods = m.admin.methods;
  // The amount starts at the plan's price × months and follows those two pickers; the admin can still type another amount.
  const planRef = useRef<HTMLSelectElement>(null);
  const monthsRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const startPlan = plan === "pro" ? "pro" : "basic";
  const [amountText, setAmountText] = useState(String(prices[startPlan]));
  const suggest = () => {
    const months = Math.min(24, Math.max(1, Number(monthsRef.current?.value) || 1));
    const price = planRef.current?.value === "pro" ? prices.pro : prices.basic;
    if (amountRef.current) amountRef.current.value = String(price * months);
    setAmountText(String(price * months));
  };
  return (
    <form ref={formRef} action={action} onReset={keepFormValues} className="grid gap-4">
      {live}
      <input type="hidden" name="storeId" value={storeId} />
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="field">
          <span>{t.plan}</span>
          <select {...fp("plan")} ref={planRef} onChange={suggest} className={`input ${invalidCls}`} defaultValue={startPlan}>
            <option value="basic">{m.common.plans.basic} · {num(prices.basic, locale)}</option>
            <option value="pro">{m.common.plans.pro} · {num(prices.pro, locale)}</option>
          </select>
        </label>
        <label className="field">
          <span>{t.months}</span>
          <input {...fp("months")} ref={monthsRef} onChange={suggest} type="number" min={1} max={24} defaultValue={1} className={`input tabular-nums ${invalidCls}`} inputMode="numeric" />
        </label>
        <label className="field">
          <span>{f(t.amount, { currency: m.common.currency })}</span>
          <input {...fp("amount")} ref={amountRef} onInput={(e) => setAmountText(e.currentTarget.value)} inputMode="numeric" dir="ltr" className={`input tabular-nums font-semibold ${invalidCls}`} defaultValue={prices[startPlan]} required />
          <IqdHint value={amountText} />
        </label>
        <label className="field">
          <span>{t.method}</span>
          <select {...fp("method")} className="input" defaultValue="zaincash">
            {Object.entries(methods).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>{t.note}</span>
        <input {...fp("note")} className="input" placeholder={t.notePlaceholder} />
      </label>
      <Result state={state} id={msgId} />
      <SubmitButton className="btn btn-primary mt-1 active:scale-[0.98] motion-reduce:active:scale-100" pending={t.pending}>{t.submit}</SubmitButton>
    </form>
  );
}

export function SlugForm({ storeId, slug }: { storeId: string; slug: string }) {
  const { state, action, formRef, live, msgId, fp } = useAdminForm(changeSlug);
  const { m } = useI18n();
  const t = m.admin.forms.slug;
  const props = fp("slug");
  return (
    <form ref={formRef} action={action} onReset={keepFormValues} className="grid gap-2">
      {live}
      <input type="hidden" name="storeId" value={storeId} />
      <div className="field">
        {/* A separate label, so the button's word is not part of the input's name. */}
        <label htmlFor={props.id} className={labelCls}>{t.label}</label>
        <div className="flex gap-2" dir="ltr">
          <input {...props} defaultValue={slug} className={`input ${invalidCls}`} required autoCapitalize="none" autoComplete="off" spellCheck={false} />
          <SubmitButton className="btn btn-quiet shrink-0 active:scale-[0.98] motion-reduce:active:scale-100" pending="…">{t.submit}</SubmitButton>
        </div>
      </div>
      <Result state={state} id={msgId} />
    </form>
  );
}

export function NoteForm({ storeId, note }: { storeId: string; note: string }) {
  const { state, action, formRef, live, msgId, fp } = useAdminForm(saveNote);
  const { m } = useI18n();
  const t = m.admin.forms.note;
  return (
    <form ref={formRef} action={action} onReset={keepFormValues} className="grid gap-2">
      {live}
      <input type="hidden" name="storeId" value={storeId} />
      <label className="field">
        <span>{t.label}</span>
        <textarea {...fp("note")} defaultValue={note} rows={3} className="input py-3 h-auto" placeholder={t.placeholder} />
      </label>
      <Result state={state} id={msgId} />
      <SubmitButton className={quietBtn} pending={m.admin.forms.saving}>{t.submit}</SubmitButton>
    </form>
  );
}

/**
 * Two-step confirmation inside the page (no browser confirm()): the first button opens a question that says
 * what will happen, with "Yes" (submits) and "No" (closes). Focus goes to the question when it opens and back
 * to the first button when "No" or Escape closes it. A result closing it leaves focus to useFormFeedback.
 */
function Confirm({ open, onOpen, onClose, trigger, triggerClass, question, yes }: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  trigger: string;
  triggerClass: string;
  question: string;
  yes: string;
}) {
  const { m } = useI18n();
  const qRef = useRef<HTMLParagraphElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  const backToTrigger = useRef(false);
  const qId = useId();
  useEffect(() => {
    if (open && !wasOpen.current) qRef.current?.focus();
    if (!open && wasOpen.current && backToTrigger.current) triggerRef.current?.focus();
    backToTrigger.current = false;
    wasOpen.current = open;
  }, [open]);
  const close = () => {
    backToTrigger.current = true;
    onClose();
  };

  if (!open)
    return (
      <button ref={triggerRef} type="button" data-focus-after data-confirm-trigger className={`${triggerClass} min-h-11 justify-self-start`} onClick={onOpen}>
        {trigger}
      </button>
    );
  return (
    <div
      role="group"
      aria-labelledby={qId}
      className={`grid gap-3 rounded-[20px] border border-bad/50 bg-bad/5 p-4 ${appear}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      <p id={qId} ref={qRef} tabIndex={-1} className="flex items-start gap-2 font-semibold text-sm focus:outline-none">
        <svg {...iconProps} className="w-[18px] h-[18px] mt-0.5 shrink-0 text-bad">
          <path d="M12 4.5 3.5 19h17zM12 10v4.5M12 17v.01" />
        </svg>
        <span>{question}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton className={`${dangerBtn} min-h-11`} pending="…">{yes}</SubmitButton>
        <button type="button" className="btn btn-sm btn-quiet min-h-11 active:scale-[0.98] motion-reduce:active:scale-100" onClick={close}>
          {m.admin.forms.confirm.cancel}
        </button>
      </div>
    </div>
  );
}

export function ResetPasswordForm({ storeId }: { storeId: string }) {
  const { state, action, formRef, live, msgId } = useAdminForm(resetOwnerPassword);
  const { m } = useI18n();
  const t = m.admin.forms.reset;
  // The question stays open only for the result it was opened on; a new result (the reset happened) closes it.
  const [askedOn, setAskedOn] = useState<{ s: AdminState } | null>(null);
  return (
    <form ref={formRef} action={action} className="grid gap-3">
      {live}
      <input type="hidden" name="storeId" value={storeId} />
      <p className="text-sm text-muted">{t.help}</p>
      <Result state={state} id={msgId} />
      <Confirm
        open={askedOn !== null && askedOn.s === state}
        onOpen={() => setAskedOn({ s: state })}
        onClose={() => setAskedOn(null)}
        trigger={t.submit}
        triggerClass="btn btn-sm btn-quiet active:scale-[0.98] motion-reduce:active:scale-100"
        question={m.admin.forms.confirm.resetQ}
        yes={m.admin.forms.confirm.resetYes}
      />
    </form>
  );
}

/**
 * Suspend / turn back on. One client component for both states, so after either action focus lands on the
 * button that undoes it, instead of being lost when the page refreshes.
 */
export function SuspendForm({ storeId, storeName, suspended }: { storeId: string; storeName: string; suspended: boolean }) {
  const { m } = useI18n();
  const t = m.admin.store;
  const c = m.admin.forms.confirm;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const was = useRef(suspended);
  const reasonId = useId();
  const helpId = useId();
  useEffect(() => {
    if (was.current === suspended) return;
    was.current = suspended;
    rootRef.current?.querySelector<HTMLElement>("[data-confirm-trigger], [data-primary]")?.focus();
  }, [suspended]);

  return (
    <div ref={rootRef}>
      {suspended ? (
        <form action={unsuspendStore} className="grid gap-3">
          <input type="hidden" name="storeId" value={storeId} />
          <p className="text-sm text-muted">{t.suspendedNow}</p>
          <button data-primary className="btn btn-sm btn-primary min-h-11 justify-self-start active:scale-[0.98] motion-reduce:active:scale-100" onClick={() => setOpen(false)}>
            {t.unsuspend}
          </button>
        </form>
      ) : (
        <form action={suspendStore} className="grid gap-3">
          <input type="hidden" name="storeId" value={storeId} />
          <p id={helpId} className="text-sm text-muted">{t.suspendHelp}</p>
          <div className="field">
            <label htmlFor={reasonId} className={labelCls}>{t.reasonLabel}</label>
            <input id={reasonId} name="reason" className="input" placeholder={t.reasonPlaceholder} maxLength={200} aria-describedby={helpId} />
          </div>
          <Confirm
            open={open}
            onOpen={() => setOpen(true)}
            onClose={() => setOpen(false)}
            trigger={t.suspend}
            triggerClass={dangerBtn}
            question={f(c.suspendQ, { store: storeName })}
            yes={c.suspendYes}
          />
        </form>
      )}
    </div>
  );
}

export function DeleteStoreForm({ storeId, slug }: { storeId: string; slug: string }) {
  const { state, action, formRef, live, msgId, fp, id } = useAdminForm(deleteStore);
  const { m } = useI18n();
  const t = m.admin.forms.del;
  const props = fp("confirm");
  const helpId = id("help");
  return (
    <form ref={formRef} action={action} className="grid gap-3">
      {live}
      <input type="hidden" name="storeId" value={storeId} />
      <p id={helpId} className="text-sm text-muted">
        {t.help}{" "}
        <b dir="ltr" className="inline-block rounded-md bg-chip text-ink px-1.5 font-mono font-semibold">{slug}</b>
      </p>
      <div className="field">
        <label htmlFor={props.id} className={labelCls}>{t.confirmLabel}</label>
        <input
          {...props}
          aria-describedby={[helpId, props["aria-describedby"]].filter(Boolean).join(" ")}
          dir="ltr"
          className={`input ${invalidCls}`}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={slug}
        />
      </div>
      <Result state={state} id={msgId} />
      <SubmitButton className={`${dangerBtn} min-h-11 justify-self-start`} pending={t.pending}>
        {t.submit}
      </SubmitButton>
    </form>
  );
}

export function SettingsForm({ s }: { s: PlatformSettings }) {
  const { state, action, formRef, live, msgId, fp, id } = useAdminForm(saveSettings);
  const [basicText, setBasicText] = useState(String(s.price_basic));
  const [proText, setProText] = useState(String(s.price_pro));
  const { m } = useI18n();
  const t = m.admin.forms.settings;
  const wa = s.support_whatsapp ? "0" + s.support_whatsapp.slice(3) : "";
  const withHelp = (name: string) => {
    const p = fp(name);
    return { ...p, "aria-describedby": [id(`${name}-help`), p["aria-describedby"]].filter(Boolean).join(" ") };
  };
  return (
    <form ref={formRef} action={action} onReset={keepFormValues} className="grid gap-6">
      {live}
      {/* The checkbox is named by the bold line only; the longer note is its description. */}
      <div className="flex items-start gap-3 rounded-[20px] bg-chip/60 p-4">
        <input {...withHelp("signups_open")} type="checkbox" defaultChecked={s.signups_open} className="mt-1 w-5 h-5 shrink-0 accent-[var(--color-bayo)]" />
        <div>
          <label htmlFor={id("signups_open")} className="font-bold cursor-pointer">{t.signupsOpen}</label>
          <small id={id("signups_open-help")} className="block mt-0.5 text-sm text-muted">{t.signupsHelp}</small>
        </div>
      </div>
      <div className="grid sm:grid-cols-3 gap-4 items-start">
        <label className="field">
          <span>{t.trialDays}</span>
          <input {...withHelp("trial_days")} type="number" min={1} max={90} defaultValue={s.trial_days} className={`input tabular-nums ${invalidCls}`} />
          <small id={id("trial_days-help")}>{t.trialHelp}</small>
        </label>
        <label className="field">
          <span>{f(t.price, { plan: m.common.plans.basic })}</span>
          <input {...fp("price_basic")} onInput={(e) => setBasicText(e.currentTarget.value)} inputMode="numeric" dir="ltr" defaultValue={s.price_basic} className={`input tabular-nums ${invalidCls}`} />
          <IqdHint value={basicText} />
        </label>
        <label className="field">
          <span>{f(t.price, { plan: m.common.plans.pro })}</span>
          <input {...fp("price_pro")} onInput={(e) => setProText(e.currentTarget.value)} inputMode="numeric" dir="ltr" defaultValue={s.price_pro} className={`input tabular-nums ${invalidCls}`} />
          <IqdHint value={proText} />
        </label>
      </div>
      <label className="field">
        <span>{t.support}</span>
        <input {...withHelp("support_whatsapp")} type="tel" inputMode="tel" dir="ltr" defaultValue={wa} placeholder="0770 123 4567" className={`input ${invalidCls}`} />
        <small id={id("support_whatsapp-help")}>{t.supportHelp}</small>
      </label>
      <fieldset className="grid gap-3 rounded-[20px] ring-1 ring-line p-4">
        <legend id={id("ann-legend")} className="px-1 font-semibold">{t.announcement}</legend>
        <textarea {...fp("announcement")} aria-labelledby={id("ann-legend")} defaultValue={s.announcement.text} rows={2} maxLength={280} className="input py-3 h-auto" placeholder={t.announcementPlaceholder} />
        <label className="flex items-center gap-3 min-h-11 cursor-pointer">
          <input type="checkbox" name="announcement_active" defaultChecked={s.announcement.active} className="w-5 h-5 shrink-0 accent-[var(--color-bayo)]" />
          {t.announcementShow}
        </label>
      </fieldset>
      <Result state={state} id={msgId} />
      <SubmitButton className="btn btn-primary justify-self-start max-sm:w-full active:scale-[0.98] motion-reduce:active:scale-100" pending={m.admin.forms.saving}>{t.submit}</SubmitButton>
    </form>
  );
}

export function AddAdminForm() {
  const { state, action, formRef, live, msgId, fp } = useAdminForm(addAdmin);
  const { m } = useI18n();
  const t = m.admin.forms.addAdmin;
  return (
    <form ref={formRef} action={action} className="grid gap-4" noValidate>
      {live}
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="field">
          <span>{t.name}</span>
          <input {...fp("name")} className={`input ${invalidCls}`} required autoComplete="off" />
        </label>
        <label className="field">
          <span>{t.email}</span>
          <input {...fp("email")} type="email" dir="ltr" className={`input ${invalidCls}`} required autoComplete="off" />
        </label>
      </div>
      <Result state={state} id={msgId} />
      <SubmitButton className={quietBtn} pending="…">{t.submit}</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const { state, action, formRef, live, msgId, fp } = useAdminForm(changeMyPassword);
  const { m } = useI18n();
  const t = m.admin.forms.password;
  const cur = fp("current");
  const next = fp("next");
  return (
    <form ref={formRef} action={action} className="grid gap-4" noValidate>
      {live}
      <div className="grid sm:grid-cols-2 gap-4 items-start">
        <div className="field">
          <label htmlFor={cur.id} className={labelCls}>{t.current}</label>
          <PasswordField id={cur.id} name="current" autoComplete="current-password" invalid={!!cur["aria-invalid"]} describedBy={cur["aria-describedby"]} minLength={1} />
        </div>
        <div className="field">
          <label htmlFor={next.id} className={labelCls}>{t.next}</label>
          <PasswordField id={next.id} name="next" autoComplete="new-password" invalid={!!next["aria-invalid"]} describedBy={next["aria-describedby"]} minLength={10} />
        </div>
      </div>
      <Result state={state} id={msgId} />
      <SubmitButton className={quietBtn} pending="…">{t.submit}</SubmitButton>
    </form>
  );
}
