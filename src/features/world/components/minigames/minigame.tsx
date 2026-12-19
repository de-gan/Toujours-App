"use client";

/**
 * The daily puzzles. Each game is a component that receives the board the
 * database dealt for today and reports what the player did (never just
 * "solved"): the turned cards, where each seed went. The caller sends that
 * to the database, which replays it against its own board and pays once
 * per world per day (world_play). After that the same game can be played
 * again for fun, checked here only.
 *
 * A new game: a row in world_minigames, a board and a check in the
 * migration's world_minigame_board / world_minigame_solved, its id in
 * MINIGAME_IDS, its schema in model.ts and schemas.ts, and a component in
 * GAMES below.
 */
import type { Locale } from "@/i18n/config";
import type { MinigameId } from "../../constants";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldMinigame } from "../../model";
import { FlowerPairs } from "./flower-pairs";
import { SeedSort } from "./seed-sort";

/** What every game receives besides its board and its answer. */
export type GameCommon = {
  w: WorldDictionary;
  locale: Locale;
  /** While the answer is being checked. */
  busy: boolean;
};

export type Answers = {
  "flower-pairs": { flips: number[] };
  "seed-sort": { pots: string[] };
};
export type AnswerOf<Id extends MinigameId> = Answers[Id];

/** The answer as the database's check sees it, for practice rounds (and to avoid sending a wrong one). */
export function solvesLocally(game: WorldMinigame, answer: Answers[MinigameId]): boolean {
  if (game.id === "seed-sort") {
    const pots = (answer as Answers["seed-sort"]).pots;
    return pots.length === game.board.seeds.length && pots.every((pot, i) => pot === game.board.seeds[i]);
  }
  const flips = (answer as Answers["flower-pairs"]).flips;
  const up = new Set<number>();
  for (let i = 0; i + 1 < flips.length; i += 2) {
    const [a, b] = [flips[i], flips[i + 1]];
    if (a === b || up.has(a) || up.has(b) || a >= game.board.cards.length || b >= game.board.cards.length) return false;
    if (game.board.cards[a] === game.board.cards[b]) {
      up.add(a);
      up.add(b);
    }
  }
  return flips.length % 2 === 0 && up.size === game.board.cards.length;
}

export function Game({
  game,
  w,
  locale,
  busy,
  onAnswer,
}: {
  game: WorldMinigame;
  w: WorldDictionary;
  locale: Locale;
  busy: boolean;
  onAnswer: (answer: Answers[MinigameId]) => void;
}) {
  switch (game.id) {
    case "flower-pairs":
      return <FlowerPairs board={game.board} w={w} locale={locale} busy={busy} onAnswer={onAnswer} />;
    case "seed-sort":
      return <SeedSort board={game.board} w={w} locale={locale} busy={busy} onAnswer={onAnswer} />;
  }
}
