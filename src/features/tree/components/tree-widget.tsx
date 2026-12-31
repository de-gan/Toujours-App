/** Home's window onto the tree: how it looks now, and whether it has had its water today. The card leads to it. */
import { Check, Droplets } from "lucide-react";
import { CardTitle, LinkCard } from "@/features/home/components/dashboard-card";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { interpolate, plural } from "@/i18n/format";
import type { TreeState } from "../model";
import type { TreePerson } from "../types";
import { TreePortrait } from "./tree-portrait";

export function TreeWidget({ state, me, partner, t, locale }: { state: TreeState | null; me: TreePerson; partner: TreePerson | null; t: Dictionary; locale: Locale }) {
  const w = t.tree;
  const tree = state?.tree ?? null;
  const today = tree?.watered_today ?? null;
  const line = !state
    ? w.home.unavailable
    : !tree
      ? w.home.waiting
      : !today
        ? w.home.thirsty
        : today.by === me.id
          ? w.wateredByYou
          : today.by && today.by === partner?.id
            ? interpolate(w.wateredBy, { name: partner.name })
            : w.watered;
  return (
    <LinkCard href={`/${locale}/tree`} label={w.home.open} labelledBy="home-tree" className="h-full">
      <CardTitle id="home-tree" eyebrow={tree?.stage ? w.stages[tree.stage] : undefined}>
        {w.title}
      </CardTitle>
      {state ? (
        <div role="img" aria-label={w.home.picture} className="relative min-h-36 w-full flex-1 overflow-hidden rounded-control bg-[#64483d]">
          <TreePortrait state={state} className="absolute! inset-0 size-full" />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-small">
        <p className="flex items-center gap-2 text-ink">
          {today ? <Check aria-hidden strokeWidth={1.7} className="size-4 shrink-0 text-sage-text" /> : tree ? <Droplets aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ink-soft" /> : null}
          {line}
        </p>
        {tree ? <p className="text-ink-soft numerals-tabular @max-xs:hidden">{plural(w.dewdrops, tree.dewdrops, locale)}</p> : null}
      </div>
    </LinkCard>
  );
}
