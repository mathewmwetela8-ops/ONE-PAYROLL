"use client";

import { useEffect, useState } from "react";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID;

/** Notices when a new version of OnePayroll has been deployed and offers a refresh. */
export function VersionWatch() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let stop = false;
    const check = async () => {
      if (stop || document.hidden) return;
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { build } = (await r.json()) as { build: string };
        if (build && BUILD && build !== BUILD) setStale(true);
      } catch {
        // Offline or mid-deploy: try again next time.
      }
    };
    const t = setInterval(check, 5 * 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  if (!stale) return null;
  return (
    <div role="status" className="no-print fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-forest px-4 py-3 text-sm text-white shadow-xl md:bottom-6">
      <span className="flex-1">A new version of OnePayroll is ready.</span>
      <button onClick={() => location.reload()} className="rounded-xl bg-sun px-3 py-1.5 font-extrabold text-forest">
        Refresh
      </button>
    </div>
  );
}
