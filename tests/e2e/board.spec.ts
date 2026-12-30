import { expect, test } from "./fixtures";
import type { BoardBackend, SaveResult } from "../../src/features/board/client/backend";
import { BoardEditor } from "../../src/features/board/client/editor";
import { Saver } from "../../src/features/board/client/saver";
import { BOARD_OVERHANG, BOARD_WIDTH } from "../../src/features/board/constants";
import {
  arrangedZ,
  center,
  corners,
  eraserHits,
  keepOnBoard,
  resizeFromCorner,
  rotate,
  snapAngle,
  strokeToDrawing,
} from "../../src/features/board/geometry";
import { itemFromRow, type BoardItem, type ItemPatch, type ItemRow } from "../../src/features/board/model";
import { credentials, signedOut } from "./credentials";

/**
 * The Canvas (the shared board). The rules (geometry, what a stored row may hold, the
 * order changes are saved in) run without a browser or the database; the
 * interface is driven on the dev-only demo board, which keeps everything in
 * memory. Nothing here writes to Supabase.
 */

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

test.describe("geometry", () => {
  test("resizing from a corner keeps the opposite corner in place, whatever the rotation", () => {
    for (const rotation of [0, 30, -75, 180]) {
      const start = { x: 100, y: 200, width: 300, height: 200, rotation };
      const before = corners(start); // nw, ne, se, sw
      const pointer = rotate({ x: 260, y: 160 }, rotation);
      const c = center(start);
      const resized = resizeFromCorner(start, "se", { x: c.x + pointer.x, y: c.y + pointer.y }, false);
      near(corners(resized)[0], before[0]);
      expect(resized.rotation).toBe(rotation);
    }
  });

  test("a proportional resize keeps the aspect ratio", () => {
    const start = { x: 0, y: 0, width: 400, height: 100, rotation: 0 };
    const resized = resizeFromCorner(start, "se", { x: 800, y: 150 }, true);
    expect(resized.width / resized.height).toBeCloseTo(4, 6);
  });

  test("elements stay on the board and inside what the database accepts", () => {
    const off = keepOnBoard({ x: 9000, y: -9000, width: 200, height: 100, rotation: 0 });
    expect(off.x + off.width / 2).toBe(BOARD_WIDTH + BOARD_OVERHANG / 2);
    expect(off.y + off.height / 2).toBe(-BOARD_OVERHANG / 2);
    // Very wide, pushed to the left edge: its corner is held at the limit.
    const wide = keepOnBoard({ x: -9000, y: 100, width: 7000, height: 400, rotation: 0 });
    expect(wide.x).toBe(-2000);
  });

  test("angles snap to 45° only when close", () => {
    expect(snapAngle(88)).toBe(90);
    expect(snapAngle(-46)).toBe(-45);
    expect(snapAngle(80)).toBe(80);
  });

  test("layer order moves between neighbours without renumbering", () => {
    const ordered = [
      { id: "a", z: 1 },
      { id: "b", z: 2 },
      { id: "c", z: 3 },
    ];
    expect(arrangedZ("a", ordered, "front")).toBe(4);
    expect(arrangedZ("c", ordered, "front")).toBeNull();
    expect(arrangedZ("c", ordered, "back")).toBe(0);
    expect(arrangedZ("a", ordered, "forward")).toBe(2.5);
    expect(arrangedZ("c", ordered, "backward")).toBe(1.5);
    expect(arrangedZ("a", ordered, "backward")).toBeNull();
  });

  test("the eraser finds a stroke after it was moved and turned, and misses beside it", () => {
    const stroke = Array.from({ length: 50 }, (_, i) => ({ x: 1000 + i * 4, y: 500 }));
    const drawing = strokeToDrawing(stroke, 6)!;
    expect(drawing.points.length).toBeLessThan(stroke.length * 2); // simplified
    const content = { points: drawing.points, w0: drawing.w0, h0: drawing.h0, size: 6 };

    expect(eraserHits(drawing.geometry, content, { x: 1100, y: 500 }, 10)).toBe(true);
    expect(eraserHits(drawing.geometry, content, { x: 1100, y: 560 }, 10)).toBe(false);

    // Moved 300 to the right and turned a quarter: the line now runs down.
    const moved = { ...drawing.geometry, x: drawing.geometry.x + 300, rotation: 90 };
    const c = center(moved);
    expect(eraserHits(moved, content, { x: c.x, y: c.y + 60 }, 10)).toBe(true);
    expect(eraserHits(moved, content, { x: c.x + 60, y: c.y }, 10)).toBe(false);
  });
});

