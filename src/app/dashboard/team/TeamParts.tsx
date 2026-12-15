"use client";

import { useActionState, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { displayPhone } from "@/lib/iraq";
import { addStaff, removeStaff, resetStaffPassword, type Credentials, type TeamState } from "./actions";
import { BTN_WHATSAPP, CARD, H2, Icon } from "../_ui/kit";

function Result({ state }: { state: TeamState }) {
  const { m } = useI18n();
  if (!state?.error && !state?.ok) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={`text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
      {state.error ?? f(m.dashboard.team.removed, { name: state.ok ?? "" })}
    </p>
  );
}

/** The temporary password, shown once, with copy buttons and a ready WhatsApp message to send it. */
function CredentialsCard({ creds, storeName, loginUrl, onDone }: {
  creds: Credentials;
  storeName: string;
  loginUrl: string;
  onDone: () => void;
}) {
  const { m } = useI18n();
  const t = m.dashboard.team.created;
  const phone = displayPhone(creds.phone);
  const message = f(t.message, { name: creds.name, store: storeName, url: loginUrl, phone, password: creds.password });
  const wa = `https://wa.me/${creds.phone}?text=${encodeURIComponent(message)}`;
  return (
    <div role="status" className="rounded-[20px] bg-paper ring-2 ring-bayo p-4 sm:p-5 grid gap-4 motion-safe:animate-[bubble-in_var(--dur-base)_var(--ease-soft)]">
      <div>
        <p className="font-semibold">{f(creds.kind === "reset" ? t.resetTitle : t.title, { name: creds.name })}</p>
        <p className="text-sm text-muted mt-1">{t.body}</p>
      </div>
      <dl className="grid sm:grid-cols-2 gap-3">
        <div className="grid gap-1">
          <dt className="text-sm text-muted">{t.phone}</dt>
          <dd className="input flex items-center min-h-12 font-medium">
            <span dir="ltr">{phone}</span>
          </dd>
        </div>
        <div className="grid gap-1">
          <dt className="text-sm text-muted">{t.password}</dt>
          <dd className="flex gap-2">
            <code className="input flex-1 min-w-0 flex items-center min-h-12 text-lg font-semibold tracking-wider" dir="ltr">
              {creds.password}
            </code>
            <CopyButton text={creds.password} label={t.copy} done={t.copied} className="btn btn-quiet shrink-0 px-4 text-[0.9rem]" />
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <a href={wa} target="_blank" rel="noopener" className={`btn ${BTN_WHATSAPP} max-sm:w-full`}>
          <Icon name="chat" />
          {t.whatsapp}
        </a>
        <CopyButton text={message} label={t.copyMessage} done={t.copied} className="btn btn-quiet max-sm:w-full" />
        <button type="button" onClick={onDone} className="btn btn-quiet max-sm:w-full sm:ms-auto">
          {t.done}
        </button>
      </div>
    </div>
  );
}

export function AddStaffForm({ storeName, loginUrl }: { storeName: string; loginUrl: string }) {
  const [state, action] = useActionState<TeamState, FormData>(addStaff, undefined);
  const [dismissed, setDismissed] = useState<number | undefined>();
  const { m } = useI18n();
  const t = m.dashboard.team.add;
  const creds = state?.creds && state.nonce !== dismissed ? state.creds : null;
  return (
    <section aria-labelledby="team-add" className={`${CARD} grid gap-5`}>
      <h2 id="team-add" className={H2}>{t.title}</h2>
      {creds ? (
        <CredentialsCard creds={creds} storeName={storeName} loginUrl={loginUrl} onDone={() => setDismissed(state?.nonce)} />
      ) : (
        <form action={action} onReset={keepFormValues} className="grid gap-5">
          <div className="grid sm:grid-cols-2 gap-5 items-start">
            <label className="field">
              <span>{t.name}</span>
              <input
                name="name"
                className="input"
                maxLength={60}
                required
                autoComplete="off"
                aria-invalid={state?.field === "name" || undefined}
              />
            </label>
            <label className="field">
              <span>{t.phone}</span>
              <input
                name="phone"
                className="input rtl:text-right"
                dir="ltr"
                inputMode="tel"
                autoComplete="off"
                required
                placeholder="0770 123 4567"
                aria-invalid={state?.field === "phone" || undefined}
              />
              <small>{t.phoneHelp}</small>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <SubmitButton className="btn btn-primary max-sm:w-full" pending={m.common.loading}>
              {t.submit}
            </SubmitButton>
            <Result state={state?.creds ? undefined : state} />
          </div>
        </form>
      )}
    </section>
  );
}

/** "New password" and "Remove" for one staff member, each asking first. */
export function MemberActions({ id, name, storeName, loginUrl }: { id: string; name: string; storeName: string; loginUrl: string }) {
  const [resetState, resetAction] = useActionState<TeamState, FormData>(resetStaffPassword, undefined);
  const [removeState, removeAction] = useActionState<TeamState, FormData>(removeStaff, undefined);
  const [dismissed, setDismissed] = useState<number | undefined>();
  const { m } = useI18n();
  const t = m.dashboard.team;
  const creds = resetState?.creds && resetState.nonce !== dismissed ? resetState.creds : null;
  const ask = (question: string) => (e: React.FormEvent<HTMLFormElement>) => {
    if (!window.confirm(question)) e.preventDefault();
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <form action={resetAction} onSubmit={ask(f(t.resetConfirm, { name }))}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton className="btn btn-sm btn-quiet min-h-11 sm:min-h-10" pending={m.common.loading}>
            <span aria-hidden>{t.resetPassword}</span>
            <span className="sr-only">{f(t.resetAria, { name })}</span>
          </SubmitButton>
        </form>
        <form action={removeAction} onSubmit={ask(f(t.removeConfirm, { name }))}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 text-bad" pending={m.common.loading}>
            <span aria-hidden>{t.remove}</span>
            <span className="sr-only">{f(t.removeAria, { name })}</span>
          </SubmitButton>
        </form>
        <Result state={resetState?.error ? resetState : removeState?.error ? removeState : undefined} />
      </div>
      {creds && <CredentialsCard creds={creds} storeName={storeName} loginUrl={loginUrl} onDone={() => setDismissed(resetState?.nonce)} />}
    </>
  );
}
