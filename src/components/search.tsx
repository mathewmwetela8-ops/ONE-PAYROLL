"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rankPages, type SearchHit } from "../lib/search";

type Props = {
  role?: string;
  /** Looks up workers and pay runs. The web app asks the server; the test drive searches in the browser. */
  find?: (q: string, signal: AbortSignal) => Promise<SearchHit[]>;
  go?: (href: string) => void;
  /** Pages this copy of the app doesn't have (the test drive has no Help page). */
  hide?: string[];
};

const serverFind = async (q: string, signal: AbortSignal) => {
  const r = await fetch(`/app/search?q=${encodeURIComponent(q)}`, { signal, headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`Search failed (${r.status})`);
  return ((await r.json()) as { hits: SearchHit[] }).hits;
};

const GROUPS: { kind: SearchHit["kind"]; label: string }[] = [
  { kind: "worker", label: "Workers" },
  { kind: "run", label: "Pay runs" },
  { kind: "page", label: "Go to" },
];

const QUICK = ["Workers", "Run payroll", "Daily register", "Returns: PAYE, NAPSA, NHIMA", "Help and support"];

function Mark({ text, m }: { text: string; m: SearchHit["match"] }) {
  if (!m) return <>{text}</>;
  return (
    <>
      {text.slice(0, m[0])}
      <mark className="rounded bg-sun/60 px-0.5 text-forest">{text.slice(m[0], m[1])}</mark>
      {text.slice(m[1])}
    </>
  );
}

const GLYPH: Record<SearchHit["kind"], string> = {
  worker: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 4-6 8-6s8 2 8 6",
  run: "M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
  page: "M5 12h14M13 6l6 6-6 6",
};

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** The search bar in the top bar, and the search panel it opens. Shortcut: "/" or Ctrl+K. */
export function SearchBar({ role, find = serverFind, go, hide }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<{ q: string; hits: SearchHit[] }>({ q: "", hits: [] });
  const [error, setError] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const navigate = useCallback(
    (href: string) => {
      setOpen(false);
      setQ("");
      if (go) go(href);
      else window.location.assign(href);
    },
    [go],
  );

  // Open with "/" (when not typing somewhere) or Ctrl/Cmd+K.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  // Ask for workers as they type, a moment after the last key.
  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      find(term, ctl.signal)
        .then((hits) => {
          setRemote({ q: term, hits });
          setError(false);
        })
        .catch((e) => {
          if ((e as Error).name !== "AbortError") setError(true);
        });
    }, 90);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, find]);

  const term = q.trim();
  const hits = useMemo(() => {
    if (!term) return [];
    // Pages show straight away; workers and pay runs join as soon as they arrive.
    const fromServer = remote.q === term ? remote.hits : remote.hits.filter((h) => h.kind !== "page" && term.startsWith(remote.q) && remote.q);
    const pages = rankPages(term, { role, hide });
    return [...fromServer.filter((h) => h.kind !== "page"), ...pages];
  }, [term, remote, role, hide]);
  const quick = useMemo(
    () =>
      QUICK.map((t) => rankPages(t, { role, hide }, 1)[0])
        .filter(Boolean)
        .map((h) => ({ ...h, match: null })),
    [role, hide],
  );
  const shown = term ? hits : quick;
  const loading = !!term && remote.q !== term && !error;
  const current = Math.min(active, Math.max(shown.length - 1, 0));

  useEffect(() => {
    list.current?.querySelector(`[data-i="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % Math.max(shown.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + shown.length) % Math.max(shown.length, 1));
    } else if (e.key === "Enter" && shown[current]) {
      e.preventDefault();
      navigate(shown[current].href);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 items-center gap-2 rounded-xl bg-white/45 px-3 text-sm font-semibold text-forest/80 ring-1 ring-white/60 transition hover:bg-white/70 lg:w-56"
        aria-label="Search workers and pages"
        data-testid="search-open"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="hidden flex-1 text-left lg:inline">Search…</span>
        <kbd className="hidden rounded-md bg-white/80 px-1.5 text-xs font-bold text-forest/70 lg:inline">/</kbd>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-forest/40 px-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur-sm sm:pt-[12vh]"
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Search"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/5">
            <div className="flex items-center gap-2 border-b border-line px-4">
              <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                placeholder="Search a worker, pay run or page"
                className="h-14 min-w-0 flex-1 bg-transparent text-base text-forest outline-none placeholder:text-muted"
                role="combobox"
                aria-expanded="true"
                aria-controls="search-results"
                aria-activedescendant={shown[current] ? `sr-${current}` : undefined}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                data-testid="search-input"
              />
              {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-label="Searching" />}
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-xs font-bold text-muted hover:bg-mist">
                Esc
              </button>
            </div>
            <ul id="search-results" ref={list} role="listbox" className="max-h-[min(60vh,480px)] overflow-y-auto p-2" data-testid="search-results">
              {!term && <li className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-muted">Quick links</li>}
              {term
                ? GROUPS.map((g) => {
                    const items = shown.filter((h) => h.kind === g.kind);
                    if (!items.length) return null;
                    return (
                      <li key={g.kind} role="presentation">
                        <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-muted">{g.label}</p>
                        <ul role="presentation">
                          {items.map((h) => {
                            const i = shown.indexOf(h);
                            return <Row key={h.kind + h.id} h={h} i={i} on={i === current} onPick={navigate} onHover={setActive} />;
                          })}
                        </ul>
                      </li>
                    );
                  })
                : shown.map((h, n) => <Row key={h.id} h={h} i={n} on={n === current} onPick={navigate} onHover={setActive} />)}
              {term && !loading && !shown.length && (
                <li className="px-3 py-6 text-center text-sm text-muted">
                  {error ? "Search isn't reachable right now. Check your connection." : `Nothing matches “${term}”.`}
                </li>
              )}
            </ul>
            <p className="hidden border-t border-line px-4 py-2 text-xs text-muted sm:block">↑ ↓ to move · Enter to open · Esc to close</p>
          </div>
        </div>
      )}
    </>
  );
}

function Row({ h, i, on, onPick, onHover }: { h: SearchHit; i: number; on: boolean; onPick: (href: string) => void; onHover: (i: number) => void }) {
  return (
    <li
      id={`sr-${i}`}
      data-i={i}
      role="option"
      aria-selected={on}
      onMouseMove={() => !on && onHover(i)}
      onClick={() => onPick(h.href)}
      className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 ${on ? "bg-brand/15" : ""}`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${h.kind === "worker" ? "bg-sun text-forest" : "bg-mist text-forest"}`}
        aria-hidden
      >
        {h.kind === "worker" ? (
          initials(h.title)
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d={GLYPH[h.kind]} />
          </svg>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold text-forest">
          <Mark text={h.title} m={h.match} />
        </span>
        {h.sub && <span className="block truncate text-xs text-muted">{h.sub}</span>}
      </span>
    </li>
  );
}
