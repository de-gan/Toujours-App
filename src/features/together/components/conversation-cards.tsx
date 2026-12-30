"use client";

/**
 * Conversation cards: a shared table. One of you draws a card from a deck
 * (or from every deck); it lands face down on both screens, and whoever turns
 * it over turns it for both. Nothing to answer in the app: the card is there
 * to talk about. The next card is the one drawn longest ago (or never), so
 * questions don't come back soon. Saved questions are kept for both of you.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Bookmark, BookmarkCheck, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { cardsNow, drawCard, flipCard, saveCard } from "../actions";
import { useTogetherSignal } from "../client/use-together-live";
import { CARD_CATEGORIES, type CardCategory } from "../constants";
import type { ActionResult, CardsState } from "../types";
import { nameOf, pick, type People } from "./people";

export function ConversationCards({
  initial,
  spaceId,
  people,
}: {
  initial: CardsState;
  spaceId: string;
  people: People;
}) {
  const { t, locale } = useI18n();
  const tc = t.together.cards;
  const reduce = useReducedMotion();
  const [state, setState] = useState(initial);
  const [fromServer, setFromServer] = useState(initial);
  if (initial !== fromServer) {
    setFromServer(initial);
    setState(initial);
  }
  const [category, setCategory] = useState<CardCategory | null>(initial.table.category);
  const [pending, startTransition] = useTransition();

  useTogetherSignal(spaceId, "cards", () => {
    void cardsNow().then((result) => {
      if (result.ok) setState(result.data);
    });
  });

  const run = (action: () => Promise<ActionResult<CardsState>>) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      setState(result.data);
    });

  const { table, favourites } = state;
  const card = table.card;
  const saved = card ? favourites.some((entry) => entry.id === card.id) : false;
  const drawer = table.drawnBy
    ? table.drawnBy === people.me.id
      ? tc.drawnByYou
      : interpolate(tc.drawnBy, { name: nameOf(people, table.drawnBy, t.together.someone) })
    : null;

  const about = `${drawer ? `${drawer} · ` : ""}${interpolate(tc.shared, { name: people.partner?.name ?? t.together.someone })}`;

  const draw = () => run(() => drawCard({ category, from: card?.id ?? null }));
  const flip = () => {
    if (card && !table.flipped && !pending) run(() => flipCard(card.id));
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
      <div className="flex flex-col gap-8">
        {/* Decks */}
        <div role="radiogroup" aria-label={tc.deck} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:flex-wrap">
          {[null, ...CARD_CATEGORIES].map((value) => {
            const selected = category === value;
            return (
              <button
                key={value ?? "all"}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setCategory(value)}
                className={cn(
                  "min-h-10 shrink-0 cursor-pointer rounded-full px-4 text-caption whitespace-nowrap transition-colors duration-200",
                  selected ? "bg-wine text-on-wine" : "bg-ivory text-ink-soft hover:text-ink",
                )}
              >
                {value ? tc.categories[value] : tc.all}
              </button>
            );
          })}
        </div>

        {/* The table: the deck behind, the drawn card on top. */}
        <div className="relative mx-auto w-full max-w-[min(22rem,100%)] [perspective:1600px]">
          <div aria-hidden className="absolute inset-0 translate-x-2 translate-y-3 rotate-[3deg] rounded-[10px] bg-wine/80" />
          <div aria-hidden className="absolute inset-0 -translate-x-1 translate-y-1.5 -rotate-[2deg] rounded-[10px] bg-wine/90" />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={card?.id ?? "empty"}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: -24, rotate: -4 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: 60, rotate: 6 }}
              transition={{ duration: duration.slow, ease: ease.outSoft }}
              className="relative aspect-[5/7] w-full"
            >
              <motion.button
                type="button"
                onClick={!card ? draw : !table.flipped ? flip : undefined}
                disabled={pending}
                tabIndex={card && table.flipped ? -1 : undefined}
                aria-label={card ? (table.flipped ? undefined : tc.flip) : tc.draw}
                aria-describedby={card && table.flipped ? "conversation-card-question" : undefined}
                animate={{ rotateY: card && table.flipped ? 180 : 0 }}
                transition={{ duration: reduce ? 0 : 0.6, ease: ease.inOutSoft }}
                className="absolute inset-0 cursor-pointer [transform-style:preserve-3d] aria-[describedby]:cursor-default focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink disabled:cursor-progress"
              >
                {/* Back of the card */}
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-[10px] bg-wine p-8 text-on-wine shadow-[0_24px_50px_-28px_rgb(40_10_20/0.7)] [backface-visibility:hidden]">
                  <span aria-hidden className="absolute inset-3 rounded-[6px] border border-on-wine/25" />
                  <span aria-hidden className="font-serif text-[clamp(2.5rem,2rem+2vw,3.5rem)] leading-none italic">
                    t
                  </span>
                  <span className="text-caption tracking-[0.14em] uppercase opacity-80">
                    {card ? tc.categories[card.category] : category ? tc.categories[category] : tc.all}
                  </span>
                  <span className="text-caption opacity-70">{card ? tc.faceDown : tc.empty}</span>
                  <span className="absolute inset-x-8 bottom-8 text-center text-caption text-balance opacity-80">{about}</span>
                </span>
                {/* Face of the card */}
                <span className="absolute inset-0 flex [transform:rotateY(180deg)] flex-col justify-between gap-6 rounded-[10px] bg-ivory p-8 text-left shadow-[0_24px_50px_-28px_rgb(60_40_30/0.55)] [backface-visibility:hidden] sm:p-10">
                  <span className="type-label text-brand">{card ? tc.categories[card.category] : ""}</span>
                  <span
                    id="conversation-card-question"
                    lang={locale}
                    className="font-serif text-[clamp(1.5rem,1.2rem+1.3vw,2.125rem)] leading-snug text-balance text-ink"
                  >
                    {card ? pick(card.prompt, locale) : ""}
                  </span>
                  <span className="flex items-end justify-between gap-4">
                    <span className="text-caption text-ink-soft">{about}</span>
                    <span aria-hidden className="font-serif text-ink-faint italic">
                      t
                    </span>
                  </span>
                </span>
              </motion.button>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex flex-col items-center">
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={draw} disabled={pending}>
              <Shuffle aria-hidden strokeWidth={1.5} />
              {card ? tc.another : tc.draw}
            </Button>
            {card && table.flipped ? (
              <Button
                variant="secondary"
                aria-pressed={saved}
                aria-label={saved ? tc.unsaveLabel : tc.saveLabel}
                disabled={pending}
                onClick={() => run(() => saveCard(card.id, !saved))}
              >
                {saved ? <BookmarkCheck aria-hidden strokeWidth={1.5} /> : <Bookmark aria-hidden strokeWidth={1.5} />}
                {saved ? tc.savedButton : tc.save}
              </Button>
            ) : null}
          </div>
          {/* Written on the card itself; said aloud when it changes. */}
          <p aria-live="polite" className="sr-only">
            {about}
          </p>
        </div>
      </div>

      {/* Saved questions */}
      <section aria-labelledby="cards-saved" className="flex flex-col gap-5">
        <h3 id="cards-saved" className="flex items-baseline justify-between gap-4">
          <span className="type-label text-ink-soft">{tc.savedTitle}</span>
          {favourites.length > 0 ? (
            <span className="text-caption text-ink-soft">{plural(tc.savedCount, favourites.length, locale)}</span>
          ) : null}
        </h3>
        {favourites.length === 0 ? (
          <p className="max-w-measure text-ink-soft italic">{tc.savedEmpty}</p>
        ) : (
          <ul className="flex max-h-[34rem] flex-col overflow-y-auto">
            <AnimatePresence initial={false}>
              {favourites.map((entry) => (
                <motion.li
                  key={entry.id}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: duration.base, ease: ease.outSoft }}
                  className="flex items-start justify-between gap-4 border-b border-line py-4 last:border-b-0"
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-caption text-brand">{tc.categories[entry.category]}</span>
                    <p lang={locale} className="font-serif text-subheading text-ink">
                      {pick(entry.prompt, locale)}
                    </p>
                    {entry.savedBy ? (
                      <span className="text-caption text-ink-soft">
                        {interpolate(tc.savedBy, { name: nameOf(people, entry.savedBy, t.together.someone) })}
                      </span>
                    ) : null}
                  </div>
                  <Button
                    variant="quiet"
                    size="sm"
                    disabled={pending}
                    aria-label={`${tc.remove}: ${pick(entry.prompt, locale)}`}
                    onClick={() => run(() => saveCard(entry.id, false))}
                  >
                    {tc.remove}
                  </Button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>
    </div>
  );
}
