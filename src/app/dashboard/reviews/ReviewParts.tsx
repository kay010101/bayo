"use client";

import { SubmitButton } from "@/components/FormBits";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { deleteReview } from "./actions";

/** Delete with a confirm step. */
export function DeleteReviewButton({ id, name }: { id: string; name: string }) {
  const { m } = useI18n();
  const t = m.dashboard.reviews;
  return (
    <form
      action={deleteReview}
      onSubmit={(e) => {
        if (!window.confirm(t.confirmRemove)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <SubmitButton className="btn btn-sm btn-quiet text-bad max-sm:min-h-11" pending={m.common.loading}>
        <span aria-hidden>{t.remove}</span>
        <span className="sr-only">{f(t.removeLabel, { name })}</span>
      </SubmitButton>
    </form>
  );
}
