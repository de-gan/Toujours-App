"use client";

/**
 * Our tree: the scene, today's water, and a little about it.
 *
 * Everything shown is what the database last said (use-tree.ts). A press
 * starts the watering scene at once, but the damp earth, the Dewdrop and the
 * words come only with the database's answer. `io` is the real actions, or
 * the design page's in-memory ones.
 */
import { Check, Droplet, Droplets, Sprout, UserRound } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { formatDate, formatNumber, interpolate, plural } from "@/i18n/format";
import { haptic } from "@/lib/native/haptics";
import { cn } from "@/lib/utils";
import { useTree } from "../client/use-tree";
import { LOOKS_OF, type Look, type TreeError } from "../constants";
import type { TreeState } from "../model";
import type { TreePerson, TreeResult, WaterResult } from "../types";
import { LOOKS } from "../scene/characters";
import { companyAt } from "../scene/people";
import { companySafe } from "../scene/portrait";
import { CharacterPicture, LookEditor } from "./look-editor";
import { Fact, ScenePanel } from "./panel";
import { TreeCanvas } from "./tree-canvas";
import { Watering, WATERING_MS } from "./watering";

export type TreeIO = { read: () => Promise<TreeResult>; plant: () => Promise<TreeResult>; water: () => Promise<WaterResult>; save: (look: Look) => Promise<TreeResult> };

const NOTICE_MS = 6_000;

const subscribeVisibility = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};
const usePageHidden = () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "hidden", () => false);

const chip = "flex min-h-11 items-center gap-2 rounded-control bg-paper/92 px-3.5 text-small text-ink shadow-float backdrop-blur-sm";

