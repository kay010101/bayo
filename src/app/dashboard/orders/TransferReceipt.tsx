import type { Order } from "@/lib/db";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { setTransferPayment } from "./actions";
import { SubmitButton } from "@/components/FormBits";
import { Badge } from "../_ui/kit";

type O = Pick<Order, "id" | "ref" | "payment_method" | "payment_status" | "receipt_image_id">;
type Messages = Awaited<ReturnType<typeof getI18n>>["m"];

/** "Transfer, waiting for receipt" etc. for the payment line of a transfer order. */
export function transferStatus(o: O, m: Messages) {
  const s = m.merchant.transfer.statuses;
  return o.payment_status === "paid" ? s.paid : o.payment_status === "failed" ? s.rejected : o.receipt_image_id ? s.sent : s.waiting;
}

/**
 * Transfer orders on the orders list: the receipt thumbnail (opens full size, merchant-only route) and
 * confirm received (paid) / reject (failed, the order stays) / back to pending.
 */
export async function TransferReceipt({ o }: { o: O }) {
  const { m } = await getI18n();
  const t = m.merchant.transfer;
  const pending = o.payment_status === "pending";
  const tone = o.payment_status === "paid" ? "good" : o.payment_status === "failed" ? "bad" : o.receipt_image_id ? "warn" : "neutral";
  const src = `/dashboard/orders/receipt/${o.id}?v=${o.receipt_image_id ?? ""}`;
  const decide = (to: "paid" | "failed" | "pending", label: string, cls: string) => (
    <form action={setTransferPayment}>
      <input type="hidden" name="id" value={o.id} />
      <input type="hidden" name="to" value={to} />
      <SubmitButton className={`btn btn-sm max-sm:min-h-11 w-full ${cls}`}>{label}</SubmitButton>
    </form>
  );

  return (
    <section
      aria-label={t.receipt}
      className={`mt-4 flex flex-wrap items-center gap-4 rounded-[20px] ring-1 p-4 ${
        pending && o.receipt_image_id ? "ring-bayo/40 bg-chip" : "ring-line"
      }`}
    >
      {o.receipt_image_id && (
        <a
          href={src}
          target="_blank"
          rel="noopener"
          title={t.receiptOpen}
          className="block shrink-0 w-20 h-24 rounded-[12px] overflow-hidden ring-1 ring-line bg-surface focus-visible:ring-2 focus-visible:ring-bayo"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={f(t.receiptAlt, { ref: o.ref })} loading="lazy" className="w-full h-full object-cover" />
          <span className="sr-only">{t.receiptOpen}</span>
        </a>
      )}
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold">{t.receipt}</p>
        <p className="mt-1">
          <Badge tone={tone}>{transferStatus(o, m)}</Badge>
        </p>
        {pending && !o.receipt_image_id && <p className="text-sm text-muted mt-1.5">{t.noReceipt}</p>}
      </div>
      <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
        {pending ? (
          <>
            {decide("paid", t.confirm, "btn-primary")}
            {decide("failed", t.reject, "btn-quiet text-bad")}
          </>
        ) : (
          <div className="col-span-2">{decide("pending", t.undo, "btn-quiet")}</div>
        )}
      </div>
    </section>
  );
}
