/**
 * Reads what the Together database functions return (jsonb) into typed
 * values. The functions are the only source of activities, answers and
 * cards, so their shape is checked rather than trusted.
 */
import { z } from "zod";
import { ACTIVITY_KINDS, ACTIVITY_RESPONSES, CARD_CATEGORIES } from "./constants";
import type { CardsState, ConnectionAnswer, ConnectionDay } from "./types";

const bilingual = z.object({ en: z.string(), fr: z.string() });

const answer = z.object({
  answer: z.string().nullable(),
  choice: z.union([z.literal(0), z.literal(1)]).nullable(),
  done_at: z.string().nullable(),
  updated_at: z.string(),
});

const toAnswer = (value: z.infer<typeof answer>): ConnectionAnswer => ({
  answer: value.answer,
  choice: value.choice,
  doneAt: value.done_at,
  updatedAt: value.updated_at,
});

const connectionDay = z.object({
  day: z.string(),
  next_change_at: z.string(),
  activity: z.object({
    id: z.uuid(),
    kind: z.enum(ACTIVITY_KINDS),
    response: z.enum(ACTIVITY_RESPONSES),
    prompt: bilingual,
    options: z.tuple([bilingual, bilingual]).nullable(),
  }),
  mine: answer.nullable(),
  partner: answer.extend({ user_id: z.uuid(), revealed: z.boolean() }).nullable(),
});

export function readConnectionDay(value: unknown): ConnectionDay | null {
  const parsed = connectionDay.safeParse(value);
  if (!parsed.success) return null;
  const { day, next_change_at, activity, mine, partner } = parsed.data;
  return {
    day,
    nextChangeAt: next_change_at,
    activity,
    mine: mine ? toAnswer(mine) : null,
    partner: partner ? { ...toAnswer(partner), userId: partner.user_id, revealed: partner.revealed } : null,
  };
}

export function readConnectionDays(value: unknown): ConnectionDay[] {
  return Array.isArray(value) ? value.flatMap((entry) => readConnectionDay(entry) ?? []) : [];
}

const card = z.object({ id: z.uuid(), category: z.enum(CARD_CATEGORIES), prompt: bilingual });

const cardsState = z.object({
  table: z
    .object({
      card: card.nullable(),
      category: z.enum(CARD_CATEGORIES).nullable(),
      flipped: z.boolean(),
      drawn_by: z.uuid().nullable(),
    })
    .nullable(),
  favourites: z.array(card.extend({ saved_by: z.uuid().nullable(), saved_at: z.string() })),
});

export const EMPTY_CARDS: CardsState = {
  table: { card: null, category: null, flipped: false, drawnBy: null },
  favourites: [],
};

export function readCardsState(value: unknown): CardsState | null {
  const parsed = cardsState.safeParse(value);
  if (!parsed.success) return null;
  const { table, favourites } = parsed.data;
  return {
    table: table
      ? { card: table.card, category: table.category, flipped: table.flipped, drawnBy: table.drawn_by }
      : EMPTY_CARDS.table,
    favourites: favourites.map(({ saved_by, saved_at, ...rest }) => ({ ...rest, savedBy: saved_by, savedAt: saved_at })),
  };
}
