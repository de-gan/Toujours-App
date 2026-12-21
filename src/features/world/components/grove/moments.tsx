"use client";

/**
 * The Grove's moments, visitors and secrets in the scene, and their list in
 * the tree's panel. What is offered today, when it is out, who did what and
 * what each brings are the database's (world_today_grove_moments,
 * heartwood_moment, heartwood_secret): this only draws it and sends a tap.
 *
 * A moment you haven't done yet, while it is out, is a button at its place.
 * Once you have done it, it stays drawn done for the rest of the day (your
 * partner still sees it waiting until they do it too). A secret waiting is a
 * glimmer; once found, it stays in the scene for good.
 */
import type { CSSProperties } from "react";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n/config";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { CreatureArt, MomentArt, SecretArt, SecretGlimmer } from "../../art/heartwood/moments";
import hw from "../../art/heartwood/heartwood.module.css";
import styles from "../../art/world.module.css";
import { isGroveCreatureId, isGroveMomentId, PHASES, type GroveSecretId, type Phase } from "../../constants";
import { useWorldI18n } from "../../i18n/client";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldHeartwood } from "../../model";
import { GROVE_SCENE, groveLayout, type Box } from "../../scene/heartwood";

export type GroveMoment = WorldHeartwood["moments"][number];

const pct = (value: number, of: number) => `${(value / of) * 100}%`;
const boxStyle = (box: Box): CSSProperties => ({
  left: pct(box.x0, GROVE_SCENE.width),
  top: pct(box.y0, GROVE_SCENE.height),
  width: pct(box.x1 - box.x0, GROVE_SCENE.width),
  height: pct(box.y1 - box.y0, GROVE_SCENE.height),
  zIndex: Math.round(box.y1),
});

/** What a moment is called, and what tapping it does. */
export function momentText(w: WorldDictionary, m: Pick<GroveMoment, "id">) {
  if (isGroveCreatureId(m.id)) return { name: w.groveCreatures[m.id].name, prompt: w.groveCreatures[m.id].prompt };
  if (isGroveMomentId(m.id)) return { name: w.groveMoments[m.id].name, prompt: w.groveMoments[m.id].prompt };
  return { name: "", prompt: "" };
}

export const doneByMe = (m: GroveMoment, me: string) => m.done.some((d) => d.by === me);

/** Today's moments you can do now, in the order the Grove offers them. */
export const openMoments = (heartwood: WorldHeartwood, phase: Phase, me: string) =>
  heartwood.moments.filter((m) => m.phases.includes(phase) && !doneByMe(m, me));

