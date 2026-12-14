"use client";

/**
 * Adding to Home: every widget not on it yet, each with a small preview of
 * its shape at the size chosen, what it shows, and the sizes it comes in.
 * A widget is added at the end of Home, where it can then be moved.
 */
import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { WIDGETS, type WidgetId, type WidgetSize } from "./registry";
import { SizePicker } from "./size-picker";

/** The preview's footprint per size, in the library's small scale. */
const PREVIEW: Record<WidgetSize, string> = {
  small: "h-16 w-16",
  medium: "h-16 w-[8.5rem]",
  large: "h-[8.5rem] w-[8.5rem]",
};

export function WidgetLibrary({
  open,
  onOpenChange,
  available,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Widgets not on Home yet, in the registry's order. */
  available: WidgetId[];
  onAdd: (widget: WidgetId, size: WidgetSize) => void;
}) {
  const { t } = useI18n();
  const tw = t.home.widgets;
  const tl = tw.library;
  const [chosen, setChosen] = useState<Partial<Record<WidgetId, WidgetSize>>>({});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={tl.title} description={tl.description} className="sm:w-[min(44rem,calc(100vw-3rem))] sm:max-h-[min(48rem,calc(100dvh-3rem))] sm:overflow-y-auto">
        {available.length === 0 ? (
          <div className="flex flex-col gap-2 rounded-media border border-dashed border-stone p-6">
            <p className="font-serif text-subheading text-ink">{tl.allAdded}</p>
            <p className="text-small text-ink-soft">{tl.allAddedBody}</p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-line border-y border-line">
            {available.map((widget) => {
              const { icon: Icon, sizes, defaultSize } = WIDGETS[widget];
              const size = chosen[widget] ?? defaultSize;
              const name = tw.items[widget].name;
              return (
                <li key={widget} className="grid gap-x-6 gap-y-4 py-6 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                  <div aria-hidden className="flex h-[8.5rem] items-start max-sm:h-auto">
                    <span
                      className={cn(
                        "grid place-items-center rounded-media bg-ivory text-ink-soft shadow-[0_1px_2px_rgb(60_40_30/0.06),0_10px_24px_-18px_rgb(60_40_30/0.45)] transition-[width,height] duration-300 ease-out-soft motion-reduce:transition-none",
                        PREVIEW[size],
                      )}
                    >
                      <Icon strokeWidth={1.25} className={size === "small" ? "size-6" : "size-8"} />
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-4">
                    <div className="flex flex-col gap-1">
                      <h3 className="font-serif text-subheading text-ink">{name}</h3>
                      <p className="text-small text-ink-soft">{tw.items[widget].description}</p>
                    </div>
                    {sizes.length > 1 ? (
                      <SizePicker
                        legend={interpolate(tl.sizeLabel, { name })}
                        sizes={sizes}
                        value={size}
                        onChange={(next) => setChosen((current) => ({ ...current, [widget]: next }))}
                      />
                    ) : (
                      <p className="text-caption text-ink-soft">{tw.sizes[defaultSize]}</p>
                    )}
                    <Button
                      size="sm"
                      className="self-start"
                      aria-label={interpolate(tl.addLabel, { name })}
                      onClick={() => onAdd(widget, size)}
                    >
                      <Plus aria-hidden />
                      {tl.add}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
