"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { prepareImage } from "@/components/ImageUploader";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { imgUrl } from "@/lib/img";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { CameraIcon, CheckIcon } from "../../_ui/icons";
import { findPlaced, readPlacedRaw } from "../../_ui/orderMemory";

const noop = () => () => {};
const BODY_MAX = 500;
const STAR = "M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z";

type Item = { id: string; name: string; image: string | null };

const IMAGE_TYPE = /^image\/(jpeg|png|webp|gif|heic|heif)$/i;
const IMAGE_NAME = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
/** By type, or by name when the browser gives no type (some Android pickers). */
const looksLikeImage = (file: File) => IMAGE_TYPE.test(file.type) || (!file.type && IMAGE_NAME.test(file.name));
/** The browser can actually draw it (catches a renamed file or a HEIC photo on a browser without HEIC). */
function canShow(url: string) {
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

/**
 * "Rate your order", shown on delivered orders: one small form per product (stars first, then optional text and photo).
 * Ownership is proven like the transfer receipt: the browser that placed the order sends the phone from its own
 * order memory (and prefills the first name); anyone else types the phone the order was placed with.
 * Reviews go to the merchant first; nothing shows in the store until they publish it.
 */
export function RateOrder({ slug, orderRef, items, reviewed }: { slug: string; orderRef: string; items: Item[]; reviewed: string[] }) {
  const { m, dir } = useI18n();
  const t = m.store.reviews;
  const raw = useSyncExternalStore(noop, readPlacedRaw, () => null);
  const mine = findPlaced(raw, slug, orderRef);
  const knownPhone = mine?.phone ?? "";
  const [phone, setPhone] = useState("");
  const [phoneErr, setPhoneErr] = useState("");
  // The name comes from this browser's order memory until the customer edits it.
  const [typedName, setTypedName] = useState<string | null>(null);
  const name = typedName ?? (mine?.name ?? "").trim().split(/\s+/)[0] ?? "";

  return (
    <section className="sf-card mt-6 p-5 text-start" aria-labelledby="rate-title">
      <h2 id="rate-title" className="sf-display text-lg font-bold">{t.title}</h2>
      <p className="sf-muted mt-1 text-sm text-pretty">{t.intro}</p>

      <div className="mt-4 grid gap-3">
        {!knownPhone && (
          <label className="grid gap-1.5">
            <span className="sf-label">{t.phone}</span>
            <input
              id="review-phone"
              className={`sf-input ${dir === "rtl" ? "text-end" : ""}`}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              maxLength={20}
              placeholder={m.store.cart.phonePlaceholder}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setPhoneErr("");
              }}
              aria-invalid={phoneErr ? true : undefined}
              aria-describedby={phoneErr ? "review-phone-err" : "review-phone-hint"}
            />
            {phoneErr ? (
              <span id="review-phone-err" className="sf-bad text-sm">{phoneErr}</span>
            ) : (
              <span id="review-phone-hint" className="sf-muted text-sm">{t.phoneHint}</span>
            )}
          </label>
        )}
        <label className="grid gap-1.5">
          <span className="sf-label">{t.name}</span>
          <input
            className="sf-input"
            type="text"
            autoComplete="given-name"
            dir="auto"
            maxLength={40}
            placeholder={t.namePlaceholder}
            value={name}
            onChange={(e) => setTypedName(e.target.value)}
          />
        </label>
      </div>

      <ul className="mt-5 grid gap-4">
        {items.map((it) => (
          <li key={it.id} className="border-t sf-line pt-4">
            <ProductReview
              slug={slug}
              orderRef={orderRef}
              item={it}
              alreadyDone={reviewed.includes(it.id)}
              author={name}
              phone={knownPhone || phone}
              askPhone={!knownPhone}
              onPhoneError={(msg) => {
                setPhoneErr(msg);
                document.getElementById("review-phone")?.focus();
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProductReview({
  slug,
  orderRef,
  item,
  alreadyDone,
  author,
  phone,
  askPhone,
  onPhoneError,
}: {
  slug: string;
  orderRef: string;
  item: Item;
  alreadyDone: boolean;
  author: string;
  phone: string;
  askPhone: boolean;
  onPhoneError: (msg: string) => void;
}) {
  const { m, locale } = useI18n();
  const t = m.store.reviews;
  const uid = useId();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [phase, setPhase] = useState<"preparing" | "sending" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"thanks" | "already" | null>(alreadyDone ? "already" : null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Free the preview's memory when it changes or the block goes away.
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const thumb = imgUrl(item.image, 160);
  const head = (
    <div className="flex items-center gap-3">
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" width={48} height={60} className="w-12 h-15 shrink-0 object-cover" style={{ borderRadius: "min(var(--sf-radius), 10px)" }} />
      ) : null}
      <p className="font-semibold leading-snug line-clamp-2">{item.name}</p>
    </div>
  );

  if (done) {
    return (
      <div>
        {head}
        <p role="status" className="mt-3 font-medium flex items-center gap-2">
          <CheckIcon className="sf-tick w-[18px] h-[18px]" />
          {done === "thanks" ? t.thanks : t.done}
        </p>
      </div>
    );
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    // A PDF or any other non-image is refused at once, with a clear message (no broken preview, no failed submit).
    if (!looksLikeImage(file)) {
      setError(m.store.orderPage.notImage);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setPhase("preparing");
    try {
      const ready = await prepareImage(file);
      const url = URL.createObjectURL(ready);
      if (!(await canShow(url))) {
        URL.revokeObjectURL(url);
        setError(t.errors.unreadable);
      } else {
        setPhoto(ready);
        setPreview(url);
      }
    } catch {
      setError(t.errors.unreadable);
    }
    setPhase(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!rating) {
      setError(t.errors.rating);
      return;
    }
    if ([...body].length > BODY_MAX) {
      setError(t.errors.tooLong);
      return;
    }
    if (!normalizeIraqiPhone(phone)) {
      onPhoneError(m.store.api.phone);
      if (!askPhone) setError(m.store.api.phone);
      return;
    }
    setPhase("sending");
    try {
      const fd = new FormData();
      fd.append("ref", orderRef);
      fd.append("phone", phone);
      fd.append("productId", item.id);
      fd.append("rating", String(rating));
      fd.append("body", body);
      fd.append("author", author);
      fd.append("locale", locale);
      if (photo) fd.append("photo", photo);
      const res = await fetch(`/api/s/${slug}/review`, { method: "POST", body: fd });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) setDone("thanks");
      else if (out.already) setDone("already");
      else if (out.field === "phone" && askPhone) onPhoneError(out.error ?? t.errors.phone);
      else setError(out.error ?? t.errors.failed);
    } catch {
      setError(t.errors.failed);
    }
    setPhase(null);
  }

  const shown = hover || rating;
  const len = [...body].length;

  return (
    <form onSubmit={submit} noValidate aria-busy={!!phase}>
      {head}
      <fieldset className="mt-3">
        <legend className="sr-only">{f(t.ratingLegend, { product: item.name })}</legend>
        {/* Real radios: arrow keys move between stars, screen readers hear "4 of 5, Good". */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className="relative grid place-items-center w-12 h-12 cursor-pointer rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px]"
                style={{ outlineColor: "var(--sf-fg)" }}
                onMouseEnter={() => setHover(n)}
              >
                <input
                  type="radio"
                  name={`${uid}-rating`}
                  value={n}
                  checked={rating === n}
                  onChange={() => {
                    setRating(n);
                    setError("");
                  }}
                  aria-label={f(t.starOption, { n, label: t.starLabels[n - 1] })}
                  className="absolute inset-0 m-0 opacity-0 cursor-pointer"
                />
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden
                  className="w-8 h-8 pointer-events-none"
                  fill={shown >= n ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                >
                  <path d={STAR} />
                </svg>
              </label>
            ))}
          </div>
          {shown > 0 && (
            <span className="font-medium" aria-hidden>
              {t.starLabels[shown - 1]}
            </span>
          )}
        </div>
      </fieldset>

      {rating > 0 && (
        <div className="mt-3 grid gap-3">
          <label className="grid gap-1.5">
            <span className="sf-label">{t.body}</span>
            <textarea
              className="sf-input min-h-24 resize-y"
              dir="auto"
              rows={3}
              maxLength={BODY_MAX + 50}
              placeholder={t.bodyPlaceholder}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              aria-invalid={len > BODY_MAX ? true : undefined}
              aria-describedby={`${uid}-count`}
            />
            <span id={`${uid}-count`} className={`text-sm ${len > BODY_MAX ? "sf-bad" : "sf-muted"}`}>
              {f(t.counter, { n: len })}
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt={t.photoAlt} className="w-16 h-16 object-cover shrink-0" style={{ borderRadius: "min(var(--sf-radius), 10px)" }} />
            )}
            <label
              className={`sf-btn sf-btn-outline min-h-11 px-4 text-sm cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${phase ? "opacity-60 pointer-events-none" : ""}`}
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif" /* iPhone converts HEIC to JPEG when HEIC is not listed */
                className="sr-only"
                disabled={!!phase}
                onChange={(e) => onPhoto(e.target.files?.[0])}
              />
              <CameraIcon className="w-[18px] h-[18px]" />
              {phase === "preparing" ? t.preparing : photo ? t.photoChange : t.photo}
            </label>
            {photo && !phase && (
              <button
                type="button"
                className="sf-muted sf-link min-h-11 px-2 text-sm"
                onClick={() => {
                  setPhoto(null);
                  setPreview(null);
                }}
              >
                {t.photoRemove}
              </button>
            )}
          </div>

          <button type="submit" className="sf-btn w-full" disabled={!!phase}>
            {phase === "sending" && <span className="sf-spin" aria-hidden />}
            {phase === "sending" ? t.sending : t.submit}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="sf-bad mt-2 text-sm font-medium">
          {error}
        </p>
      )}
    </form>
  );
}
