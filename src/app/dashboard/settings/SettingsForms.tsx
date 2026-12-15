"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ImageUploader } from "@/components/ImageUploader";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { CopyButton } from "@/components/CopyButton";
import { useI18n } from "@/i18n/client";
import { HTML_LANG, LOCALE_NAME, LOCALES, type Locale } from "@/i18n/config";
import { f } from "@/i18n/format";
import type { TransferAccount } from "@/lib/db";
import { isTheme } from "@/lib/store-design";
import { saveDelivery, saveLanguages, savePayments, saveStoreInfo, type ActionState } from "../actions";
import { ThemeSwatch } from "../design/ThemeSwatch";
import { PriceInput } from "../products/PriceInput";
import { H2, Icon } from "../_ui/kit";

function Result({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={`inline-flex items-center gap-1.5 text-sm font-medium ${state.error ? "text-bad" : "text-ok"}`}>
      {!state.error && <Icon name="check" className="w-4 h-4" />}
      {state.error ?? state.ok}
    </p>
  );
}

/** Every settings section: same padding, and anchors land under the sticky bars. */
const SETTINGS_CARD = "panel p-5 md:p-6 scroll-mt-32 lg:scroll-mt-24";

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={SETTINGS_CARD}>
      <h2 id={`${id}-title`} className={H2}>{title}</h2>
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
  languages: Locale[];
  defaultLang: Locale;
  allowDark: boolean;
  /** Bank / wallet transfer. When the page doesn't pass these, the transfer part is hidden and left untouched on save. */
  transferEnabled?: boolean;
  transferAccounts?: TransferAccount[];
};

function Save({ children }: { children: React.ReactNode }) {
  const { m } = useI18n();
  return (
    <SubmitButton className="btn btn-primary max-sm:w-full" pending={m.common.loading}>
      {children}
    </SubmitButton>
  );
}

/** The save button and its result message: side by side when there is room, stacked on phones. */
function SaveRow({ label, state }: { label: string; state: ActionState }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-5">
      <Save>{label}</Save>
      <Result state={state} />
    </div>
  );
}

export function StoreInfoForm({ s }: { s: StoreView }) {
  const [state, action] = useActionState<ActionState, FormData>(saveStoreInfo, undefined);
  const { m } = useI18n();
  const t = m.merchant.settings.info;
  return (
    <Section id="set-info" title={t.title}>
      <form action={action} onReset={keepFormValues} className="grid gap-5">
        <ImageUploader name="logo" kind="logo" max={1} initial={s.logo ? [s.logo] : []} label={t.logo} />
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <label className="field">
            <span>{t.name}</span>
            <input name="name" className="input" defaultValue={s.name} maxLength={80} />
          </label>
          <label className="field">
            <span>{t.whatsapp}</span>
            {/* Numbers read left to right, but in RTL forms they sit flush with their label. */}
            <input name="whatsapp" className="input rtl:text-right" dir="ltr" inputMode="tel" autoComplete="tel" defaultValue={s.whatsapp} />
          </label>
        </div>
        <label className="field">
          <span>{t.tagline}</span>
          <input name="tagline" className="input" maxLength={120} defaultValue={s.tagline} placeholder={t.taglinePlaceholder} />
        </label>
        <label className="field">
          <span>{t.instagram}</span>
          <input name="instagram" className="input rtl:text-right" dir="ltr" autoCapitalize="none" spellCheck={false} defaultValue={s.instagram} placeholder="lamsa.store" />
        </label>
        <SaveRow label={t.save} state={state} />
      </form>
    </Section>
  );
}

/**
 * The store's look lives in the design editor (/dashboard/design, with a live preview). Settings keeps a compact
 * card: the current theme and button colour at a glance, and the way in.
 */
