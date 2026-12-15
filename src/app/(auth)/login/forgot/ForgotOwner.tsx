"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";
import { invalidCls, labelCls, phoneBlur, phoneInput } from "../../fields";

/**
 * The owner's way back in: a WhatsApp message to Bayo support with the store link and login number filled in,
 * so support can find the store and check the message comes from its number. Nothing is looked up here, so this
 * page never tells anyone whether a number or a store exists.
 */
export function ForgotOwner({ support }: { support: string }) {
  const { m } = useI18n();
  const t = m.auth.forgot;
  const [phone, setPhone] = useState("");
  const [slug, setSlug] = useState("");

  // Accept a pasted full link ("https://…/s/lamsa", "lamsa.bayo.iq") or just the name.
  const cleanSlug = slug
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^.*\/s\//, "")
    .replace(/\/.*$/, "")
    .replace(/[^a-z0-9.-]/g, "")
    .slice(0, 63);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const link = cleanSlug ? (cleanSlug.includes(".") ? cleanSlug : `${origin}/s/${cleanSlug}`) : "";
  const text = [
    t.messageIntro,
    link && f(t.messageLink, { link }),
    phone.trim() && f(t.messagePhone, { phone: phone.trim() }),
  ]
    .filter(Boolean)
    .join("\n");
  const href = `https://wa.me/${support}?text=${encodeURIComponent(text)}`;

  return (
    <div className="grid gap-4 border-t border-line pt-4">
      <div className="field">
        <label htmlFor="forgot-slug" className={labelCls}>{t.slug}</label>
        <input
          id="forgot-slug"
          className={`input ${invalidCls}`}
          dir="ltr"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="lamsa-store"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          aria-describedby="forgot-optional"
        />
      </div>
      <div className="field">
        <label htmlFor="forgot-phone" className={labelCls}>{t.phone}</label>
        <input
          id="forgot-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          className={`input ${invalidCls}`}
          dir="ltr"
          value={phone}
          onChange={(e) => {
            phoneInput(e);
            setPhone(e.currentTarget.value);
          }}
          onBlur={(e) => {
            phoneBlur(e);
            setPhone(e.currentTarget.value);
          }}
          placeholder="0770 123 4567"
          maxLength={30}
          aria-describedby="forgot-optional"
        />
        <small id="forgot-optional">{t.optional}</small>
      </div>
      <a
        href={href}
        target="_blank"
        rel="noopener"
        className="btn btn-primary w-full active:scale-[0.98] motion-reduce:active:scale-100"
      >
        <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5h16v11H9l-5 4z" />
        </svg>
        {t.send}
      </a>
    </div>
  );
}