export function GroveMoments({
  heartwood,
  phase,
  me,
  pending,
  onMoment,
  onSecret,
}: {
  heartwood: WorldHeartwood;
  phase: Phase;
  me: string;
  /** The moment or secret on its way to the server, if any. */
  pending: string | null;
  onMoment: (moment: GroveMoment, from: HTMLElement) => void;
  onSecret: (id: GroveSecretId, from: HTMLElement) => void;
}) {
  const w = useWorldI18n();
  const { stage } = heartwood;
  // Laid out over all of today's, out now or not, so nothing moves as the day turns.
  const layout = groveLayout([...heartwood.moments.map((m) => m.spot), ...heartwood.secrets.map((s) => s.spot)], stage);
  const count = heartwood.moments.length;
  return (
    <>
      {heartwood.moments.map((m, i) => {
        const box = layout[i];
        const done = doneByMe(m, me);
        const art =
          m.kind === "visitor" && isGroveCreatureId(m.id) ? (
            <CreatureArt id={m.id} className="size-full overflow-visible" />
          ) : isGroveMomentId(m.id) ? (
            <MomentArt id={m.id} done={done} className="size-full overflow-visible" />
          ) : null;
        if (done) {
          return (
            <div key={m.id} aria-hidden className={cn(styles.thing, "pointer-events-none")} style={boxStyle(box)} data-moment={m.id} data-done="">
              <span className={styles.art}>{art}</span>
            </div>
          );
        }
        if (!m.phases.includes(phase)) return null;
        return (
          <button
            key={m.id}
            type="button"
            aria-label={momentText(w, m).prompt}
            data-moment={m.id}
            onClick={(event) => onMoment(m, event.currentTarget)}
            className={cn(styles.thing, hw.moment)}
            style={boxStyle(box)}
          >
            <span className={cn(styles.art, pending === m.id && hw.momentPending)}>{art}</span>
            <span aria-hidden className={hw.momentRing} />
            <span aria-hidden className={styles.glint} />
          </button>
        );
      })}
      {heartwood.secrets.map((s, i) => {
        const box = layout[count + i];
        if (s.found) {
          return (
            <div key={s.id} aria-hidden className={cn(styles.thing, "pointer-events-none")} style={boxStyle(box)} data-secret={s.id} data-done="">
              <span className={styles.art}>
                <SecretArt id={s.id} className="size-full overflow-visible" />
              </span>
            </div>
          );
        }
        if (!s.phases.includes(phase)) return null;
        return (
          <button
            key={s.id}
            type="button"
            aria-label={w.grove.secret}
            data-secret={s.id}
            onClick={(event) => onSecret(s.id, event.currentTarget)}
            className={cn(styles.thing, hw.moment)}
            style={boxStyle(box)}
          >
            <span className={cn(styles.art, pending === s.id && hw.momentPending)}>
              <SecretGlimmer className="size-full overflow-visible" />
            </span>
          </button>
        );
      })}
    </>
  );
}

/** "By day or in the evening", for a list of phases. */
export function whenText(w: WorldDictionary, locale: keyof typeof intlLocale, phases: readonly Phase[]) {
  return new Intl.ListFormat(intlLocale[locale], { type: "disjunction" }).format(PHASES.filter((p) => phases.includes(p)).map((p) => w.grove.when[p]));
}

/** Today's moments and the secrets waiting, for the tree's panel. */
export function MomentsList({
  heartwood,
  phase,
  me,
  nameOf,
}: {
  heartwood: WorldHeartwood;
  phase: Phase;
  me: string;
  nameOf: (userId: string | null) => string;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const status = (m: GroveMoment) => {
    const mine = doneByMe(m, me);
    const other = m.done.find((d) => d.by !== me);
    if (mine && other) return w.grove.doneBoth;
    if (mine) return w.grove.doneYou;
    if (!m.phases.includes(phase)) return interpolate(w.grove.outWhen, { when: whenText(w, locale, m.phases) });
    if (other) return interpolate(w.grove.doneBy, { name: nameOf(other.by) });
    return null;
  };
  const waiting = heartwood.secrets.filter((s) => !s.found);
  const found = heartwood.secrets.filter((s) => s.found);
  return (
    <>
      {heartwood.moments.length ? (
        <div className="flex flex-col gap-1">
          <h3 className="type-label text-ink-soft">{w.grove.momentsTitle}</h3>
          <ul className="flex flex-col">
            {heartwood.moments.map((m) => {
              const line = status(m);
              return (
                <li key={m.id} className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 text-small last:border-b-0">
                  <span className="font-medium">{momentText(w, m).name}</span>
                  {line ? <span className="text-right text-ink-soft">{line}</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {waiting.length || found.length ? (
        <div className="flex flex-col gap-1">
          <h3 className="type-label text-ink-soft">{w.grove.secretsTitle}</h3>
          <ul className="flex flex-col">
            {found.map((s) => (
              <li key={s.id} className="border-b border-line py-1.5 text-small last:border-b-0">
                <p className="font-medium">{w.groveSecrets[s.id].name}</p>
                <p className="text-ink-soft">{w.groveSecrets[s.id].description}</p>
              </li>
            ))}
            {waiting.map((s) => (
              <li key={s.id} className="border-b border-line py-1.5 text-small text-ink-soft last:border-b-0">
                {w.groveSecrets[s.id].hint}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