export function AppearanceCard({ s }: { s: StoreView }) {
  const { m } = useI18n();
  const t = m.merchant.settings.appearance;
  const theme = isTheme(s.theme) ? s.theme : "soft";
  return (
    <section id="set-look" aria-labelledby="set-look-title" className={`${SETTINGS_CARD} flex flex-wrap items-center gap-x-6 gap-y-5`}>
      <ThemeSwatch theme={theme} accent={s.accent} className="w-24 shrink-0 rounded-[16px]" />
      <div className="min-w-0 flex-1 basis-56">
        <h2 id="set-look-title" className={H2}>{t.title}</h2>
        <p className="mt-1 text-sm text-muted leading-relaxed">{t.note}</p>
        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          <div className="flex items-center gap-1.5">
            <dt className="text-muted">{t.theme}:</dt>
            <dd className="font-semibold">{m.merchant.design.themes[theme].name}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="text-muted">{t.accent}:</dt>
            <dd className="inline-flex items-center gap-1.5 font-semibold">
              <span aria-hidden className="w-4 h-4 rounded-full ring-1 ring-black/10 dark:ring-white/15" style={{ background: s.accent }} />
              <span dir="ltr" className="font-mono text-[0.8rem] tabular-nums">{s.accent.toUpperCase()}</span>
            </dd>
          </div>
        </dl>
      </div>
      <Link href="/dashboard/design" className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 max-sm:w-full">
        <Icon name="sparkle" />
        {t.open}
      </Link>
    </section>
  );
}