export function TreeExperience({ initial, io, me, partner, spaceId, className }: { initial: TreeState; io: TreeIO; me: TreePerson; partner: TreePerson | null; /** Null: no live updates (the design page). */ spaceId: string | null; className?: string }) {
  const { t, locale } = useI18n();
  const w = t.tree;
  const { state, take } = useTree(initial, io.read, spaceId);
  const { tree, clock, growth } = state;
  const hidden = usePageHidden();
  const [busy, setBusy] = useState(false);
  const [pouring, setPouring] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "good" | "error" } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  /** The editor leaves the picture only part of the screen, so it comes closer. */
  const [near, setNear] = useState(false);
  /** Your character while you are changing it; null when it is as saved. */
  const [draft, setDraft] = useState<Look | null>(null);
  /** You have just chosen how you look, so this once it isn't left to chance. */
  const [arrived, setArrived] = useState(false);
  const dresser = useRef<HTMLButtonElement>(null);
  const about = useRef<HTMLButtonElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!pouring) return;
    const timer = window.setTimeout(() => setPouring(false), WATERING_MS);
    return () => window.clearTimeout(timer);
  }, [pouring]);

  // Good news is said, then leaves the picture; an error stays until the next press.
  useEffect(() => {
    if (notice?.tone !== "good") return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const wateredBy = (id: string | null) =>
    id === me.id ? w.wateredByYou : id && id === partner?.id ? interpolate(w.wateredBy, { name: partner.name }) : w.watered;
  const failed = (error: TreeError) => setNotice({ text: w.errors[error], tone: "error" });

  async function send<R extends TreeResult | WaterResult>(action: () => Promise<R>, done: (result: Extract<R, { ok: true }>) => void, focus = () => status.current?.focus({ preventScroll: true })) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await action();
      if (!result.ok) {
        setPouring(false);
        failed(result.error);
        return;
      }
      take(result.data);
      done(result as Extract<R, { ok: true }>);
      // The button is gone: what replaced it is what to read next.
      requestAnimationFrame(focus);
    } catch {
      setPouring(false);
      failed("failed");
    } finally {
      setBusy(false);
    }
  }

  const water = () => {
    if (busy) return;
    setPouring(true);
    void send(io.water, (result) => {
      if (result.granted) {
        haptic("success");
        setNotice({ text: plural(w.earned, 1, locale), tone: "good" });
      } else setPouring(false); // your partner was a moment quicker: the words below say so
    });
  };

  const saved = state.characters.find((c) => c.user_id === me.id)?.look ?? null;
  const theirs = partner ? (state.characters.find((c) => c.user_id === partner.id)?.look ?? null) : null;
  const mine = draft ?? saved;
  const changed = draft !== null && (!saved || (Object.keys(LOOKS_OF) as (keyof Look)[]).some((k) => draft[k] !== saved[k]));
  const toDresser = () => dresser.current?.focus({ preventScroll: true });
  const save = () => {
    if (!draft) return;
    void send(() => io.save(draft), () => {
      setDraft(null);
      setEditing(false);
      setArrived(true);
      setNotice({ text: w.looks.saved, tone: "good" });
    }, toDresser);
  };

  // The two of you: in the same order for both, and while you choose, always there to be seen.
  const shown = useDeferredValue(editing ? mine : saved);
  const company = useMemo(() => {
    if (!tree) return null;
    const looks = [{ id: me.id, look: shown }, { id: partner?.id ?? "", look: theirs }].sort((a, b) => (a.id < b.id ? -1 : 1)).flatMap((c) => c.look ?? []);
    return companyAt({ seed: tree.seed, cycles: tree.cycles, growth, today: clock.today, phase: clock.phase, looks, always: editing || arrived });
  }, [tree, growth, clock.today, clock.phase, me.id, partner?.id, shown, theirs, editing, arrived]);
  const safe = useMemo(() => (editing && near && tree && company ? companySafe(growth, tree.cycles, company.extras) : undefined), [editing, near, tree, company, growth]);
  const there = !company ? "" : shown && theirs ? w.people[company.pose.id as "lying"] : shown ? w.people.you : interpolate(w.people.partner, { name: partner?.name ?? "" });

  const today = tree?.watered_today ?? null;
  const label = !tree ? w.scene.bare : interpolate(today ? w.scene.watered : w.scene.dry, { stage: tree.stage ? w.stages[tree.stage] : w.title }) + (there && `. ${there}`);

  return (
    <section aria-label={w.title} data-phase={clock.phase} className={cn("relative overflow-hidden", className)}>
      {/* The picture makes room for the editor, so the whole tree and your character stay in view. */}
      <div role="img" aria-label={label} data-scene className={cn("absolute inset-0", editing && "bottom-[54%] max-sm:[@media(max-height:43.75rem)]:bottom-[64%] sm:bottom-0 sm:max-xl:right-[24.5rem]")}>
        <TreeCanvas
          className="size-full"
          growth={growth}
          tree={tree ? { seed: tree.seed, cycles: tree.cycles, damp: today !== null } : null}
          phase={clock.phase}
          paused={hidden}
          safe={safe}
          extras={company?.extras}
          overlay={pouring ? (picture, view) => <Watering picture={picture} view={view} /> : undefined}
        />
      </div>

      {tree ? (
        <div className={cn("absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4 lg:p-5", editing && "invisible")}>
          <button ref={about} type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={cn(chip, "min-w-0 cursor-pointer text-left transition-colors duration-200 hover:bg-paper")}>
            <Sprout aria-hidden strokeWidth={1.5} className="size-[1.125rem] shrink-0 text-sage-text" />
            <span className="font-serif text-body leading-tight">{tree.stage ? w.stages[tree.stage] : w.title}</span>
          </button>
          <div className="flex shrink-0 gap-2">
            <button ref={dresser} type="button" aria-label={w.looks.title} title={w.looks.title} aria-expanded={editing} onClick={() => { setOpen(false); setNotice(null); setNear(window.matchMedia("(width < 40rem)").matches); setEditing(true); }} className={cn(chip, "w-11 cursor-pointer justify-center px-0 transition-colors duration-200 hover:bg-paper")}>
              <UserRound aria-hidden strokeWidth={1.5} className="size-[1.125rem] shrink-0 text-ink-soft" />
            </button>
            <p className={cn(chip, "numerals-tabular")}>
              <Droplet aria-hidden strokeWidth={1.5} className="size-[1.125rem] shrink-0 text-ink-soft" />
              <span aria-hidden>{formatNumber(tree.dewdrops, locale)}</span>
              <span className="sr-only">{plural(w.dewdrops, tree.dewdrops, locale)}</span>
            </p>
          </div>
        </div>
      ) : null}

      {/* Under the counter, so it never covers the soil being watered. */}
      <div className="pointer-events-none absolute inset-x-0 top-[4.25rem] flex justify-end px-4 lg:top-[4.75rem] lg:px-5">
        <p role="status" className={cn("text-small", notice && !editing ? cn("rounded-control bg-paper/95 px-3.5 py-2 text-pretty shadow-float", notice.tone === "error" ? "text-danger" : "text-ink") : "sr-only")}>
          {editing ? null : notice?.text}
        </p>
      </div>

      <div className={cn("absolute inset-x-0 bottom-0 flex flex-col items-center px-4 pb-5", editing && "invisible")}>
        {!tree ? (
          <div className="flex max-w-sm flex-col items-center gap-4 rounded-media bg-paper/95 px-6 py-5 text-center shadow-float">
            <div className="flex flex-col gap-1.5">
              <h2 className="font-serif text-[1.375rem] leading-tight text-balance text-ink">{w.plantTitle}</h2>
              <p className="text-small text-ink-soft text-pretty">{w.plantBody}</p>
            </div>
            <Button size="lg" disabled={busy} onClick={() => void send(io.plant, () => {
              haptic("success");
              setNotice({ text: w.planted, tone: "good" });
            })}>
              <Sprout aria-hidden strokeWidth={1.6} />
              {w.plant}
            </Button>
          </div>
        ) : today ? (
          <p ref={status} tabIndex={-1} data-watered className={cn(chip, "min-h-14 max-w-full px-5 text-pretty outline-none")}>
            <Check aria-hidden strokeWidth={1.7} className="size-5 shrink-0 text-sage-text" />
            <span className="flex flex-col">
              <span className="font-medium">{wateredBy(today.by)}</span>
              <span className="text-ink-soft">{w.growsTonight}</span>
            </span>
          </p>
        ) : (
          <Button size="lg" disabled={busy} onClick={water} className="shadow-float">
            <Droplets aria-hidden strokeWidth={1.6} />
            {w.water}
          </Button>
        )}
      </div>

      <AnimatePresence>
        {open && tree ? (
          <ScenePanel
            key="about"
            title={tree.stage ? w.stages[tree.stage] : w.title}
            eyebrow={w.title}
            onClose={() => {
              setOpen(false);
              about.current?.focus({ preventScroll: true });
            }}
          >
            <About>
              <Fact label={w.about.planted}>{formatDate(`${tree.planted_day}T12:00:00Z`, locale, "long", "UTC")}</Fact>
              <Fact label={w.about.watered}>{plural(w.about.days, tree.days_watered, locale)}</Fact>
              <Fact label={w.about.dewdrops}>{formatNumber(tree.dewdrops, locale)}</Fact>
            </About>
            <p className="text-small text-ink-soft text-pretty">{w.about.how}</p>
          </ScenePanel>
        ) : null}
        {editing && tree ? (
          <ScenePanel
            key="character"
            title={w.looks.title}
            className="h-[54%] max-h-none max-sm:[@media(max-height:43.75rem)]:h-[64%] sm:top-4 sm:h-auto sm:max-h-[calc(100%-2rem)]"
            onClose={() => {
              setEditing(false);
              setNotice(null);
              requestAnimationFrame(toDresser);
            }}
            action={mine ? <Button size="sm" className="-mt-1 min-h-11 max-sm:-mr-2" disabled={busy || !changed} onClick={save}>{w.looks.save}</Button> : null}
          >
            {notice?.tone === "error" ? <p role="alert" className="text-small text-danger text-pretty">{notice.text}</p> : null}
            {mine ? (
              <>
                <div className="flex items-center gap-4 text-small text-ink-soft">
                  <CharacterPicture look={mine} className="h-18 w-14 shrink-0" />
                  {theirs ? <CharacterPicture look={theirs} className="h-18 w-14 shrink-0" /> : null}
                  <p className="min-w-0 text-pretty">{partner && !theirs ? interpolate(w.looks.notYet, { name: partner.name }) : w.looks.hint}</p>
                </div>
                <LookEditor look={mine} onChange={setDraft} />
              </>
            ) : (
              <>
                <p className="text-small text-ink-soft text-pretty">{w.looks.start}</p>
                <div className="grid grid-cols-2 gap-3">
                  {LOOKS.map((look) => (
                    <button key={look.gender} type="button" onClick={() => setDraft(look)} className="flex cursor-pointer flex-col items-center gap-2 rounded-control bg-ivory p-3 text-small text-ink transition-colors duration-200 hover:bg-stone">
                      <CharacterPicture look={look} className="h-24 w-20" />
                      {w.looks.gender[look.gender]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </ScenePanel>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

const About = ({ children }: { children: ReactNode }) => <div className="flex flex-col">{children}</div>;
