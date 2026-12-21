"use client";

/**
 * One renovation step, as the house and the garden's cottage panel list it:
 * its name, what it does, and where it stands for the two of you (done and
 * by whom, drying until when, restorable now at its price, or what it waits
 * for). Context-free, so both places use it.
 */
import { Check, Droplet, Hourglass, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { formatNumber, interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { WorldDictionary } from "../../i18n/en";
import type { StepView } from "../../house/look";
import { relativeTime, requirementText } from "../garden/format";

export function DewAmount({ amount, locale, className }: { amount: number; locale: Locale; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 numerals-tabular", className)}>
      <Droplet aria-hidden className="size-[0.95em] fill-[#8cbccc] text-[#4f7f8f]" strokeWidth={1.6} />
      {formatNumber(amount, locale)}
    </span>
  );
}

export function StepRow({
  step,
  w,
  locale,
  nameOf,
  met,
  dewdrops,
  busy,
  disabled,
  onRestore,
  now,
}: {
  step: StepView;
  w: WorldDictionary;
  locale: Locale;
  nameOf: (id: string | null) => string;
  met: Parameters<typeof requirementText>[2];
  dewdrops: number;
  busy: boolean;
  disabled: boolean;
  onRestore: () => void;
  now: number;
}) {
  const text = w.projects[step.project.id];
  const cost = step.project.cost;
  const short = cost - dewdrops;
  return (
    <li className="flex flex-col gap-1.5 border-b border-line py-3 last:border-b-0">
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden
          className={cn(
            "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
            step.status === "done" && "bg-[#526d58] text-[#f3eedf]",
            step.status === "waiting" && "bg-[#e6d8b8] text-[#6b5a3a]",
            step.status === "available" && "border-2 border-[#526d58]",
            step.status === "locked" && "bg-stone text-ink-soft",
          )}
        >
          {step.status === "done" ? <Check className="size-3" strokeWidth={2.4} /> : null}
          {step.status === "waiting" ? <Hourglass className="size-3" strokeWidth={2} /> : null}
          {step.status === "locked" ? <Lock className="size-2.5" strokeWidth={2.2} /> : null}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn("text-small font-medium", step.status === "locked" && "text-ink-soft")}>{text.name}</p>
          {step.status !== "done" ? <p className="text-caption text-ink-soft">{text.description}</p> : null}
          {step.status === "done" && step.at ? (
            <p className="text-caption text-ink-soft">{interpolate(w.house.project.doneBy, { actor: nameOf(step.by), time: relativeTime(step.at, locale, now) })}</p>
          ) : null}
          {step.status === "waiting" && step.readyAt ? (
            <p className="text-caption font-medium text-[#6b5a3a]">{interpolate(w.house.project.waiting, { time: relativeTime(step.readyAt, locale, now) })}</p>
          ) : null}
          {step.status === "locked" ? (
            <p className="text-caption text-ink-soft">{interpolate(w.house.project.needs, { requirement: requirementText(w, step.project.requirement, met) })}</p>
          ) : null}
        </div>
      </div>
      {step.status === "available" ? (
        <Button
          size="sm"
          className="self-start"
          disabled={disabled || short > 0}
          aria-label={`${text.name}: ${cost > 0 ? interpolate(w.house.project.restore, { cost: plural(w.units.dewdrops, cost, locale) }) : w.house.project.restoreFree}`}
          onClick={onRestore}
        >
          {busy ? (
            w.house.project.restoring
          ) : cost > 0 ? (
            <>
              {w.house.project.restoreFree} · <DewAmount amount={cost} locale={locale} />
            </>
          ) : (
            w.house.project.restoreFree
          )}
        </Button>
      ) : null}
      {step.status === "available" && short > 0 ? <p className="text-caption text-ink-soft">{w.errors.insufficient_funds}</p> : null}
    </li>
  );
}