test.describe("stored rows", () => {
  const row = (over: Partial<ItemRow>): ItemRow => ({
    id: "00000000-0000-4000-8000-000000000001",
    board_id: "b",
    space_id: "s",
    kind: "shape",
    media_asset_id: null,
    x: 10,
    y: 20,
    width: 100,
    height: 90,
    rotation: 0,
    z: 1,
    content: { shape: "heart", color: "#7a3b47", fill: true, stroke: 6 },
    created_by: "u",
    updated_by: null,
    created_at: "2026-12-12T00:00:00Z",
    updated_at: "2026-12-12T00:00:00Z",
    ...over,
  });

  test("a valid row becomes an element", () => {
    expect(itemFromRow(row({}))).toMatchObject({ kind: "shape", x: 10, content: { shape: "heart" } });
  });

  test("rows the board cannot show safely are skipped", () => {
    expect(itemFromRow(row({ kind: "video" }))).toBeNull();
    expect(itemFromRow(row({ content: { shape: "heart", color: "red", fill: true, stroke: 6 } }))).toBeNull();
    expect(itemFromRow(row({ x: Number.NaN }))).toBeNull();
    // A photo always points at its picture, and nothing else does.
    expect(itemFromRow(row({ kind: "photo", content: { frame: "polaroid", aspect: 1.5 } }))).toBeNull();
    expect(itemFromRow(row({ media_asset_id: "m" }))).toBeNull();
  });
});

test.describe("saving", () => {
  type Call = { op: "insert" | "update" | "remove"; id: string; patch?: ItemPatch; item?: BoardItem };

  function fakeBackend(answer: (call: Call) => SaveResult | Promise<SaveResult> = () => ({ ok: true })) {
    const calls: Call[] = [];
    const backend = {
      insert: async (item: BoardItem) => {
        const call: Call = { op: "insert", id: item.id, item };
        calls.push(call);
        return answer(call);
      },
      update: async (id: string, patch: ItemPatch) => {
        const call: Call = { op: "update", id, patch };
        calls.push(call);
        return answer(call);
      },
      remove: async (id: string) => {
        const call: Call = { op: "remove", id };
        calls.push(call);
        return answer(call);
      },
      setBackground: async () => ({ ok: true }) as SaveResult,
    } as unknown as BoardBackend;
    return { backend, calls };
  }

  const item = (id: string) =>
    itemFromRow({
      id,
      board_id: "b",
      space_id: "s",
      kind: "shape",
      media_asset_id: null,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      z: 1,
      content: { shape: "star", color: "#7a3b47", fill: false, stroke: 6 },
      created_by: "u",
      updated_by: null,
      created_at: "",
      updated_at: "",
    })!;

  const quiet = { onStatus: () => {}, onRefused: () => {}, onBackgroundRefused: () => {} };

  test("a burst of changes to a new element is sent as one insert", async () => {
    const { backend, calls } = fakeBackend();
    const saver = new Saver(backend, quiet);
    saver.insert(item("a"));
    saver.patch("a", { x: 50 });
    saver.patch("a", { y: 70, rotation: 12 });
    expect(saver.busy).toBe(true);
    await expect.poll(() => saver.busy).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ op: "insert", item: { x: 50, y: 70, rotation: 12 } });
    saver.dispose();
  });

  test("a note that grew while it was written keeps its new height", async () => {
    const { backend, calls } = fakeBackend();
    const note = itemFromRow({
      ...{ id: "n", board_id: "b", space_id: "s", kind: "note", media_asset_id: null, x: 0, y: 0, width: 260, height: 250 },
      ...{ rotation: 0, z: 1, created_by: "u", updated_by: null, created_at: "", updated_at: "" },
      content: { text: "", font: "hand", size: 38, color: "#2b2724", align: "center", style: "sticky", paper: "#f6e5a8" },
    })!;
    const editor = new BoardEditor(backend, { items: [note], background: "cork", media: {} });
    // While it is written on, the box grows on this screen only.
    editor.store.put({ ...note, height: 420 });
    editor.commitText("n", "A long note", 420, 250);
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ op: "update", patch: { height: 420, content: { text: "A long note" } } });
    editor.undo();
    expect(editor.store.get("n")).toMatchObject({ height: 250, content: { text: "" } });
    editor.stop();
  });

  test("an element made and removed before it was sent costs nothing", async () => {
    const { backend, calls } = fakeBackend();
    const saver = new Saver(backend, quiet);
    saver.insert(item("a"));
    saver.delete("a");
    expect(saver.busy).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(calls).toHaveLength(0);
    saver.dispose();
  });

  test("changes wait for the element's earlier change, and network failures are retried", async () => {
    let failOnce = true;
    const { backend, calls } = fakeBackend(async (call) => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      if (call.op === "update" && failOnce) {
        failOnce = false;
        return { ok: false, retry: true };
      }
      return { ok: true };
    });
    const statuses: string[] = [];
    const saver = new Saver(backend, { ...quiet, onStatus: (status) => statuses.push(status) });
    saver.insert(item("a"));
    await expect.poll(() => calls.length).toBe(1); // the insert is in flight
    saver.patch("a", { x: 5 });
    saver.patch("a", { x: 9 });
    await expect.poll(() => saver.busy, { timeout: 5000 }).toBe(false);
    expect(calls.map((call) => call.op)).toEqual(["insert", "update", "update"]);
    expect(calls[2].patch).toEqual({ x: 9 });
    expect(statuses).toContain("offline");
    expect(statuses.at(-1)).toBe("saved");
    saver.dispose();
  });

  test("a change the database refuses is dropped and reported", async () => {
    const { backend } = fakeBackend((call) => (call.op === "update" ? { ok: false, retry: false } : { ok: true }));
    const refused: string[] = [];
    const saver = new Saver(backend, { ...quiet, onRefused: (id) => refused.push(id) });
    saver.patch("a", { x: 1 });
    await expect.poll(() => refused).toEqual(["a"]);
    expect(saver.busy).toBe(false);
    saver.dispose();
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("the board requires a session", async ({ page }) => {
    await page.goto("/en/canvas");
    await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fcanvas$/);
  });

  test("the old Memories address leads to the Canvas", async ({ page }) => {
    await page.goto("/fr/memories");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Fcanvas$/);
  });
});

