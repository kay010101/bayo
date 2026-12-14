"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/FormBits";
import {
  addAdmin, adminLogin, changeMyPassword, changeSlug, deleteStore, recordPayment,
  resetOwnerPassword, saveNote, saveSettings, type AdminState,
} from "./actions";
import type { PlatformSettings } from "@/lib/platform";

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
  return (
    <form action={action} className="grid gap-4">
      <label className="field">
        <span>الإيميل</span>
        <input name="email" type="email" autoComplete="username" dir="ltr" className="input" required defaultValue={state?.email} key={state?.email} />
      </label>
      <label className="field">
        <span>كلمة السر</span>
        <input name="password" type="password" autoComplete="current-password" className="input" required autoFocus={!!state?.email} />
      </label>
      <Result state={state} />
      <SubmitButton pending="لحظة…">دخول</SubmitButton>
    </form>
  );
}

export function PaymentForm({ storeId, plan, prices }: { storeId: string; plan: string; prices: { basic: number; pro: number } }) {
  const [state, action] = useActionState(recordPayment, undefined);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="storeId" value={storeId} />
      <div className="grid grid-cols-2 gap-3">
        <label className="field">
          <span>الباقة</span>
          <select name="plan" className="input" defaultValue={plan === "pro" ? "pro" : "basic"}>
            <option value="basic">أساسي · {prices.basic.toLocaleString("en-US")}</option>
            <option value="pro">برو · {prices.pro.toLocaleString("en-US")}</option>
          </select>
        </label>
        <label className="field">
          <span>عدد الأشهر</span>
          <input name="months" type="number" min={1} max={24} defaultValue={1} className="input" inputMode="numeric" />
        </label>
        <label className="field">
          <span>المبلغ المستلم (د.ع)</span>
          <input name="amount" inputMode="numeric" dir="ltr" className="input" defaultValue={prices.basic} required />
        </label>
        <label className="field">
          <span>طريقة الدفع</span>
          <select name="method" className="input" defaultValue="zaincash">
            <option value="zaincash">زين كاش</option>
            <option value="qi">كي كارد / ماستر</option>
            <option value="asiahawala">آسيا حوالة</option>
            <option value="cash">كاش</option>
            <option value="wayl">وايل</option>
            <option value="transfer">تحويل بنكي</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span>ملاحظة (اختياري)</span>
        <input name="note" className="input" placeholder="مثلاً: رقم الحوالة" />
      </label>
      <Result state={state} />
      <SubmitButton className="btn btn-primary" pending="يسجل…">سجّل الدفعة ومدّد</SubmitButton>
    </form>
  );
}

export function SlugForm({ storeId, slug }: { storeId: string; slug: string }) {
  const [state, action] = useActionState(changeSlug, undefined);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <label className="field">
        <span>رابط المتجر</span>
        <div className="flex gap-2" dir="ltr">
          <input name="slug" defaultValue={slug} className="input" required />
          <SubmitButton className="btn btn-sm btn-ghost shrink-0" pending="…">غيّر</SubmitButton>
        </div>
      </label>
      <Result state={state} />
    </form>
  );
}

export function NoteForm({ storeId, note }: { storeId: string; note: string }) {
  const [state, action] = useActionState(saveNote, undefined);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <label className="field">
        <span>ملاحظات داخلية (ما يشوفها التاجر)</span>
        <textarea name="note" defaultValue={note} rows={3} className="input py-3 h-auto" placeholder="مثلاً: يدفع أول كل شهر بزين كاش" />
      </label>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending="يحفظ…">احفظ الملاحظة</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ storeId }: { storeId: string }) {
  const [state, action] = useActionState(resetOwnerPassword, undefined);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <p className="text-sm text-muted">للتاجر اللي نسى كلمة السر. تطلع كلمة سر جديدة تدزها إله بالواتساب.</p>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending="…">اعمل كلمة سر جديدة</SubmitButton>
    </form>
  );
}

