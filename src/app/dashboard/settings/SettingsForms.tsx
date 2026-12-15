"use client";

import { useActionState, useState } from "react";
import { ImageUploader } from "@/components/ImageUploader";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { CopyButton } from "@/components/CopyButton";
import { useI18n } from "@/i18n/client";
import { HTML_LANG, LOCALE_NAME, LOCALES, type Locale } from "@/i18n/config";
import { f } from "@/i18n/format";
import type { TransferAccount } from "@/lib/db";
import { saveAppearance, saveDelivery, saveLanguages, savePayments, saveStoreInfo, type ActionState } from "../actions";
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
            <input name="name" className="input" defaultValue={s.name} />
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

const THEMES = [
  { key: "soft", bg: "#fff", fg: "#17141f", card: "#f5f4f8", r: 10 },
  { key: "boutique", bg: "#fbf6f4", fg: "#2a1a1f", card: "#f3e9e6", r: 2 },
  { key: "night", bg: "#121016", fg: "#f3f1f7", card: "#1d1a24", r: 14 },
];
const SWATCHES = ["#111111", "#4F2BF5", "#C2185B", "#8C2F45", "#0F766E", "#B45309", "#FFD43B", "#1D4ED8"];

export function AppearanceForm({ s }: { s: StoreView }) {
  const [state, action] = useActionState<ActionState, FormData>(saveAppearance, undefined);
  const [theme, setTheme] = useState(s.theme);
  const [accent, setAccent] = useState(s.accent);
  const { m } = useI18n();
  const t = m.merchant.settings.appearance;
  return (
    <Section id="set-look" title={t.title} note={t.note}>
      <form action={action} onReset={keepFormValues} className="grid gap-6">
        <fieldset>
          <legend className="font-medium mb-3">{t.theme}</legend>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {THEMES.map((th) => (
              <label key={th.key} className="cursor-pointer">
                <input type="radio" name="theme" value={th.key} checked={theme === th.key} onChange={() => setTheme(th.key)} className="sr-only peer" />
                <div
                  className="rounded-[20px] p-2.5 ring-1 ring-line transition-shadow duration-(--dur-fast) peer-checked:ring-2 peer-checked:ring-bayo peer-focus-visible:ring-2 peer-focus-visible:ring-bayo"
                  style={{ background: th.bg }}
                  aria-hidden
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="aspect-square" style={{ background: th.card, borderRadius: th.r }} />
                    ))}
                  </div>
                  <div className="mt-2 h-5" style={{ background: accent, borderRadius: th.r + 4 }} />
                </div>
                <span className="block mt-2 text-center font-medium leading-snug text-sm sm:text-base">{t.themes[th.key]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-medium mb-3">{t.accent}</legend>
          <input type="hidden" name="accent" value={accent} />
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAccent(c)}
                aria-label={f(t.pickColor, { color: c })}
                aria-pressed={accent.toLowerCase() === c.toLowerCase()}
                className="w-11 h-11 rounded-full ring-1 ring-line transition-transform duration-(--dur-fast) motion-reduce:transition-none active:scale-95 aria-pressed:ring-[3px] aria-pressed:ring-ink aria-pressed:ring-offset-2 aria-pressed:ring-offset-surface"
                style={{ background: c }}
              />
            ))}
            <label className="flex items-center gap-2 ms-1 text-sm text-muted cursor-pointer">
              {t.customColor}
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="w-11 h-11 rounded-full cursor-pointer" />
            </label>
          </div>
        </fieldset>
        <SaveRow label={t.save} state={state} />
      </form>
    </Section>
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
            <div key={z.governorate} className="flex items-center gap-3 py-2 border-b border-line">
              {/* The whole name is the tap target for the checkbox. */}
              <label className="flex items-center gap-3 flex-1 min-w-0 min-h-11 cursor-pointer">
                <input type="checkbox" name={`on:${z.governorate}`} defaultChecked={z.enabled} className="w-5 h-5 shrink-0 accent-bayo" />
                <span className="leading-snug">{gov}</span>
              </label>
              <label className="sr-only" htmlFor={`fee-${i}`}>{f(t.feeFor, { gov })}</label>
              <input
                id={`fee-${i}`}
                name={`fee:${z.governorate}`}
                defaultValue={z.fee}
                inputMode="numeric"
                dir="ltr"
                className="input min-h-11 py-1 w-28 shrink-0 text-center tabular-nums"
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