test.describe("on the demo board", () => {
  // The demo page exists only in development and keeps everything in memory.
  test.use({ storageState: signedOut });

  test("pin a note, write on it, move it, undo", async ({ page }) => {
    const response = await page.goto("/en/design/board");
    test.skip(response?.status() === 404, "the demo board only exists in development");
    await expect(page.getByRole("heading", { name: "Canvas" })).toBeVisible();

    await page.getByRole("button", { name: "Add a note" }).click();
    await page.keyboard.type("Lisbon, again?");
    // On a phone the toolbars leave the room to the keyboard, and one button ends the writing.
    const tools = page.getByRole("toolbar", { name: "Canvas tools" });
    if ((page.viewportSize()?.width ?? 0) < 640) {
      await expect(tools).toBeHidden();
      await page.getByRole("button", { name: "Done" }).click();
      await expect(tools).toBeVisible();
    } else {
      await page.getByRole("button", { name: "Select and move" }).click();
    }
    const note = page.getByRole("button", { name: "Note: Lisbon, again?" });
    await expect(note).toBeVisible();

    const before = await note.evaluate((element) => element.style.transform);
    const box = (await note.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 40, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => note.evaluate((element) => element.style.transform)).not.toBe(before);

    // On a phone, undo sits in the bar at the top; hidden copies don't count.
    const undo = page.getByRole("button", { name: "Undo" });
    await undo.click();
    await expect.poll(() => note.evaluate((element) => element.style.transform)).toBe(before);
    // Then the writing, then the note itself.
    for (let step = 0; step < 3 && (await note.count()) > 0; step++) await undo.click();
    await expect(note).toHaveCount(0);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("the board opens with its tools", async ({ page }) => {
    await page.goto("/en/canvas");
    await expect(page.getByRole("heading", { name: "Canvas" })).toBeVisible();
    await expect(page.getByRole("toolbar", { name: "Canvas tools" })).toBeVisible();
  });
});
