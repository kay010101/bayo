"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { SW_SCOPE, SW_URL, useInstallPrompt } from "../PwaRegister";

type Env = {
  ios: boolean;
  android: boolean;
  standalone: boolean;
  /** Service worker + Push API + Notification API all present. */
  push: boolean;
};

const SERVER_ENV = "server";
const noop = () => () => {};

// One string snapshot so useSyncExternalStore gets a stable value.
function readEnv(): string {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const push = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  return [ios ? 1 : 0, /Android/i.test(ua) ? 1 : 0, standalone ? 1 : 0, push ? 1 : 0].join("");
}

const parseEnv = (s: string): Env | null =>
  s === SERVER_ENV ? null : { ios: s[0] === "1", android: s[1] === "1", standalone: s[2] === "1", push: s[3] === "1" };

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

async function registration() {
  // The layout registers it already; registering again is a no-op that also covers a slow first load.
  return (await navigator.serviceWorker.getRegistration(SW_SCOPE)) ?? navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE, updateViaCache: "none" });
}

async function api(method: "POST" | "DELETE", body: unknown) {
  const res = await fetch("/api/push/subscribe", {
    method,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.ok;
}

type Status = "loading" | "off" | "on" | "denied";
type Busy = "enable" | "test" | "disable" | "install" | null;

/**
 * Install the merchant app, and turn on new-order notifications for this device.
 * `titled={false}` when the page heading already says what it is (/dashboard/app).
 */
export function NotificationsCard({ publicKey, titled = true }: { publicKey: string | null; titled?: boolean }) {
  const { m } = useI18n();
  const t = m.merchant.push;
  const env = parseEnv(useSyncExternalStore(noop, readEnv, () => SERVER_ENV));
  const { prompt, installed: justInstalled, install } = useInstallPrompt();
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState<Busy>(null);
  const [result, setResult] = useState<{ ok?: string; error?: string } | null>(null);

  const canPush = !!publicKey && !!env?.push;

  // Where this device stands; a live subscription is re-sent so the server has it (it may have been cleaned up).
  useEffect(() => {
    if (!canPush || !publicKey) return;
    let alive = true;
    (async () => {
      let next: Status = "off";
      try {
        if (Notification.permission === "denied") next = "denied";
        else {
          const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
          const sub = await reg?.pushManager.getSubscription();
          if (sub && Notification.permission === "granted" && sameKey(sub.options.applicationServerKey, keyBytes(publicKey))) {
            next = "on";
            api("POST", { subscription: sub.toJSON() }).catch(() => {});
          }
        }
      } catch {
        next = "off";
      }
      if (alive) setStatus(next);
    })();
    return () => {
      alive = false;
    };
  }, [canPush, publicKey]);

  const run = async (which: Exclude<Busy, null>, action: () => Promise<{ ok?: string; error?: string } | null>) => {
    setBusy(which);
    setResult(null);
    let r: { ok?: string; error?: string } | null;
    try {
      r = await action();
    } catch {
      r = { error: t.failed };
    }
    setResult(r);
    setBusy(null);
  };

  const enable = () =>
    run("enable", async () => {
      if (!publicKey) return { error: t.unavailable };
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return permission === "denied" ? null : { error: t.failed };
      }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const key = keyBytes(publicKey);
      let sub = await reg.pushManager.getSubscription();
      // Keys changed on the server: the old subscription can't receive anything.
      if (sub && !sameKey(sub.options.applicationServerKey, key)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      if (!(await api("POST", { subscription: sub.toJSON() }))) return { error: t.failed };
      setStatus("on");
      return { ok: t.enabledNote };
    });

  const test = () =>
    run("test", async () => {
      const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) {
        setStatus("off");
        return { error: t.testFailed };
      }
      return (await api("POST", { test: true, endpoint: sub.endpoint })) ? { ok: t.testSent } : { error: t.testFailed };
    });

  const disable = () =>
    run("disable", async () => {
      const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await api("DELETE", { endpoint: sub.endpoint }).catch(() => false);
        await sub.unsubscribe().catch(() => {});
      }
      setStatus("off");
      return { ok: t.disabled };
    });

  const label = (which: Busy, text: string) => (busy === which ? m.common.loading : text);
  const installedHere = !!env?.standalone || justInstalled;

  // --- Install ---
  let installBody: React.ReactNode;
  if (!env) installBody = null;
  else if (installedHere) {
    installBody = (
      <p className="inline-flex items-center gap-1.5 font-semibold text-ok">
        <span aria-hidden className="size-2 rounded-full bg-ok" />
        {t.installed}
      </p>
    );
  } else {
    installBody = (
      <div className="grid gap-3">
        {prompt && (
          <button
            type="button"
            className="btn btn-primary max-sm:w-full justify-self-start"
            disabled={busy !== null}
            aria-busy={busy === "install"}
            onClick={() =>
              run("install", async () => {
                await install();
                return null;
              })
            }
          >
            {label("install", t.installButton)}
          </button>
        )}
        {/* Unknown device (desktop): show both ways. */}
        {(env.ios || !env.android) && <p className="text-sm">{t.installIphone}</p>}
        {(env.ios || !env.android) && <p className="text-sm text-muted">{t.iphoneNote}</p>}
        {!prompt && (env.android || !env.ios) && <p className="text-sm">{t.installAndroid}</p>}
      </div>
    );
  }

  // --- Notifications ---
  let pushBody: React.ReactNode;
  if (!publicKey) pushBody = <p className="text-sm text-muted">{t.unavailable}</p>;
  else if (!env) pushBody = <p className="text-sm text-muted">{m.common.loading}</p>;
  else if (env.ios && !env.standalone) pushBody = <p className="text-sm text-muted">{t.iosInstallFirst}</p>;
  else if (!env.push) pushBody = <p className="text-sm text-muted">{t.unsupported}</p>;
  else if (status === "loading") pushBody = <p className="text-sm text-muted">{m.common.loading}</p>;
  else if (status === "denied") pushBody = <p className="text-sm text-bad">{t.denied}</p>;
  else if (status === "on") {
    pushBody = (
      <div className="grid gap-4">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ok">
            <span aria-hidden className="size-2 rounded-full bg-ok" />
            {t.enabled}
          </span>
          <span className="text-sm text-muted">{t.enabledNote}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary max-sm:w-full" disabled={busy !== null} aria-busy={busy === "test"} onClick={test}>
            {label("test", t.test)}
          </button>
          <button type="button" className="btn btn-quiet max-sm:w-full" disabled={busy !== null} aria-busy={busy === "disable"} onClick={disable}>
            {label("disable", t.disable)}
          </button>
        </div>
      </div>
    );
  } else {
    pushBody = (
      <button type="button" className="btn btn-primary max-sm:w-full justify-self-start" disabled={busy !== null} aria-busy={busy === "enable"} onClick={enable}>
        {label("enable", t.enable)}
      </button>
    );
  }

  return (
    <section className="panel p-5 md:p-6" aria-label={titled ? undefined : t.title}>
      {titled && (
        <>
          <h2 className="text-lg md:text-xl font-semibold">{t.title}</h2>
          <p className="text-sm text-muted mt-1">{t.note}</p>
        </>
      )}
      <div className={`${titled ? "mt-5 " : ""}grid gap-6 md:grid-cols-2`}>
        <div className="grid gap-3 content-start">
          <h3 className="font-semibold">{t.installTitle}</h3>
          {installBody}
        </div>
        <div className="grid gap-3 content-start max-md:border-t max-md:border-line max-md:pt-6 md:border-s md:border-line md:ps-6">
          <h3 className="font-semibold">{t.notifyTitle}</h3>
          {pushBody}
          {result && (result.ok || result.error) && (
            <p role={result.error ? "alert" : "status"} className={`text-sm font-medium ${result.error ? "text-bad" : "text-ok"}`}>
              {result.error ?? result.ok}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
