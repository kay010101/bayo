"use client";

import { useState, useTransition } from "react";
import { CopyButton } from "@/components/CopyButton";
import { useI18n } from "@/i18n/client";
import { dateFmt, f } from "@/i18n/format";
import { Badge, H2, Icon, INNER, Notice, type Tone } from "../_ui/kit";
import { checkDomain, removeDomain, saveDomain, type DomainState } from "./domain-actions";

/** host: ASCII (punycode) as DNS stores it; hostShown: the same name as people write it (Arabic domains). */
export type DnsRecord = { type: "A" | "CNAME"; name: string; value: string; host: string; hostShown: string; required: boolean; apex: boolean };
type Status = "pending_dns" | "verifying" | "active" | "error";
export type DomainProps = {
  host: string | null;
  /** The host in Unicode ("مثال.com" for an Arabic domain); equal to host for ASCII ones. */
  hostShown: string | null;
  status: Status | null;
  /** stores.domain_error code (see domain-actions.ts). */
  error: string | null;
  checkedAt: string | null;
  records: DnsRecord[];
  pair: string | null;
  pairShown: string | null;
  apexTarget: string;
  /** The proxy serves the store on this host right now. */
  live: boolean;
};

const STATUS_TONE: Record<Status, Tone> = { pending_dns: "warn", verifying: "info", active: "good", error: "bad" };
type Busy = "save" | "check" | "remove" | null;

