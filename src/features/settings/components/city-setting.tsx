"use client";

/**
 * Your city, in Settings: the one Home and Together use for the distance
 * between you. The same dialog as there (search a city by name, share it or
 * not, remove it); only your own row is read or written.
 */
import { MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CityDialog } from "@/features/together/components/distance-strip";
import type { MyLocation } from "@/features/together/types";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";

export function CitySetting({ mine, partnerName }: { mine: MyLocation | null; partnerName: string }) {
  const { t } = useI18n();
  const td = t.together.distance;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="max-w-measure text-small text-ink-soft">{td.setPrompt}</p>
      <dl className="flex flex-col gap-1">
        <dt className="type-label text-ink-soft">{td.yourCity}</dt>
        <dd className="font-serif text-subheading text-ink">{mine?.label ?? td.notSet}</dd>
        {mine ? (
          <dd className="text-caption text-ink-soft">
            {mine.sharing ? interpolate(td.sharing, { name: partnerName }) : td.notSharing}
          </dd>
        ) : null}
      </dl>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <MapPin aria-hidden strokeWidth={1.5} />
        {mine ? td.change : td.set}
      </Button>
      <CityDialog
        open={open}
        onOpenChange={setOpen}
        mine={mine}
        partnerName={partnerName}
        onChanged={(message) => {
          if (message) toast(message);
          router.refresh();
        }}
      />
    </div>
  );
}
