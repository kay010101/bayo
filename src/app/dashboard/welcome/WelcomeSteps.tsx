"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton, keepFormValues } from "@/components/FormBits";
import { ImageUploader } from "@/components/ImageUploader";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import { GOVERNORATES } from "@/lib/iraq";
import { readableOn, THEMES, type ThemeKey } from "@/lib/store-design";
import { finishWelcome, saveFirstProduct, saveLook, type WelcomeState } from "./actions";
import { ACCENT_PRESETS, accentChecks, contrast, themeOf } from "../design/presets";
import { firstOf, useHiddenValue } from "../design/useHiddenValue";
import { PriceInput } from "../products/PriceInput";
import { CARD, H2, Icon, Notice, PageHeader } from "../_ui/kit";

export type WelcomeStore = {
  name: string;
  slug: string;
  logo: string | null;
  theme: ThemeKey;
  accent: string;
  /** The governorate picked before (Arabic key), or "". */
  city: string;
};

const STEPS = ["look", "product", "share"] as const;

/** Theme previews: all store themes, drawn like the design editor's. Colour presets are the editor's too. */
const noop = () => () => {};

function ErrorLine({ state }: { state: WelcomeState }) {
  if (!state?.error) return null;
  return (
    <p role="alert" className="text-sm font-medium text-bad">
      {state.error}
    </p>
  );
}

/** Primary action first on phones (full width, under the thumb); back and skip beside it from sm. */
function Actions({ primary, onBack, onSkip }: { primary: React.ReactNode; onBack?: () => void; onSkip?: () => void }) {
  const { m } = useI18n();
  const t = m.dashboard.welcome;
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center border-t border-line pt-5">
      <div className="flex gap-2">
        {onBack && (
          <button type="button" onClick={onBack} className="btn btn-quiet flex-1 sm:flex-none min-h-12">
            {t.back}
          </button>
        )}
        {onSkip && (
          <button type="button" onClick={onSkip} className="btn btn-quiet text-muted flex-1 sm:flex-none min-h-12">
            {t.skip}
          </button>
        )}
      </div>
      <div className="sm:ms-auto">{primary}</div>
    </div>
  );
}

