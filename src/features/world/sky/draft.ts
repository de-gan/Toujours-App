/**
 * Arranging the sky, as a list of operations replayed on top of the sky the
 * database last sent. While you arrange, your partner may save theirs (it
 * arrives live) or the save may be refused because they did: either way the
 * screen shows your operations applied to the newest sky, so their changes
 * stay and yours land on top. Nothing is merged blindly: an operation that
 * no longer makes sense (a star taken off the sky meanwhile, a line between
 * two constellations) is skipped.
 *
 * The rule for constellations: a star belongs to one through its lines.
 * Joining two loose stars starts a new constellation; joining a loose star
 * to one adds it; a star left without lines leaves; a constellation left
 * without stars is gone.
 *
 * Pure functions, no imports: the unit tests load this directly.
 */

export type SkyStar = { id: string; x: number | null; y: number | null; constellation_id: string | null };
export type SkyConstellation = { id: string; name: string; description: string | null; dated: string | null; hue: "gold" | "silver" | "rose" | "dawn" | "sea" };
export type SkyLink = { constellation_id: string; a: string; b: string };
export type Sky = { stars: SkyStar[]; constellations: SkyConstellation[]; links: SkyLink[] };

export type SkyOp =
  /** Puts a star in the sky, or moves it there. */
  | { t: "place"; star: string; x: number; y: number }
  /** Takes a star off the sky (it stays yours, with its lines gone). */
  | { t: "unplace"; star: string }
  /** Draws a line; `id` and `name` are for the constellation it starts, if it starts one. */
  | { t: "link"; a: string; b: string; id: string; name: string }
  | { t: "unlink"; a: string; b: string }
  /** Takes a star out of its constellation; it stays where it is. */
  | { t: "detach"; star: string };

/** What the database accepts (and the schema repeats). */
export const SKY_LIMITS = { constellations: 40, linksPerConstellation: 60 } as const;

const pair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);
const sameLink = (link: SkyLink, a: string, b: string) => {
  const [x, y] = pair(a, b);
  return link.a === x && link.b === y;
};

export type LinkCheck = "ok" | "linked" | "self" | "unplaced" | "different" | "full" | "tooMany";

/** Whether a line between a and b can be drawn, and if not, why ("linked": it is already there). */
export function checkLink(sky: Sky, a: string, b: string): LinkCheck {
  if (a === b) return "self";
  const sa = sky.stars.find((s) => s.id === a);
  const sb = sky.stars.find((s) => s.id === b);
  if (!sa || !sb || sa.x === null || sb.x === null) return "unplaced";
  if (sky.links.some((link) => sameLink(link, a, b))) return "linked";
  const ca = sa.constellation_id;
  const cb = sb.constellation_id;
  if (ca && cb && ca !== cb) return "different";
  const target = ca ?? cb;
  if (target && sky.links.filter((link) => link.constellation_id === target).length >= SKY_LIMITS.linksPerConstellation) return "full";
  if (!target && sky.constellations.length >= SKY_LIMITS.constellations) return "tooMany";
  return "ok";
}

/** Stars without lines leave their constellation; empty constellations go. */
function tidy(sky: Sky): Sky {
  const linked = new Set(sky.links.flatMap((link) => [link.a, link.b]));
  const stars = sky.stars.map((s) => (s.constellation_id && !linked.has(s.id) ? { ...s, constellation_id: null } : s));
  const used = new Set(stars.flatMap((s) => (s.constellation_id ? [s.constellation_id] : [])));
  return { stars, constellations: sky.constellations.filter((c) => used.has(c.id)), links: sky.links };
}

function applyOne(sky: Sky, op: SkyOp): Sky {
  switch (op.t) {
    case "place": {
      if (!sky.stars.some((s) => s.id === op.star)) return sky;
      return { ...sky, stars: sky.stars.map((s) => (s.id === op.star ? { ...s, x: op.x, y: op.y } : s)) };
    }
    case "unplace":
    case "detach": {
      if (!sky.stars.some((s) => s.id === op.star)) return sky;
      const links = sky.links.filter((link) => link.a !== op.star && link.b !== op.star);
      const stars = sky.stars.map((s) =>
        s.id === op.star ? { ...s, constellation_id: null, ...(op.t === "unplace" ? { x: null, y: null } : {}) } : s,
      );
      return tidy({ ...sky, stars, links });
    }
    case "unlink": {
      const links = sky.links.filter((link) => !sameLink(link, op.a, op.b));
      return links.length === sky.links.length ? sky : tidy({ ...sky, links });
    }
    case "link": {
      if (checkLink(sky, op.a, op.b) !== "ok") return sky;
      const sa = sky.stars.find((s) => s.id === op.a)!;
      const sb = sky.stars.find((s) => s.id === op.b)!;
      let target = sa.constellation_id ?? sb.constellation_id;
      let constellations = sky.constellations;
      if (!target) {
        // The id is fixed by the operation, so replaying it starts the same constellation.
        target = constellations.some((c) => c.id === op.id) ? null : op.id;
        if (!target) return sky;
        constellations = [...constellations, { id: target, name: op.name, description: null, dated: null, hue: "gold" }];
      }
      const [a, b] = pair(op.a, op.b);
      const stars = sky.stars.map((s) => (s.id === op.a || s.id === op.b ? { ...s, constellation_id: target } : s));
      return { stars, constellations, links: [...sky.links, { constellation_id: target, a, b }] };
    }
  }
}

/** The sky with these operations applied, in order. */
export function applyOps(base: Sky, ops: readonly SkyOp[]): Sky {
  return ops.reduce(applyOne, base);
}

/** How many things differ between two skies (stars moved, added or taken off, lines drawn or removed). */
export function countChanges(base: Sky, next: Sky): number {
  const before = new Map(base.stars.map((s) => [s.id, s]));
  let changes = 0;
  for (const star of next.stars) {
    const old = before.get(star.id);
    if (!old || old.x !== star.x || old.y !== star.y) changes += 1;
  }
  const key = (link: SkyLink) => `${link.a}:${link.b}`;
  const oldLinks = new Set(base.links.map(key));
  const newLinks = new Set(next.links.map(key));
  for (const k of newLinks) if (!oldLinks.has(k)) changes += 1;
  for (const k of oldLinks) if (!newLinks.has(k)) changes += 1;
  return changes;
}

/** What world_save_sky takes: every placed star, every constellation, every line. */
export function toPayload(sky: Sky, version: number) {
  return {
    version,
    stars: sky.stars.flatMap((s) =>
      s.x === null || s.y === null ? [] : [{ id: s.id, x: s.x, y: s.y, constellation_id: s.constellation_id }],
    ),
    constellations: sky.constellations.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      dated: c.dated,
      hue: c.hue,
    })),
    links: sky.links.map((link) => ({ constellation_id: link.constellation_id, a: link.a, b: link.b })),
  };
}

/** A name for the next new constellation ("New constellation", "New constellation 2", …). */
export function nextName(sky: Sky, base: string): string {
  const taken = new Set(sky.constellations.map((c) => c.name));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
}
