"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { buttonClass, cx } from "./ui";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Registers the service worker once, so OnePayroll can be installed and opens offline-friendly. */
export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

const noop = () => () => {};
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

function useInstall() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);
  // On the server we don't know, so assume installed and show nothing until the browser says otherwise.
  const standalone = useSyncExternalStore(noop, isStandalone, () => true);
  const ios = useSyncExternalStore(noop, isIos, () => false);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    const done = () => setJustInstalled(true);
    addEventListener("beforeinstallprompt", on);
    addEventListener("appinstalled", done);
    return () => {
      removeEventListener("beforeinstallprompt", on);
      removeEventListener("appinstalled", done);
    };
  }, []);
  return { evt, installed: standalone || justInstalled, ios };
}

/** "Install app" for phones and computers. On iPhone it explains Share → Add to Home Screen. */
export function InstallCard({ className }: { className?: string }) {
  const { evt, installed, ios } = useInstall();
  const [help, setHelp] = useState(false);
  if (installed) return null;
  return (
    <section className={cx("glass rise flex flex-wrap items-center gap-3 rounded-3xl p-4", className)} data-testid="install-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon-192.png" alt="" className="h-12 w-12 rounded-2xl" />
      <div className="min-w-0 flex-1">
        <p className="font-bold">Put OnePayroll on your phone or computer</p>
        <p className="text-xs text-muted">Opens like an app, full screen, from your home screen or desktop. Nothing to download from a store.</p>
        {help && (
          <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs">
            {ios ? (
              <>
                <li>Open this page in Safari.</li>
                <li>Tap the Share button (square with an arrow).</li>
                <li>Tap “Add to Home Screen”, then “Add”.</li>
              </>
            ) : (
              <>
                <li>Android (Chrome): tap ⋮ then “Install app” or “Add to Home screen”.</li>
                <li>Computer (Chrome or Edge): click the install icon at the right of the address bar.</li>
              </>
            )}
          </ol>
        )}
      </div>
      <button
        type="button"
        className={buttonClass("sun", "min-h-10 px-4 text-sm")}
        onClick={async () => {
          if (evt) {
            await evt.prompt();
            await evt.userChoice.catch(() => null);
          } else setHelp((h) => !h);
        }}
      >
        {evt ? "Install app" : "How to install"}
      </button>
    </section>
  );
}