export function LanguagesForm({ s }: { s: StoreView }) {
  const [state, action] = useActionState<ActionState, FormData>(saveLanguages, undefined);
  const { m } = useI18n();
  const t = m.merchant.settings.languages;
  const [langs, setLangs] = useState<Locale[]>(s.languages);
  const [def, setDef] = useState<Locale>(s.languages.includes(s.defaultLang) ? s.defaultLang : s.languages[0]);

  function toggle(l: Locale, on: boolean) {
    const next = LOCALES.filter((x) => (x === l ? on : langs.includes(x)));
    if (!next.length) return; // keep at least one
    setLangs(next);
    if (!next.includes(def)) setDef(next[0]);
  }

  return (
    <Section id="set-lang" title={t.title} note={t.note}>
      <form action={action} onReset={keepFormValues} className="grid gap-6">
        <fieldset aria-describedby="langs-help">
          <legend className="font-medium mb-1">{t.offered}</legend>
          <p id="langs-help" className="text-sm text-muted mb-3">{t.offeredHelp}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LOCALES.map((l) => {
              const on = langs.includes(l);
              const last = on && langs.length === 1;
              return (
                <label
                  key={l}
                  className={`flex items-center gap-2 rounded-[12px] px-3 min-h-12 ring-1 cursor-pointer transition-colors duration-(--dur-fast) ${
                    on ? "ring-2 ring-bayo bg-chip" : "ring-field bg-surface hover:bg-chip"
                  } ${last ? "cursor-not-allowed" : ""}`}
                >
                  <input
                    type="checkbox"
                    name="languages"
                    value={l}
                    checked={on}
                    disabled={last}
                    onChange={(e) => toggle(l, e.target.checked)}
                    className="w-4 h-4 accent-bayo"
                  />
                  {/* A disabled checkbox is not submitted: keep the last language in the form. */}
                  {last && <input type="hidden" name="languages" value={l} />}
                  <span lang={HTML_LANG[l]} className="font-medium">{LOCALE_NAME[l]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="field sm:max-w-sm">
          <span>{t.default}</span>
          <select name="default_lang" value={def} onChange={(e) => setDef(e.target.value as Locale)} className="input">
            {langs.map((l) => (
              <option key={l} value={l} lang={HTML_LANG[l]}>{LOCALE_NAME[l]}</option>
            ))}
          </select>
          <small>{t.defaultHelp}</small>
        </label>

        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" name="allow_dark" defaultChecked={s.allowDark} className="w-5 h-5 mt-1 accent-bayo" />
          <span>
            <span className="font-semibold">{t.allowDark}</span>
            <span className="block text-sm text-muted">{t.allowDarkHelp}</span>
          </span>
        </label>

        <SaveRow label={t.save} state={state} />
      </form>
    </Section>
  );
}

export function DeliveryForm({ zones }: { zones: { governorate: string; fee: number; enabled: boolean }[] }) {
  const [state, action] = useActionState<ActionState, FormData>(saveDelivery, undefined);
  const { m } = useI18n();
  const t = m.merchant.settings.delivery;
  return (
    <Section id="set-delivery" title={t.title} note={t.note}>
      <form action={action} onReset={keepFormValues} className="grid gap-5">
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2">
          {zones.map((z, i) => {
            const gov = m.common.governorates[z.governorate] ?? z.governorate;
            return (
            <div key={z.governorate} className="flex flex-wrap items-center gap-x-3 py-2 border-b border-line">
              {/* The whole name is the tap target for the checkbox. */}
              <label className="flex items-center gap-3 flex-1 min-w-0 min-h-11 cursor-pointer">
                <input type="checkbox" name={`on:${z.governorate}`} defaultChecked={z.enabled} className="w-5 h-5 shrink-0 accent-bayo" />
                <span className="leading-snug">{gov}</span>
              </label>
              <label className="sr-only" htmlFor={`fee-${i}`}>{f(t.feeFor, { gov })}</label>
              {/* Same money parser as the server: "5 الف" = 5,000, 0 = free; the reading shows under the row. */}
              <PriceInput
                id={`fee-${i}`}
                name={`fee:${z.governorate}`}
                defaultValue={z.fee}
                allowZero
                quiet
                max={1_000_000}
                dir="ltr"
                aria-invalid={state?.field === `fee:${z.governorate}` || undefined}
                className="input min-h-11 py-1 w-28 shrink-0 text-center tabular-nums"
                hintClassName="basis-full text-end text-xs pb-1"
              />
            </div>
            );
          })}
        </div>
        <SaveRow label={t.save} state={state} />
      </form>
    </Section>
  );
}

export function PaymentsForm({ s }: { s: StoreView }) {
  const [state, action] = useActionState<ActionState, FormData>(savePayments, undefined);
  const [wayl, setWayl] = useState(s.wayl);
  const { m } = useI18n();
  const t = m.merchant.settings.payments;
  return (
    <Section id="set-pay" title={t.title}>
      <form action={action} onReset={keepFormValues} className="grid gap-5">
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" name="cod_enabled" defaultChecked={s.cod} className="w-5 h-5 mt-1 accent-bayo" />
          <span>
            <span className="font-semibold">{t.cod}</span>
            <span className="block text-sm text-muted">{t.codHelp}</span>
          </span>
        </label>
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" name="wayl_enabled" checked={wayl} onChange={(e) => setWayl(e.target.checked)} className="w-5 h-5 mt-1 accent-bayo" />
          <span>
            <span className="font-semibold">{t.wayl}</span>
            <span className="block text-sm text-muted">{t.waylHelp}</span>
          </span>
        </label>
        {wayl && (
          <div className="grid gap-4 rounded-[20px] bg-paper/70 p-4 sm:p-5">
            <ol className="text-sm text-ink/80 list-decimal ps-5 grid gap-1">
              <li>{t.step1}</li>
              <li>{t.step2}</li>
              <li>{t.step3}</li>
            </ol>
            <label className="field">
              <span>{t.token}</span>
              <input
                name="wayl_token"
                className="input"
                dir="ltr"
                type="password"
                autoComplete="off"
                placeholder={s.hasToken ? t.tokenSaved : t.tokenPlaceholder}
              />
            </label>
            <label className="field">
              <span>{t.env}</span>
              <select name="wayl_env" defaultValue={s.waylEnv} className="input">
                <option value="test">{t.envTest}</option>
                <option value="live">{t.envLive}</option>
              </select>
            </label>
            <div className="field">
              <span>{t.webhook}</span>
              <div className="flex gap-2">
                <code className="input flex-1 min-w-0 text-sm truncate flex items-center" dir="ltr" title={s.webhookUrl}>{s.webhookUrl}</code>
                <CopyButton text={s.webhookUrl} label={m.merchant.settings.copy} done={m.merchant.settings.copied} className="btn btn-quiet shrink-0 px-4 text-[0.9rem]" />
              </div>
              <small>{t.webhookHelp}</small>
            </div>
          </div>
        )}
        {s.transferEnabled !== undefined && <TransferFields enabled={s.transferEnabled} initial={s.transferAccounts ?? []} />}
        <SaveRow label={t.save} state={state} />
      </form>
    </Section>
  );
}

const TRANSFER_KINDS: TransferAccount["kind"][] = ["zaincash", "fib", "qi", "asiahawala", "bank"];
const MAX_TRANSFER_ACCOUNTS = 5;
type AccountRow = TransferAccount & { key: number };

/** "Transfer" toggle + up to 5 accounts (kind, holder's name, number/IBAN). Sent as parallel t_kind / t_name / t_number fields. */
function TransferFields({ enabled, initial }: { enabled: boolean; initial: TransferAccount[] }) {
  const { m } = useI18n();
  const t = m.merchant.transfer;
  const [on, setOn] = useState(enabled);
  const [nextKey, setNextKey] = useState(initial.length + 1);
  const [rows, setRows] = useState<AccountRow[]>(() =>
    initial.length ? initial.map((a, i) => ({ ...a, key: i })) : [{ kind: "zaincash", name: "", number: "", key: 0 }],
  );
  const update = (key: number, patch: Partial<TransferAccount>) =>
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = () => {
    if (rows.length >= MAX_TRANSFER_ACCOUNTS) return;
    setRows((cur) => [...cur, { kind: "zaincash", name: "", number: "", key: nextKey }]);
    setNextKey((k) => k + 1);
  };

  return (
    <>
      <input type="hidden" name="transfer_form" value="1" />
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" name="transfer_enabled" checked={on} onChange={(e) => setOn(e.target.checked)} className="w-5 h-5 mt-1 accent-bayo" />
        <span>
          <span className="font-semibold">{t.toggle}</span>
          <span className="block text-sm text-muted">{t.toggleHelp}</span>
        </span>
      </label>
      {/* Accounts stay in the form (and are saved) even while the toggle is off, so turning it back on keeps them. */}
      <fieldset className={`grid gap-4 rounded-[20px] bg-paper/70 p-4 sm:p-5 ${on ? "" : "hidden"}`}>
        <legend className="sr-only">{t.accounts}</legend>
        <div>
          <p className="font-medium">{t.accounts}</p>
          <p className="text-sm text-muted">{t.accountsHelp}</p>
        </div>
        {rows.map((r, i) => {
          const n = String(i + 1);
          return (
            <div key={r.key} className="grid gap-3 rounded-[12px] bg-surface ring-1 ring-line p-4" role="group" aria-label={f(t.account, { n })}>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold">{f(t.account, { n })}</span>
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 text-bad"
                    aria-label={f(t.removeAria, { n })}
                    onClick={() => setRows((cur) => cur.filter((x) => x.key !== r.key))}
                  >
                    {t.remove}
                  </button>
                )}
              </div>
              <div className="grid sm:grid-cols-[minmax(0,10rem)_1fr_1fr] gap-3 items-start">
                <label className="field">
                  <span>{t.kind}</span>
                  <select name="t_kind" value={r.kind} onChange={(e) => update(r.key, { kind: e.target.value as TransferAccount["kind"] })} className="input">
                    {TRANSFER_KINDS.map((k) => (
                      <option key={k} value={k}>{t.kinds[k]}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t.name}</span>
                  <input
                    name="t_name"
                    className="input"
                    maxLength={60}
                    autoComplete="off"
                    placeholder={t.namePlaceholder}
                    value={r.name}
                    onChange={(e) => update(r.key, { name: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>{t.number}</span>
                  <input
                    name="t_number"
                    className="input rtl:text-right"
                    dir="ltr"
                    maxLength={60}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder={t.numberPlaceholder}
                    value={r.number}
                    onChange={(e) => update(r.key, { number: e.target.value })}
                  />
                </label>
              </div>
            </div>
          );
        })}
        {rows.length < MAX_TRANSFER_ACCOUNTS && (
          <button type="button" className="btn btn-sm btn-quiet justify-self-start max-sm:w-full min-h-11" onClick={add}>
            <Icon name="plus" className="w-4 h-4" /> {t.add}
          </button>
        )}
      </fieldset>
    </>
  );
}
