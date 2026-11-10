"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};
function fromReferrer() {
  try {
    const r = document.referrer ? new URL(document.referrer) : null;
    if (r && r.origin === location.origin && !r.pathname.startsWith("/app/help")) return r.pathname + r.search;
  } catch {}
  return "";
}

/** Which page they were on before opening Help, so support can see where the problem happened. */
export function PageUrlField() {
  const v = useSyncExternalStore(noop, fromReferrer, () => "");
  return <input type="hidden" name="pageUrl" value={v} />;
}