export function DeleteStoreForm({ storeId, slug }: { storeId: string; slug: string }) {
  const [state, action] = useActionState(deleteStore, undefined);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="storeId" value={storeId} />
      <p className="text-sm text-muted">
        يحذف المتجر ومنتجاته وصوره وطلباته وحساب صاحبه نهائياً، وما يرجع. حتى تأكد، اكتب رابط المتجر:{" "}
        <b dir="ltr">{slug}</b>
      </p>
      <input name="confirm" dir="ltr" className="input" autoComplete="off" aria-label="اكتب رابط المتجر للتأكيد" />
      <Result state={state} />
      <SubmitButton className="btn btn-sm justify-self-start bg-bad text-white hover:opacity-90" pending="يحذف…">
        احذف المتجر نهائياً
      </SubmitButton>
    </form>
  );
}

export function SettingsForm({ s }: { s: PlatformSettings }) {
  const [state, action] = useActionState(saveSettings, undefined);
  const wa = s.support_whatsapp ? "0" + s.support_whatsapp.slice(3) : "";
  return (
    <form action={action} className="grid gap-5">
      <label className="flex items-center gap-3">
        <input type="checkbox" name="signups_open" defaultChecked={s.signups_open} className="w-5 h-5 accent-[var(--color-bayo)]" />
        <span>
          <b>التسجيل مفتوح</b>
          <small className="block text-muted">إذا سديته، صفحة «افتح متجرك» تبلّغ الناس إن التسجيل متوقف مؤقتاً.</small>
        </span>
      </label>
      <div className="grid sm:grid-cols-3 gap-4">
        <label className="field">
          <span>أيام التجربة المجانية</span>
          <input name="trial_days" type="number" min={1} max={90} defaultValue={s.trial_days} className="input" />
          <small>تنطبق على المتاجر الجديدة.</small>
        </label>
        <label className="field">
          <span>سعر الأساسي / شهر</span>
          <input name="price_basic" inputMode="numeric" dir="ltr" defaultValue={s.price_basic} className="input" />
        </label>
        <label className="field">
          <span>سعر البرو / شهر</span>
          <input name="price_pro" inputMode="numeric" dir="ltr" defaultValue={s.price_pro} className="input" />
        </label>
      </div>
      <label className="field">
        <span>واتساب الدعم والتجديد</span>
        <input name="support_whatsapp" inputMode="tel" dir="ltr" defaultValue={wa} placeholder="0770 123 4567" className="input" />
        <small>يطلع للتجار بزر «جدّد اشتراكك» و«تواصل ويا الدعم».</small>
      </label>
      <fieldset className="grid gap-3 rounded-[var(--radius-field)] ring-1 ring-line p-4">
        <legend className="px-1 font-semibold">إعلان لكل التجار</legend>
        <textarea name="announcement" defaultValue={s.announcement.text} rows={2} maxLength={280} className="input py-3 h-auto" placeholder="مثلاً: نزلت ميزة جديدة: كوبونات الخصم!" />
        <label className="flex items-center gap-3">
          <input type="checkbox" name="announcement_active" defaultChecked={s.announcement.active} className="w-5 h-5 accent-[var(--color-bayo)]" />
          اعرض الإعلان بلوحة تحكم التجار
        </label>
      </fieldset>
      <Result state={state} />
      <SubmitButton className="btn btn-primary justify-self-start" pending="يحفظ…">احفظ الإعدادات</SubmitButton>
    </form>
  );
}

export function AddAdminForm() {
  const [state, action] = useActionState(addAdmin, undefined);
  return (
    <form action={action} className="grid gap-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="field">
          <span>الاسم</span>
          <input name="name" className="input" required />
        </label>
        <label className="field">
          <span>الإيميل</span>
          <input name="email" type="email" dir="ltr" className="input" required />
        </label>
      </div>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending="…">أضف أدمن</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changeMyPassword, undefined);
  return (
    <form action={action} className="grid gap-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="field">
          <span>كلمة السر الحالية</span>
          <input name="current" type="password" autoComplete="current-password" className="input" required />
        </label>
        <label className="field">
          <span>الجديدة (10 أحرف أو أكثر)</span>
          <input name="next" type="password" autoComplete="new-password" minLength={10} className="input" required />
        </label>
      </div>
      <Result state={state} />
      <SubmitButton className="btn btn-sm btn-ghost justify-self-start" pending="…">غيّر كلمة السر</SubmitButton>
    </form>
  );
}
