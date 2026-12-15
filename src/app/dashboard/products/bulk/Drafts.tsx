"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";
import { deleteDraft, publishDraft, type DraftResult } from "./actions";
import { Spinner } from "@/components/FormBits";
import { PriceHint } from "../PriceInput";
import { H2, Icon, Notice } from "../../_ui/kit";

export type DraftRow = { id: string; image: string | null; name: string; price: number };

/**
 * Drafts from the bulk upload, finished inline: name, price, publish. Built for one thumb on a phone:
 * Enter in the name jumps to the price, Enter in the price publishes, and the next draft's name gets focus.
 */
export function Drafts({ drafts, created }: { drafts: DraftRow[]; created?: string }) {
  const { m, locale } = useI18n();
  const t = m.dashboard.bulk.drafts;
  // Hidden right away on publish/delete; the server refresh then drops them from `drafts` too.
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const [flash, setFlash] = useState(created ?? "");
  const nameInputs = useRef(new Map<string, HTMLInputElement>());
  const visible = drafts.filter((d) => !gone.has(d.id));

  function finished(id: string, publishedName?: string) {
    const i = visible.findIndex((d) => d.id === id);
    const next = visible[i + 1] ?? visible[i - 1];
    setGone((prev) => new Set(prev).add(id));
    setFlash(publishedName ? f(t.published, { name: publishedName }) : "");
    if (next) {
      const el = nameInputs.current.get(next.id);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  return (
    <section id="drafts" aria-labelledby="drafts-title" className="mt-8 scroll-mt-24">
      {/* The live region stays mounted so the message is announced; the strip only shows while there is one. */}
      <p role="status" aria-live="polite" className="sr-only">
        {flash}
      </p>
      {flash && (
        <Notice role="note" className="mb-3">
          <span aria-hidden>{flash}</span>
        </Notice>
      )}
      {visible.length > 0 && (
        <div className="panel p-5 md:p-6 ring-2 ring-tag/70">
          <h2 id="drafts-title" className={H2}>
            {f(t.title, { n: num(visible.length, locale) })}
          </h2>
          <p className="mt-1 text-sm text-muted">{t.help}</p>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {visible.map((d) => (
              <DraftCard
                key={d.id}
                draft={d}
                registerName={(el) => {
                  if (el) nameInputs.current.set(d.id, el);
                  else nameInputs.current.delete(d.id);
                }}
                onDone={finished}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function DraftCard({
  draft,
  registerName,
  onDone,
}: {
  draft: DraftRow;
  registerName: (el: HTMLInputElement | null) => void;
  onDone: (id: string, publishedName?: string) => void;
}) {
  const { m } = useI18n();
  const t = m.dashboard.bulk.drafts;
  const [state, setState] = useState<DraftResult>(undefined);
  const [pending, start] = useTransition();
  const [deleting, startDelete] = useTransition();
  const priceRef = useRef<HTMLInputElement>(null);
  const [priceRaw, setPriceRaw] = useState(draft.price > 0 ? String(draft.price) : "");
  const errId = `draft-err-${draft.id}`;
  const hintId = `draft-price-${draft.id}`;

  function publish(form: HTMLFormElement) {
    const fd = new FormData(form);
    const name = String(fd.get("name") ?? "").trim();
    start(async () => {
      try {
        const res = await publishDraft(fd);
        if (res?.ok) onDone(draft.id, name);
        else setState(res);
      } catch {
        setState({ error: t.failed });
      }
    });
  }

  function remove() {
    if (!window.confirm(t.confirmDelete)) return;
    const fd = new FormData();
    fd.append("id", draft.id);
    startDelete(async () => {
      try {
        await deleteDraft(fd);
        onDone(draft.id);
      } catch {
        setState({ error: t.failed });
      }
    });
  }

  const busy = pending || deleting;
  return (
    <li className="rounded-[20px] border border-line bg-surface p-4 flex gap-3 items-start">
      {draft.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/img/${draft.image}?w=160`} alt={t.photo} className="w-20 h-20 shrink-0 rounded-[12px] object-cover bg-chip" />
      ) : (
        <div className="w-20 h-20 shrink-0 rounded-[12px] bg-chip" aria-hidden />
      )}
      <form
        className="flex-1 min-w-0 grid gap-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          publish(e.currentTarget);
        }}
      >
        <input type="hidden" name="id" value={draft.id} />
        <input
          ref={registerName}
          name="name"
          className="input"
          defaultValue={draft.name}
          placeholder={t.name}
          aria-label={t.name}
          autoComplete="off"
          enterKeyHint="next"
          maxLength={120}
          aria-invalid={state?.field === "name" || undefined}
          aria-describedby={state?.error ? errId : undefined}
          onKeyDown={(e) => {
            // Enter moves on to the price while it is still empty; with a price it publishes like the button.
            if (e.key === "Enter" && !priceRef.current?.value.trim()) {
              e.preventDefault();
              priceRef.current?.focus();
            }
          }}
        />
        <div className="flex gap-2">
          <input
            ref={priceRef}
            name="price"
            className="input flex-1 min-w-0"
            inputMode="numeric"
            defaultValue={draft.price > 0 ? draft.price : ""}
            placeholder={t.price}
            aria-label={t.price}
            autoComplete="off"
            enterKeyHint="send"
            aria-invalid={state?.field === "price" || undefined}
            aria-describedby={[state?.error ? errId : "", priceRaw.trim() ? hintId : ""].filter(Boolean).join(" ") || undefined}
            onChange={(e) => setPriceRaw(e.target.value)}
          />
          <button type="submit" className="btn btn-primary shrink-0 min-h-12" disabled={busy} aria-busy={pending}>
            {pending && <Spinner className="w-4 h-4" />}
            {pending ? t.publishing : t.publish}
          </button>
        </div>
        {/* Live reading of the price ("= 65,000 د.ع", or "65 د.ع بس؟ …") with the same parser as the server. */}
        <PriceHint raw={priceRaw} id={hintId} className="text-sm -mt-1" />
        {state?.error && (
          <p id={errId} role="alert" className="text-sm font-medium text-bad">
            {state.error}
          </p>
        )}
        <div className="flex items-center justify-between gap-2 text-sm">
          <Link href={`/dashboard/products/${draft.id}`} className="inline-flex items-center min-h-11 font-medium text-bayo hover:underline underline-offset-4">
            {t.edit}
          </Link>
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="w-11 h-11 grid place-items-center rounded-full text-muted hover:text-bad hover:bg-bad/10 transition-colors duration-(--dur-fast) disabled:opacity-40"
            aria-label={t.delete}
            title={t.delete}
          >
            {deleting ? <Spinner /> : <Icon name="trash" />}
          </button>
        </div>
      </form>
    </li>
  );
}
