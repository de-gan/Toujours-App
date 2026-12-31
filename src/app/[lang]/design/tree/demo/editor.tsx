"use client";

/** Both partners' characters side by side, in memory. On the live page each of them changes only their own, and it is saved. */
import { useState } from "react";
import { CharacterPicture, LookEditor } from "@/features/tree/components/look-editor";
import type { Pair } from "@/features/tree/scene/characters";
import { cn } from "@/lib/utils";

const NAMES = ["Partner one", "Partner two"] as const;

export function CharacterEditor({ pair, onChange }: { pair: Pair; onChange: (pair: Pair) => void }) {
  const [who, setWho] = useState<0 | 1>(0);
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Whose character" className="grid grid-cols-2 gap-3">
        {([0, 1] as const).map((i) => (
          <button key={i} type="button" aria-pressed={who === i} onClick={() => setWho(i)} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-control p-2 text-left text-small text-ink", who === i ? "bg-ivory ring-2 ring-primary" : "bg-ivory/60")}>
            <CharacterPicture look={pair[i]} className="h-18 w-14 shrink-0" />
            {NAMES[i]}
          </button>
        ))}
      </div>
      <LookEditor look={pair[who]} onChange={(look) => onChange(who ? [pair[0], look] : [look, pair[1]])} />
    </div>
  );
}
