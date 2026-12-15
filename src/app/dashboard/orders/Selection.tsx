"use client";

import { createContext, useContext, useEffect, useState, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { count, f, num } from "@/i18n/format";
import { bulkAssignCourier, bulkSetStatus } from "./actions";
import { STATUSES } from "./filters";
import { Spinner } from "@/components/FormBits";
import { Icon } from "../_ui/kit";

type Ctx = {
  selected: string[];
  toggle: (id: string, on: boolean) => void;
  set: (ids: string[]) => void;
  allIds: string[];
  newIds: string[];
  statuses: Record<string, string>;
};
const SelectionContext = createContext<Ctx | null>(null);

function useSelection() {
  const v = useContext(SelectionContext);
  if (!v) throw new Error("useSelection outside SelectionProvider");
  return v;
}

/** Holds the checked orders. Ids that left the list (filtered out, status changed) drop out by themselves. */
export function SelectionProvider({ ids, newIds, statuses = {}, children }: {
  ids: string[];
  newIds: string[];
  /** Current status of each listed order, so the bulk bar can say how many will really change. */
  statuses?: Record<string, string>;
  children: React.ReactNode;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const visible = new Set(ids);
  const selected = picked.filter((id) => visible.has(id));
  const value: Ctx = {
    selected,
    allIds: ids,
    newIds,
    statuses,
    toggle: (id, on) => setPicked((p) => (on ? [...p.filter((x) => x !== id), id] : p.filter((x) => x !== id))),
    set: setPicked,
  };
  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function SelectBox({ id, orderRef }: { id: string; orderRef: string }) {
  const { selected, toggle } = useSelection();
  const { m } = useI18n();
  return (
    // A 44px hit area around a normal-size checkbox.
    <label className="-m-2.5 p-2.5 grid place-items-center shrink-0 cursor-pointer">
      <input
        type="checkbox"
        className="w-5 h-5 accent-[var(--color-bayo-solid)]"
        checked={selected.includes(id)}
        onChange={(e) => toggle(id, e.target.checked)}
      />
      <span className="sr-only">{f(m.merchant.orderTools.select.label, { ref: orderRef })}</span>
    </label>
  );
}

/** "Select all new / all / clear" above the list. */
export function SelectionTools() {
  const { selected, set, allIds, newIds } = useSelection();
  const { m } = useI18n();
  const t = m.merchant.orderTools.select;
  const chip =
    "inline-flex items-center gap-1.5 rounded-full px-3.5 h-9 max-sm:h-11 text-sm font-medium text-muted hover:text-ink ring-1 ring-line hover:ring-field active:bg-chip transition-colors duration-(--dur-fast) disabled:opacity-50";
  return (
    <div role="group" aria-label={t.tools} className="flex flex-wrap items-center gap-2">
      {newIds.length > 0 && (
        <button type="button" className={chip} onClick={() => set(newIds)}>
          {t.allNew} <span className="tabular-nums">({newIds.length})</span>
        </button>
      )}
      <button type="button" className={chip} onClick={() => set(allIds)}>
        {t.all}
      </button>
      {selected.length > 0 && (
        <button type="button" className={chip} onClick={() => set([])}>
          {t.clear}
        </button>
      )}
    </div>
  );
}

/** Floats above the bottom nav while something is selected: print labels, change status. */
export function SelectionBar({ couriers = [] }: { couriers?: { id: string; name: string }[] }) {
  const { selected, set, statuses } = useSelection();
  const { m, locale } = useI18n();
  const t = m.merchant.orderTools.select;
  const tf = m.merchant.orderFlow;
  const tb = m.merchant.couriers.bulk;
  // No default: the merchant picks the target status on purpose.
  const [status, setStatus] = useState<string>("");
  const [courier, setCourier] = useState<string>("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const n = selected.length;
  // The "updated" note fades out after a few seconds.
  useEffect(() => {
    if (!msg?.ok) return;
    const t = setTimeout(() => setMsg(null), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  return (
    <>
      {/* Announced outside the bar, so the result is read even after the bar closes. */}
      <p role="status" className="sr-only">{msg?.ok ?? ""}</p>
      {n > 0 && (
        <div
          className="fixed inset-x-3 z-30 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 md:inset-x-auto md:start-[calc(250px+2.5rem)] md:w-[min(calc(100vw-250px-5rem),59rem)]
            rounded-[24px] bg-ink text-paper dark:bg-surface dark:text-ink shadow-float
            p-3 ps-4 flex flex-wrap items-center gap-2 motion-safe:animate-[bubble-in_var(--dur-base)_var(--ease-soft)]"
        >
          <span className="font-semibold tabular-nums me-auto">{f(t.count, { n: num(n, locale) })}</span>
          <a
            href={`/dashboard/orders/print?ids=${selected.join(",")}`}
            target="_blank"
            rel="noopener"
            className="btn btn-sm btn-primary max-sm:min-h-11"
          >
            <Icon name="printer" />
            {t.print}
          </a>
          <form
            className="flex items-center gap-2 max-sm:w-full"
            onSubmit={(e) => {
              e.preventDefault();
              if (!status) return;
              setMsg(null);
              // Same rule as the server: only open orders change; delivered and cancelled/fake ones are skipped.
              const open = (s: string | undefined) => s === "new" || s === "confirmed" || s === "shipped";
              const changing = selected.filter((id) => open(statuses[id]) && statuses[id] !== status).length;
              const skipping = selected.filter((id) => statuses[id] && !open(statuses[id]) && statuses[id] !== status).length;
              if (!changing) {
                setMsg({ error: tf.bulkNothing });
                return;
              }
              const label = m.common.orderStatus[status] ?? status;
              const ask = [
                f(count(changing, tf.bulkConfirm, locale), { status: label }),
                skipping ? count(skipping, tf.bulkConfirmSkip, locale) : "",
                tf.bulkConfirmAsk,
              ]
                .filter(Boolean)
                .join(" ");
              if (!window.confirm(ask)) return;
              start(async () => {
                const r = await bulkSetStatus(selected, status);
                setMsg(r);
                if ("ok" in r) {
                  set([]);
                  setStatus("");
                }
              });
            }}
          >
            <label htmlFor="bulk-status" className="sr-only">{t.bulkLabel}</label>
            <select
              id="bulk-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="input min-h-11 sm:min-h-10 py-1 flex-1 min-w-0 sm:w-auto text-ink"
              title={t.bulkLabel}
              required
            >
              <option value="" disabled>{tf.pickStatus}</option>
              {STATUSES.map((k) => (
                <option key={k} value={k}>{m.common.orderStatus[k]}</option>
              ))}
            </select>
            <button className="btn btn-sm btn-quiet shrink-0 max-sm:min-h-11" disabled={pending || !status} aria-busy={pending}>
              {pending && <Spinner className="w-4 h-4" />}
              {t.apply}
            </button>
          </form>
          {couriers.length > 0 && (
            <form
              className="flex items-center gap-2 max-sm:w-full"
              onSubmit={(e) => {
                e.preventDefault();
                if (!courier) return;
                setMsg(null);
                start(async () => {
                  const r = await bulkAssignCourier(selected, courier);
                  setMsg(r);
                  if ("ok" in r) set([]);
                });
              }}
            >
              <label htmlFor="bulk-courier" className="sr-only">{tb.label}</label>
              <select
                id="bulk-courier"
                value={courier}
                onChange={(e) => setCourier(e.target.value)}
                className="input min-h-11 sm:min-h-10 py-1 flex-1 min-w-0 sm:w-auto text-ink"
                title={tb.label}
                required
              >
                <option value="" disabled>{tb.pick}</option>
                {couriers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <button className="btn btn-sm btn-quiet shrink-0 max-sm:min-h-11" disabled={pending || !courier} aria-busy={pending}>
                {pending && <Spinner className="w-4 h-4" />}
                {tb.apply}
              </button>
            </form>
          )}
          {msg?.error && <p role="alert" className="basis-full text-sm font-medium">{msg.error}</p>}
        </div>
      )}
      {n === 0 && msg?.ok && (
        <p aria-hidden className="fixed inset-x-3 z-30 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 md:inset-x-auto md:start-[calc(250px+2.5rem)] rounded-full bg-ink text-paper dark:bg-surface dark:text-ink shadow-float px-5 py-3 text-sm font-medium flex items-center justify-center gap-2 motion-safe:animate-[bubble-in_var(--dur-base)_var(--ease-soft)]">
          <Icon name="check" />
          {msg.ok}
        </p>
      )}
    </>
  );
}
