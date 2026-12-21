"use client";

/**
 * The Grove's welcome (F-2): once, for each of you, a quiet card saying what
 * this place is. Not a tour: one card, one button. It shows until you first
 * do something in the Grove (the server knows: `welcome` is false from then
 * on, on every device) or you close it here (remembered on this device).
 * Rendered only after hydration, so it never flashes for someone who
 * already closed it.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useWorldI18n } from "../../i18n/client";

const KEY = "toujours-grove-welcomed";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const closed = () => {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/** Remember, on this device, that the welcome was seen (also after a first action). */
export function rememberGroveWelcome() {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    // Private browsing: it simply shows again next time, until the first action.
  }
  for (const listener of listeners) listener();
}

export function GroveWelcome({ show }: { show: boolean }) {
  const w = useWorldI18n();
  // On the server, and until hydrated: treat it as closed (nothing is drawn).
  const seen = useSyncExternalStore(subscribe, closed, () => true);
  const button = useRef<HTMLButtonElement>(null);
  const open = show && !seen;
  useEffect(() => {
    if (open) button.current?.focus({ preventScroll: true });
  }, [open]);
  const close = useCallback(() => rememberGroveWelcome(), []);
  if (!open) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[2700] flex justify-center px-3 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2">
      <section
        aria-labelledby="grove-welcome"
        className="pointer-events-auto flex w-full max-w-sm animate-rise-in flex-col gap-3 rounded-sheet bg-paper/95 p-5 text-ink shadow-float backdrop-blur-sm sm:p-6 motion-reduce:animate-none"
      >
        <h2 id="grove-welcome" className="font-serif text-[1.375rem] leading-tight text-balance">
          {w.grove.welcome.title}
        </h2>
        <p className="text-small text-ink-soft">{w.grove.welcome.body}</p>
        <p className="text-small text-ink-soft">{w.grove.welcome.more}</p>
        <Button ref={button} variant="primary" size="sm" className="self-start" onClick={close}>
          {w.grove.welcome.go}
        </Button>
      </section>
    </div>
  );
}
