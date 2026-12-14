"use client";

/**
 * One widget's options while editing Home: its size, hiding it (it keeps
 * its place and size) or taking it off Home (it goes back to the library).
 * Neither touches what the widget shows.
 */
import { Eye, EyeOff, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import type { WidgetInstance } from "./layout";
import { WIDGETS, type WidgetSize } from "./registry";
import { SizePicker } from "./size-picker";

export function WidgetOptions({
  item,
  onOpenChange,
  onResize,
  onHidden,
  onRemove,
}: {
  /** The widget whose options are open; null when closed. */
  item: WidgetInstance | null;
  onOpenChange: (open: boolean) => void;
  onResize: (size: WidgetSize) => void;
  onHidden: (hidden: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const tw = t.home.widgets;
  const name = item ? tw.items[item.widget].name : "";
  const sizes = item ? WIDGETS[item.widget].sizes : [];

  return (
    <Dialog open={item !== null} onOpenChange={onOpenChange}>
      <DialogContent title={name} description={tw.optionsBody}>
        {item ? (
          <div className="flex flex-col gap-8">
            {sizes.length > 1 ? (
              <SizePicker legend={tw.size} sizes={sizes} value={item.size} onChange={onResize} />
            ) : null}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button variant="secondary" onClick={() => onHidden(!item.hidden)}>
                {item.hidden ? <Eye aria-hidden strokeWidth={1.5} /> : <EyeOff aria-hidden strokeWidth={1.5} />}
                {item.hidden ? tw.show : tw.hide}
              </Button>
              <Button variant="danger" onClick={onRemove}>
                <Minus aria-hidden strokeWidth={1.5} />
                {tw.remove}
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