/** "Your own domain" (Pro): type it → add the DNS records shown → check → live. */
export function DomainForm(p: DomainProps) {
  const { m, locale } = useI18n();
  const t = m.merchant.domain;
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<Busy>(null);
  const [result, setResult] = useState<DomainState>(undefined);
  const [value, setValue] = useState("");

  const run = (which: Exclude<Busy, null>, action: () => Promise<DomainState>) => {
    setBusy(which);
    setResult(undefined);
    start(async () => {
      try {
        setResult(await action());
      } catch {
        setResult({ error: t.errors.failed });
      }
      setBusy(null);
    });
  };

  /** The stored problem, in words (shown until the next check replaces it with a fresh result). */
  const stored = (() => {
    if (!p.host || !p.error) return null;
    const [code, found = ""] = p.error.split("|");
    const vars = { host: p.hostShown ?? p.host, found };
    if (code === "dns_none") return { tone: "warn" as const, text: f(t.errors.none, vars) };
    if (code === "dns_wrong") return { tone: "bad" as const, text: f(t.errors.wrong, vars) };
    if (code === "dns_aaaa") return { tone: "bad" as const, text: f(t.errors.aaaa, vars) };
    if (code === "needs_admin") return { tone: "info" as const, text: t.results.waitingAdmin };
    if (code === "netlify_rejected") return { tone: "bad" as const, text: t.errors.rejected };
    if (code.startsWith("netlify_")) return { tone: "info" as const, text: t.errors.netlify };
    return null;
  })();

  const label = (which: Busy, idle: string, working: string) => (pending && busy === which ? working : idle);

  const checkButton = (text: string, primary: boolean) => (
    <button
      type="button"
      className={`btn ${primary ? "btn-primary" : "btn-quiet"} max-sm:w-full`}
      disabled={pending}
      aria-busy={pending && busy === "check"}
      onClick={() => run("check", checkDomain)}
    >
      {primary && <Icon name="refresh" />}
      {label("check", text, t.checking)}
    </button>
  );

  const removeButton = (
    <button
      type="button"
      className="btn btn-quiet max-sm:w-full"
      disabled={pending}
      aria-busy={pending && busy === "remove"}
      onClick={() => {
        if (window.confirm(t.removeConfirm)) run("remove", removeDomain);
      }}
    >
      <Icon name="trash" />
      {label("remove", t.remove, t.removing)}
    </button>
  );

  let body: React.ReactNode;
  if (!p.host) {
    body = (
      <form
        className="grid gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          run("save", () => saveDomain(value));
        }}
      >
        <label className="field">
          <span>{t.inputLabel}</span>
          <div className="flex gap-2 items-stretch max-sm:flex-col">
            <input
              name="domain"
              className="input flex-1 min-w-0"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t.placeholder}
              dir="ltr"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={!!result?.error || undefined}
              aria-describedby="dom-help"
            />
            <button type="submit" className="btn btn-primary shrink-0 max-sm:w-full" disabled={pending} aria-busy={pending && busy === "save"}>
              {label("save", t.connect, m.common.loading)}
            </button>
          </div>
          <small id="dom-help" className="text-sm text-muted">{t.inputHint}</small>
        </label>
        <p className="text-sm text-muted">{t.buyHint}</p>
      </form>
    );
  } else {
    const status: Status = p.status ?? "pending_dns";
    const hostShown = p.hostShown ?? p.host;
    const idn = hostShown !== p.host;
    // Everything the registrar's support needs, as plain text (for "send this to whoever sold you the domain").
    const instructions = [
      f(t.copyIntro, { host: idn ? `${hostShown} (${p.host})` : p.host }),
      "",
      ...p.records.flatMap((r) => [
        `${f(t.recordFor, { host: r.hostShown !== r.host ? `${r.hostShown} (${r.host})` : r.host })} (${r.required ? t.required : t.optional})`,
        `${t.type}: ${r.type}`,
        `${t.name}: ${r.name}`,
        `${t.value}: ${r.value}`,
        ...(r.apex ? [f(t.apexAlt, { target: p.apexTarget })] : []),
        "",
      ]),
      t.cloudflare,
    ].join("\n");
    const checked = p.checkedAt ? dateFmt(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(p.checkedAt)) : null;
    body = (
      <div className="grid gap-5">
        {/* Domain + status */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <bdi dir="auto" className="font-semibold text-base break-all">{hostShown}</bdi>
          <Badge tone={p.live ? "good" : STATUS_TONE[status]} dot={p.live}>
            {p.live ? t.status.active : t.status[status === "active" ? "verifying" : status]}
          </Badge>
          {checked && <span className="text-xs text-muted tabular-nums">{f(t.lastCheck, { time: checked })}</span>}
        </div>
        {/* An Arabic domain: DNS settings and registrars show it in its ASCII ("xn--") form. */}
        {idn && (
          <p className="-mt-3 text-xs text-muted">
            {t.asciiLabel} <bdi dir="ltr" className="font-mono break-all">{p.host}</bdi>
          </p>
        )}

        {p.live ? (
          <div className="grid gap-3">
            <p className="text-sm">{f(t.activeNote, { host: `\u2068${hostShown}\u2069` })}</p>
            <p className="text-sm text-muted">{t.tls}</p>
            {p.pair && p.error === "pair_missing" && <p className="text-sm text-muted">{f(t.pairMissing, { host: `\u2068${p.pairShown ?? p.pair}\u2069` })}</p>}
            <div className="flex flex-wrap gap-2">
              <a href={`https://${p.host}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary max-sm:w-full">
                <Icon name="external" />
                {t.open}
              </a>
              {checkButton(t.checkAgain, false)}
              {removeButton}
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <div>
              <h3 className="font-semibold">{t.stepsTitle}</h3>
              <p className="text-sm text-muted mt-1">{t.stepsNote}</p>
            </div>
            <ul className="grid gap-3">
              {p.records.map((r) => (
                <li key={`${r.type}-${r.host}`} className={`${INNER} p-4 grid gap-3`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold break-all">{f(t.recordFor, { host: `\u2068${r.hostShown}\u2069` })}</span>
                    <Badge tone={r.required ? "info" : "neutral"}>{r.required ? t.required : t.optional}</Badge>
                    {r.hostShown !== r.host && (
                      <span className="basis-full text-xs text-muted">
                        {t.asciiLabel} <bdi dir="ltr" className="font-mono break-all">{r.host}</bdi>
                      </span>
                    )}
                  </div>
                  <dl className="grid gap-2 sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:gap-x-6 text-sm">
                    <div className="grid gap-1 content-start">
                      <dt className="text-muted text-xs">{t.type}</dt>
                      <dd dir="ltr" className="font-mono font-semibold text-start">{r.type}</dd>
                    </div>
                    <div className="grid gap-1 content-start">
                      <dt className="text-muted text-xs">{t.name}</dt>
                      <dd className="flex items-center gap-2">
                        <code dir="ltr" className="font-mono font-semibold">{r.name}</code>
                        <CopyButton text={r.name} label={m.merchant.settings.copy} done={m.merchant.settings.copied} className="btn btn-sm btn-quiet min-h-9" />
                      </dd>
                    </div>
                    <div className="grid gap-1 content-start min-w-0">
                      <dt className="text-muted text-xs">{t.value}</dt>
                      <dd className="flex items-center gap-2 min-w-0">
                        <code dir="ltr" className="font-mono font-semibold break-all min-w-0">{r.value}</code>
                        <CopyButton text={r.value} label={m.merchant.settings.copy} done={m.merchant.settings.copied} className="btn btn-sm btn-quiet min-h-9 shrink-0" />
                      </dd>
                    </div>
                  </dl>
                  {r.apex && (
                    <p className="text-sm text-muted">
                      {f(t.apexAlt, { target: `\u2068${p.apexTarget}\u2069` })}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <CopyButton text={instructions} label={t.copyAll} done={t.copiedAll} className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11" />
              <span className="text-xs text-muted">{t.copyAllHint}</span>
            </div>
            <ul className="grid gap-1.5 text-sm text-muted list-disc ps-5">
              <li>{t.wait}</li>
              <li>{t.cloudflare}</li>
              <li>{t.tls}</li>
            </ul>
            <div className="flex flex-wrap gap-2">
              {checkButton(t.check, true)}
              {removeButton}
            </div>
          </div>
        )}
      </div>
    );
  }

  // A fresh result replaces the stored note (it says the same thing, newer).
  const note = result && (result.ok || result.error) ? null : stored;
  return (
    <section id="set-domain" aria-labelledby="set-domain-title" className="panel p-5 md:p-6 scroll-mt-32 lg:scroll-mt-24">
      <h2 id="set-domain-title" className={H2}>{t.title}</h2>
      <p className="text-sm text-muted mt-1">{t.note}</p>
      <div className="mt-5 grid gap-4">
        {body}
        {note && !p.live && (
          <Notice tone={note.tone} role={note.tone === "bad" ? "alert" : "status"}>
            {note.text}
          </Notice>
        )}
        {result && (result.ok || result.error) && (
          <Notice tone={result.error ? "bad" : "good"}>{result.error ?? result.ok}</Notice>
        )}
      </div>
    </section>
  );
}
