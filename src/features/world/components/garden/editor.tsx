"use client";

/**
 * Decorating: a draft of where each decoration goes, kept here until it is
 * saved in one world_arrange call (or cancelled). Choose a decoration (from
 * storage or the garden), then a lit slot: it goes there; whatever was
 * there swaps into its old slot if it fits, or goes back to storage.
 *
 * Only slots that are open and accept the decoration's kind are lit; the
 * database checks the same when the draft is saved, and refuses the whole
 * draft if the partner arranged the garden meanwhile (the version moved).
 */
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import type { DecorId, SlotId } from "../../constants";
import { useWorld } from "../../client/store";
import type { WorldState } from "../../model";
import { useGarden } from "./garden-context";

type Editor = {
  selected: string | null;
  choose: (id: string | null) => void;
  /** Where a decoration is in the draft. */
  slotOf: (id: string) => SlotId | null;
  decorOf: (id: string) => DecorId | null;
  canPlace: (id: string, slot: SlotId) => boolean;
  placeAt: (slot: SlotId) => void;
  putAway: () => void;
  changes: { id: string; slot: SlotId | null }[];
  reset: () => void;
};

const EditorContext = createContext<Editor | null>(null);

export function useEditor(): Editor {
  const value = use(EditorContext);
  if (!value) throw new Error("useEditor must be used inside <EditorProvider>");
  return value;
}

const selectDecorations = (s: WorldState) => s.decorations;
const selectSlots = (s: WorldState) => s.unlocked.slots;

export function EditorProvider({ children }: { children: ReactNode }) {
  const { store, catalog } = useGarden();
  const decorations = useWorld(store, selectDecorations);
  const unlocked = useWorld(store, selectSlots);
  const [draft, setDraft] = useState<ReadonlyMap<string, SlotId | null>>(new Map());
  const [selected, setSelected] = useState<string | null>(null);

  const byId = useMemo(() => new Map(decorations.map((d) => [d.id, d])), [decorations]);

  const slotOf = useCallback(
    (id: string): SlotId | null => (draft.has(id) ? (draft.get(id) ?? null) : (byId.get(id)?.slot_id ?? null)),
    [draft, byId],
  );
  const decorOf = useCallback((id: string) => byId.get(id)?.decor_id ?? null, [byId]);

  const canPlace = useCallback(
    (id: string, slot: SlotId) => {
      const decor = byId.get(id);
      const category = decor ? catalog.decorById[decor.decor_id]?.category : undefined;
      return Boolean(category) && unlocked.includes(slot) && (catalog.slots[slot]?.accepts ?? []).includes(category!);
    },
    [byId, catalog, unlocked],
  );

  const placeAt = useCallback(
    (slot: SlotId) => {
      if (!selected || !canPlace(selected, slot)) return;
      const from = slotOf(selected);
      const occupant = decorations.find((d) => d.id !== selected && slotOf(d.id) === slot);
      setDraft((current) => {
        const next = new Map(current);
        next.set(selected, slot);
        if (occupant) next.set(occupant.id, from && canPlace(occupant.id, from) ? from : null);
        return next;
      });
      setSelected(null);
    },
    [selected, canPlace, slotOf, decorations],
  );

  const putAway = useCallback(() => {
    if (!selected) return;
    setDraft((current) => new Map(current).set(selected, null));
    setSelected(null);
  }, [selected]);

  const changes = useMemo(
    () =>
      [...draft.entries()]
        .filter(([id, slot]) => byId.has(id) && (byId.get(id)!.slot_id ?? null) !== slot)
        .map(([id, slot]) => ({ id, slot })),
    [draft, byId],
  );

  const reset = useCallback(() => {
    setDraft(new Map());
    setSelected(null);
  }, []);

  const value = useMemo<Editor>(
    () => ({ selected, choose: setSelected, slotOf, decorOf, canPlace, placeAt, putAway, changes, reset }),
    [selected, slotOf, decorOf, canPlace, placeAt, putAway, changes, reset],
  );
  return <EditorContext value={value}>{children}</EditorContext>;
}