function LookStep({ store, onDone, onSkip }: { store: WelcomeStore; onDone: () => void; onSkip: () => void }) {
  const { m } = useI18n();
  const t = m.dashboard.welcome;
  const x = m.dashboard.welcomeExtra;
  const d = m.merchant.design;
  const [theme, setTheme] = useState<WelcomeStore["theme"]>(store.theme);
  const [accent, setAccent] = useState(store.accent);
  const [state, action] = useActionState<WelcomeState, FormData>(async (prev, fd) => {
    const r = await saveLook(prev, fd);
    if (r?.ok) onDone();
    return r;
  }, undefined);
  const th = themeOf(theme);
  // The preview follows the uploader: a logo uploaded a second ago shows right away.
  const formRef = useRef<HTMLFormElement>(null);
  const logo = firstOf(useHiddenValue(formRef, "logo", store.logo ?? ""));
  // Same readability checks as the design editor (e.g. black buttons on the dark themes), plus lighter presets to try.
  const checks = accentChecks(accent, theme);
  const hints = [checks.weakText && d.accent.weakText, checks.blend && d.accent.blend].filter((h): h is string => !!h);
  const better = checks.blend
    ? ACCENT_PRESETS.filter((p) => {
        const c = accentChecks(p.hex, theme);
        return !c.blend && !c.weakText && contrast(p.hex, th.bg) >= 3;
      })
        .sort((a, b) => contrast(b.hex, th.bg) - contrast(a.hex, th.bg))
        .slice(0, 3)
    : [];

  return (
    <form ref={formRef} action={action} onReset={keepFormValues} className="grid gap-6">
      {/* Where the store is: its own governorate gets the cheapest delivery fee (only while fees are untouched). */}
      <label className="field">
        <span>{x.city}</span>
        <select name="city" defaultValue={store.city} className="input">
          <option value="">{x.cityNone}</option>
          {GOVERNORATES.map((g) => (
            <option key={g} value={g}>
              {m.common.governorates[g] ?? g}
            </option>
          ))}
        </select>
        <small>{x.cityHelp}</small>
      </label>

      <ImageUploader name="logo" kind="logo" max={1} initial={store.logo ? [store.logo] : []} label={t.look.logo} />

      <fieldset>
        <legend className="font-medium mb-3">{t.look.theme}</legend>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {THEMES.map((x) => (
            <label key={x.key} className="cursor-pointer">
              <input
                type="radio"
                name="theme"
                value={x.key}
                checked={theme === x.key}
                onChange={() => setTheme(x.key)}
                className="sr-only peer"
              />
              <div
                className="rounded-[20px] p-2.5 ring-1 ring-line transition-shadow duration-(--dur-fast) peer-checked:ring-2 peer-checked:ring-bayo peer-focus-visible:ring-2 peer-focus-visible:ring-bayo"
                style={{ background: x.bg }}
                aria-hidden
              >
                <div className="grid grid-cols-2 gap-1.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="aspect-square" style={{ background: x.card, borderRadius: x.r }} />
                  ))}
                </div>
                <div className="mt-2 h-5" style={{ background: accent, borderRadius: x.r + 4 }} />
              </div>
              <span className="block mt-2 text-center font-medium leading-snug text-sm sm:text-base">{d.themes[x.key].name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-medium mb-3">{t.look.accent}</legend>
        <input type="hidden" name="accent" value={accent} />
        <div className="flex flex-wrap items-center gap-2">
          {ACCENT_PRESETS.map(({ key, hex: c }) => (
            <button
              key={c}
              type="button"
              onClick={() => setAccent(c)}
              aria-label={d.accent.colors[key]}
              title={d.accent.colors[key]}
              aria-pressed={accent.toLowerCase() === c.toLowerCase()}
              className="w-11 h-11 rounded-full ring-1 ring-line transition-transform duration-(--dur-fast) motion-reduce:transition-none active:scale-95 aria-pressed:ring-[3px] aria-pressed:ring-ink aria-pressed:ring-offset-2 aria-pressed:ring-offset-surface"
              style={{ background: c }}
            />
          ))}
          <label className="flex items-center gap-2 ms-1 text-sm text-muted cursor-pointer">
            {d.accent.custom}
            <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="w-11 h-11 rounded-full cursor-pointer" />
          </label>
        </div>
        {hints.length > 0 && (
          <div className="mt-3 grid gap-2">
            {hints.map((h) => (
              <Notice key={h} tone="warn">
                {h}
              </Notice>
            ))}
            {better.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">{x.lighter}</span>
                {better.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setAccent(p.hex)}
                    className="btn btn-sm btn-quiet min-h-11 sm:min-h-10 gap-2"
                  >
                    <span aria-hidden className="w-4 h-4 rounded-full ring-1 ring-line" style={{ background: p.hex }} />
                    {d.accent.colors[p.key]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </fieldset>

      {/* Live preview in the store's own fixed colours (it shows the store, not the dashboard, so it does not follow dark mode). */}
      <figure>
        <figcaption className="text-sm text-muted mb-2">{t.look.preview}</figcaption>
        <div aria-hidden className="rounded-[20px] ring-1 ring-line p-3 max-w-xs shadow-soft" style={{ background: th.bg, color: th.fg }}>
          <div className="flex items-center gap-2">
            <span
              className="w-8 h-8 rounded-full grid place-items-center text-sm font-bold overflow-hidden shrink-0"
              style={{ background: accent, color: readableOn(accent) }}
            >
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/img/${logo}`} alt="" className="w-full h-full object-contain bg-white" />
              ) : (
                store.name.trim().charAt(0)
              )}
            </span>
            <span className="font-semibold truncate">{store.name}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[0, 1].map((i) => (
              <div key={i} className="aspect-[4/5]" style={{ background: th.card, borderRadius: th.r }} />
            ))}
          </div>
          <div
            className="mt-3 h-10 grid place-items-center text-sm font-semibold"
            style={{ background: accent, color: readableOn(accent), borderRadius: th.r + 8 }}
          >
            {t.look.order}
          </div>
        </div>
      </figure>

      <ErrorLine state={state} />
      <Actions
        onSkip={onSkip}
        primary={
          <SubmitButton pending={t.saving} className="btn btn-primary w-full sm:w-auto min-h-12">
            {t.look.save}
          </SubmitButton>
        }
      />
    </form>
  );
}

function ProductStep({
  hasProducts,
  added,
  onDone,
  onBack,
  onSkip,
}: {
  hasProducts: boolean;
  added: string | null;
  onDone: (name: string) => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const { m } = useI18n();
  const t = m.dashboard.welcome;
  const [state, action] = useActionState<WelcomeState, FormData>(async (prev, fd) => {
    const r = await saveFirstProduct(prev, fd);
    if (r?.ok) onDone(r.name ?? "");
    return r;
  }, undefined);
  const bad = (field: string) => (state?.field === field ? true : undefined);

  return (
    <form action={action} onReset={keepFormValues} className="grid gap-5">
      {added ? (
        <p role="status" className="rounded-[20px] bg-[#e3f4ec] text-[#17603f] dark:bg-[#123325] dark:text-[#8fe0b6] font-medium px-4 py-3 text-sm">
          {f(t.product.added, { name: added })}
        </p>
      ) : (
        hasProducts && <p className="rounded-[20px] bg-chip px-4 py-3 text-sm">{t.product.has}</p>
      )}
      <label className="field">
        <span>{t.product.name}</span>
        <input name="name" className="input" maxLength={120} placeholder={t.product.namePlaceholder} required aria-invalid={bad("name")} />
      </label>
      <label className="field">
        <span>{t.product.price}</span>
        <PriceInput name="price" className="input" placeholder="25000" required aria-invalid={bad("price")} />
      </label>
      <ImageUploader name="images" max={1} label={t.product.photo} />
      <ErrorLine state={state} />
      <Actions
        onBack={onBack}
        onSkip={onSkip}
        primary={
          <SubmitButton pending={t.saving} className="btn btn-primary w-full sm:w-auto min-h-12">
            {t.product.save}
          </SubmitButton>
        }
      />
    </form>
  );
}

function ShareStep({ link, empty, onBack, onAddProduct }: { link: string; empty: boolean; onBack: () => void; onAddProduct: () => void }) {
  const { m } = useI18n();
  const t = m.dashboard.welcome.share;
  // APP_URL may be unset in development: then the link is relative and the browser's own origin goes in front.
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const full = link.startsWith("/") ? `${origin}${link}` : link;

  return (
    <div className="grid gap-5">
      {empty && (
        <Notice tone="warn">
          <p className="flex-1 min-w-[12rem]">{t.empty}</p>
          <button type="button" onClick={onAddProduct} className="btn btn-sm btn-primary max-sm:w-full max-sm:min-h-11">
            {t.emptyCta}
          </button>
        </Notice>
      )}

      <section className="rounded-[20px] bg-paper/70 p-4 grid gap-3">
        <h3 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>
          {t.link}
        </h3>
        <p className="display text-lg font-semibold [overflow-wrap:anywhere] rtl:text-right" dir="ltr">
          {full.replace(/^https?:\/\//, "")}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <CopyButton text={full} label={t.copyLink} done={t.copied} className="btn btn-sm btn-primary min-h-11" />
          <a
            href="https://www.instagram.com/accounts/edit/"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm btn-quiet min-h-11"
          >
            {t.openInstagram}
            <Icon name="external" className="w-4 h-4 text-muted" flip />
          </a>
        </div>
        <p className="text-sm text-muted">{t.how}</p>
      </section>

      <section className="rounded-[20px] bg-paper/70 p-4 grid gap-3">
        <h3 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>
          {t.bioTitle}
        </h3>
        <p className="font-medium leading-relaxed">{t.bio}</p>
        <div>
          <CopyButton text={t.bio} label={t.copyBio} done={t.copied} className="btn btn-sm btn-quiet min-h-11 max-sm:w-full" />
        </div>
      </section>

      <form action={finishWelcome}>
        <Actions
          onBack={onBack}
          primary={
            <SubmitButton pending={m.dashboard.welcome.saving} className="btn btn-primary w-full sm:w-auto min-h-12">
              {t.finish}
            </SubmitButton>
          }
        />
      </form>
    </div>
  );
}

export function WelcomeSteps({
  store,
  link,
  productCount,
  initialStep,
}: {
  store: WelcomeStore;
  link: string;
  productCount: number;
  initialStep: number;
}) {
  const { m, locale } = useI18n();
  const t = m.dashboard.welcome;
  const [step, setStep] = useState(initialStep);
  const [added, setAdded] = useState<string | null>(null);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // After a step change, move focus to the new step's heading so screen readers and keyboards follow along.
  useEffect(() => {
    if (!moved.current) return;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step]);

  function go(n: number) {
    moved.current = true;
    setStep(n);
    // Keep the place on reload without a navigation.
    const url = new URL(window.location.href);
    url.searchParams.set("step", String(n + 1));
    window.history.replaceState(null, "", url);
  }
  const complete = (i: number) => setDone((d) => ({ ...d, [i]: true }));

  const key = STEPS[step];
  const stepTitle = t[key].title;
  const stepBody = t[key].body;

  return (
    <div className="max-w-2xl grid gap-6">
      <PageHeader
        title={f(t.title, { name: store.name })}
        sub={t.sub}
        actions={
          <Link href="/dashboard" className="btn btn-sm btn-quiet shrink-0 min-h-11">
            {t.later}
          </Link>
        }
      />

      {/* Progress: tappable so any step can be reached directly; nothing is locked. */}
      <nav aria-label={t.stepsLabel}>
        <p className="text-sm text-muted tabular-nums mb-2">{f(t.progress, { n: num(step + 1, locale), total: num(STEPS.length, locale) })}</p>
        <ol className="grid grid-cols-3 gap-2">
          {STEPS.map((s, i) => {
            const isDone = done[i] || (s === "product" && (productCount > 0 || !!added));
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={i === step ? "step" : undefined}
                  className="w-full text-start group rounded-[12px]"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-colors duration-(--dur-base) motion-reduce:transition-none ${i === step ? "bg-bayo" : isDone || i < step ? "bg-bayo/45" : "bg-line"}`}
                    aria-hidden
                  />
                  <span className={`mt-2 flex items-center gap-1.5 text-sm leading-snug min-h-9 ${i === step ? "font-semibold" : "text-muted group-hover:text-ink"}`}>
                    {isDone && (
                      <Icon name="check" className="w-4 h-4 text-ok" />
                    )}
                    {t.steps[s]}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className={CARD} aria-labelledby="welcome-step">
        <h2 id="welcome-step" ref={headingRef} tabIndex={-1} className={`${H2} outline-none scroll-mt-24`}>
          {stepTitle}
        </h2>
        <p className="mt-1 text-sm text-muted">{stepBody}</p>
        <div className="mt-6">
          {key === "look" && (
            <LookStep
              store={store}
              onDone={() => {
                complete(0);
                go(1);
              }}
              onSkip={() => go(1)}
            />
          )}
          {key === "product" && (
            <ProductStep
              hasProducts={productCount > 0}
              added={added}
              onDone={(name) => {
                setAdded(name);
                complete(1);
                go(2);
              }}
              onBack={() => go(0)}
              onSkip={() => go(2)}
            />
          )}
          {key === "share" && (
            <ShareStep link={link} empty={productCount === 0 && !added} onBack={() => go(1)} onAddProduct={() => go(1)} />
          )}
        </div>
      </section>
    </div>
  );
}
