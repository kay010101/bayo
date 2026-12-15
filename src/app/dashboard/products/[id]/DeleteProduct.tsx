"use client";

import { useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { deleteProduct } from "../../actions";
import { BTN_DANGER, Icon } from "../../_ui/kit";

/** Delete in two taps: the first one asks inline ("Delete X? Can't be undone"), the second one deletes. Owner only. */
export function DeleteProduct({ id, name }: { id: string; name: string }) {
  const { m } = useI18n();
  const t = m.dashboard.products;
  const x = m.dashboard.productsExtra;
  const [asking, setAsking] = useState(false);
  const noRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);

  // Focus follows the question: to "No" when it opens, back to the delete button when it closes.
  useEffect(() => {
    if (asking) {
      opened.current = true;
      noRef.current?.focus();
    } else if (opened.current) openerRef.current?.focus();
  }, [asking]);

  return (
    <form action={deleteProduct} className="mt-10 rounded-[20px] ring-1 ring-bad/25 bg-bad/5 p-4 flex flex-wrap items-center justify-between gap-3">
      <input type="hidden" name="id" value={id} />
      {asking ? (
        <>
          <p role="alert" className="text-sm font-semibold flex-1 min-w-[12rem]">
            {f(x.deleteAsk, { name })}
          </p>
          <div className="flex gap-2 max-sm:w-full">
            <button ref={noRef} type="button" onClick={() => setAsking(false)} className="btn btn-sm btn-quiet min-h-11 max-sm:flex-1">
              {x.deleteNo}
            </button>
            <SubmitButton className={`btn btn-sm min-h-11 max-sm:flex-1 ${BTN_DANGER}`}>
              <Icon name="trash" />
              {x.deleteYes}
            </SubmitButton>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm flex-1 min-w-[12rem]">{t.deleteNote}</p>
          <button
            ref={openerRef}
            type="button"
            onClick={() => setAsking(true)}
            className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11 text-bad"
          >
            <Icon name="trash" />
            {t.deleteButton}
          </button>
        </>
      )}
    </form>
  );
}
