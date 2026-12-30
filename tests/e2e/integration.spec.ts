import { deflateSync } from "node:zlib";
import { expect, test, type Browser, type Locator, type Page } from "./fixtures";
import { createClient } from "@supabase/supabase-js";
import { DEFAULT_LAYOUT } from "../../src/features/home/widgets/layout";
import en from "../../src/i18n/dictionaries/en";
import { credentials, partnerCredentials, signedOut } from "./credentials";
import { anotherMood, deleteCheckIn, myMood, shareMood } from "./mood";

/**
 * Across pages, with both accounts in their own browsers (desktop only, one
 * run at a time on the shared space). Each feature has its own spec; this
 * one checks what they share: Together feeding Home, Home's countdowns on
 * the shared calendar on both screens, and a real photo upload
 * reaching the partner. Every test removes what it creates. Daily
 * Connection answers can't be withdrawn, so they aren't written here.
 */

/** A small valid PNG (solid colour), so an upload goes through the real pipeline. */
function png(size = 64): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([0x71, 0x3d, 0x46]))]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function signIn(browser: Browser, account: { email: string; password: string }): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  return page;
}

/** Opens a page and gives its Realtime channels time to join (Playwright can't see that socket). */
async function open(page: Page, path: string, ready: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: ready }).first()).toBeVisible();
  await page.waitForTimeout(3_000);
}

/** The streamed parts: wait for `text` before counting it, without failing when it's gone. */
const settle = (page: Page, text: string) =>
  page.getByText(text).first().waitFor({ timeout: 10_000 }).catch(() => undefined);

const dialogGone = (page: Page) => expect(page.getByRole("dialog")).toBeHidden({ timeout: 15_000 });


/* Home layouts. They are changed as B, whose Home no other spec reads the
   distance widget on; every widget stays on the page or comes straight back,
   and the test ends on the default layout. */
const tw = en.home.widgets;
const distanceName = tw.items.distance.name;
const DEFAULT_ORDER = DEFAULT_LAYOUT.map((item) => item.widget);
const order = (page: Page) => page.locator("li[data-widget]").evaluateAll((items) => items.map((item) => item.getAttribute("data-widget")));
const widget = (page: Page, id: string) => page.locator(`li[data-widget=${id}]`);
const saved = (page: Page) => expect(page.getByRole("region", { name: tw.editing }).getByText(tw.saved)).toBeVisible({ timeout: 15_000 });

/** Drags with the pointer, the way a person would, in small steps. */
async function drag(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 4 });
  await page.mouse.move(b.x + b.width / 4, b.y + b.height / 4, { steps: 30 });
  await page.waitForTimeout(300);
  await page.mouse.up();
}

/** Back to the default layout, from Edit Home (also when nothing was changed). */
async function restoreDefault(page: Page) {
  await page.goto("/en");
  await page.getByRole("button", { name: tw.edit }).click();
  await page.getByRole("region", { name: tw.editing }).getByRole("button", { name: tw.restore }).click();
  await page.getByRole("dialog").getByRole("button", { name: tw.restoreDialog.confirm }).click();
  await dialogGone(page);
  await page.getByRole("button", { name: tw.done }).click();
  await expect.poll(() => order(page)).toEqual(DEFAULT_ORDER);
}

test.describe("across pages, both partners", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared space");
    test.setTimeout(180_000);
  });

  test("each of you arranges your own Home: saved at once, on your other devices too, never on your partner's", async ({
    browser,
  }) => {
    const b = await signIn(browser, partnerCredentials!);
    // Tall enough to see every widget, so a drag needs no scrolling.
    await b.setViewportSize({ width: 1280, height: 2600 });
    // The same person on another device: B's session in a second browser.
    const other = await (await browser.newContext({ storageState: await b.context().storageState(), viewport: { width: 1280, height: 900 } })).newPage();
    const a = await signIn(browser, credentials!);
    try {
      await restoreDefault(b);
      await open(other, "/en", en.home.moods.title);
      await expect.poll(() => order(other)).toEqual(DEFAULT_ORDER);
      await expect(widget(b, "distance").getByRole("heading", { name: distanceName })).toBeVisible();
      const distanceBefore = (await widget(b, "distance").innerText()).trim();

      await b.getByRole("button", { name: tw.edit }).click();
      await expect(b.getByRole("button", { name: /^Move / })).toHaveCount(DEFAULT_ORDER.length);

      // With the keyboard: pick up, one to the left, drop.
      await b.getByRole("button", { name: tw.move.replace("{name}", distanceName), exact: true }).focus();
      await b.keyboard.press("Space");
      await b.keyboard.press("ArrowLeft");
      await b.keyboard.press("Space");
      await expect.poll(async () => {
        const now = await order(b);
        return now.indexOf("distance") < now.indexOf("wishes");
      }).toBe(true);
      await saved(b);

      // With the pointer: onto the first widget.
      await drag(b, b.getByRole("button", { name: tw.move.replace("{name}", distanceName), exact: true }), widget(b, "countdown"));
      await expect.poll(async () => (await order(b))[0]).toBe("distance");

      // A size from its options.
      await b.getByRole("button", { name: tw.options.replace("{name}", distanceName) }).click();
      // The size buttons are labels over visually hidden radios: pressed as a person would.
      await b.getByRole("dialog").locator("label").filter({ hasText: tw.sizes.medium }).click();
      await expect(b.getByRole("dialog").getByRole("radio", { name: tw.sizes.medium })).toBeChecked();
      await expect(widget(b, "distance")).toHaveAttribute("data-size", "medium");
      await b.keyboard.press("Escape");
      await dialogGone(b);
      await saved(b);

      // B's other device follows without a reload; A's Home is A's own.
      await expect.poll(async () => (await order(other))[0], { timeout: 15_000 }).toBe("distance");
      await expect(widget(other, "distance")).toHaveAttribute("data-size", "medium");
      await open(a, "/en", en.home.moods.title);
      expect((await order(a))[0]).not.toBe("distance");
      await expect(widget(a, "distance")).toHaveAttribute("data-size", "small");

      // Hidden: still in place while editing, gone elsewhere; shown again, it is read again.
      await b.getByRole("button", { name: tw.options.replace("{name}", distanceName) }).click();
      await b.getByRole("dialog").getByRole("button", { name: tw.hide }).click();
      await dialogGone(b);
      await expect(widget(b, "distance")).toHaveAttribute("data-hidden", "true");
      await saved(b);
      await expect(widget(other, "distance")).toHaveCount(0, { timeout: 15_000 });
      await b.getByRole("button", { name: tw.showLabel.replace("{name}", distanceName) }).click();
      await saved(b);
      await expect(widget(other, "distance").getByRole("heading", { name: distanceName })).toBeVisible({ timeout: 15_000 });

      // Removed, then added back from the library, small: what it shows is untouched.
      await b.getByRole("button", { name: tw.removeLabel.replace("{name}", distanceName) }).click();
      await expect(widget(b, "distance")).toHaveCount(0);
      await b.getByRole("region", { name: tw.editing }).getByRole("button", { name: tw.add }).click();
      const library = b.getByRole("dialog", { name: tw.library.title });
      await library.locator("label").filter({ hasText: tw.sizes.small }).click();
      await library.getByRole("button", { name: tw.library.addLabel.replace("{name}", distanceName) }).click();
      await dialogGone(b);
      await expect(widget(b, "distance")).toHaveAttribute("data-size", "small");
      await expect.poll(async () => (await order(b)).at(-1)).toBe("distance");
      await saved(b);
      await expect(widget(b, "distance").getByRole("heading", { name: distanceName })).toBeVisible({ timeout: 15_000 });

      await b.getByRole("button", { name: tw.done }).click();
      await expect(b.getByRole("button", { name: /^Move / })).toHaveCount(0);
      await b.reload();
      await expect.poll(async () => (await order(b)).at(-1)).toBe("distance");
      await expect(widget(b, "distance")).toHaveAttribute("data-size", "small");
      await expect.poll(async () => (await widget(b, "distance").innerText()).trim(), { timeout: 15_000 }).toBe(distanceBefore);

      // Restore default: B's Home and B's other device, nothing else.
      await restoreDefault(b);
      await expect.poll(() => order(other), { timeout: 15_000 }).toEqual(DEFAULT_ORDER);
    } finally {
      await restoreDefault(b).catch(() => undefined);
      await a.context().close();
      await other.context().close();
      await b.context().close();
    }
  });

  test("a layout is its owner's alone: the partner can't read, change, take or delete it", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const a = createClient(url, key, options);
    const b = createClient(url, key, options);
    expect((await a.auth.signInWithPassword(credentials!)).error).toBeNull();
    expect((await b.auth.signInWithPassword(partnerCredentials!)).error).toBeNull();
    const aId = (await a.auth.getUser()).data.user!.id;
    // A's layout, saved as the default it already shows: A's Home looks the same.
    expect((await a.rpc("save_home_layout", { p_widgets: DEFAULT_LAYOUT })).error).toBeNull();
    try {
      expect((await b.from("home_layouts").select("user_id").eq("user_id", aId)).data).toEqual([]);
      const changed = await b.from("home_layouts").update({ widgets: [] }).eq("user_id", aId).select("user_id");
      expect(changed.data ?? []).toEqual([]);
      const removed = await b.from("home_layouts").delete().eq("user_id", aId).select("user_id");
      expect(removed.data ?? []).toEqual([]);
      expect((await b.from("home_layouts").insert({ user_id: aId, widgets: [] })).error).not.toBeNull();
      // Untouched, as A reads it.
      const own = await a.from("home_layouts").select("widgets").eq("user_id", aId).single();
      expect(own.data?.widgets).toEqual(DEFAULT_LAYOUT);
      // The database checks the shape too.
      const bad = await a.rpc("save_home_layout", { p_widgets: [{ id: "x", widget: "moods", size: "huge", hidden: false }] });
      expect(bad.error).not.toBeNull();
    } finally {
      // Back to no row (the default). Never signOut(): its default scope would end the test account's other sessions.
      await a.from("home_layouts").delete().eq("user_id", aId);
    }
  });

  test("on Home, each of you changes only your own mood, and the other sees it live", async ({ browser }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const noteA = `A on Home ${Date.now()}`;
    const noteB = `B on Home ${Date.now()}`;
    try {
      for (const page of [a, b]) {
        await page.goto("/en");
        await expect(myMood(page)).toBeVisible();
      }
      // Give B's Realtime channel time to join before A changes anything.
      await b.waitForTimeout(3_000);
      // Asserted by each note, which only this test writes: other specs may
      // check in as the same accounts while this runs.
      const moodA = await anotherMood(a);
      await shareMood(a, moodA, noteA);
      await expect(myMood(a).getByText(noteA)).toBeVisible();
      const bCard = b.getByRole("region", { name: en.home.moods.title });
      // B sees A's new mood on A's half, without reloading; B's own half doesn't take it.
      await expect(bCard.getByText(noteA)).toBeVisible({ timeout: 15_000 });
      await expect(myMood(b).getByText(noteA)).toHaveCount(0);

      await shareMood(b, await anotherMood(b), noteB);
      await expect(myMood(b).getByText(noteB)).toBeVisible();
      // A sees B's on B's half; A's own half still shows A's.
      const aCard = a.getByRole("region", { name: en.home.moods.title });
      await expect(aCard.getByText(noteB)).toBeVisible({ timeout: 15_000 });
      await expect(myMood(a).getByText(noteB)).toHaveCount(0);
    } finally {
      await deleteCheckIn(a, noteA);
      await deleteCheckIn(b, noteB);
      await a.context().close();
      await b.context().close();
    }
  });

  test("a check-in on Together reaches the partner's Home live; the day's activity is the same everywhere", async ({
    browser,
  }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const wish = `a call tonight ${Date.now()}`;
    try {
      await open(a, "/en", en.home.moods.title);
      await open(b, "/en/together", en.together.sections.checkIn);

      // Daily Connection: Home (A) shows the activity Together (B) shows.
      const prompt = (await a.locator("#home-connection-prompt").textContent())?.trim();
      expect(prompt?.length).toBeGreaterThan(5);
      await expect(b.locator("#connection h3:visible").first()).toHaveText(prompt!);

      // B checks in on Together; A's Home shows the mood and the wish without reloading.
      await b.getByRole("button", { name: /^(Check in|Check in again)$/ }).and(b.locator(":not([aria-expanded])")).click();
      const sheet = b.getByRole("dialog");
      await sheet.getByRole("radio", { name: en.together.moods.labels.excited }).click();
      await sheet.getByRole("textbox", { name: en.together.checkIn.needs.wouldLike.label }).fill(wish);
      await sheet.getByRole("button", { name: en.together.checkIn.save }).click();
      await dialogGone(b);

      const moods = a.getByRole("region", { name: en.home.moods.title });
      await expect(moods.getByText(en.together.moods.labels.excited)).toBeVisible({ timeout: 15_000 });
      const wishes = a.getByRole("region", { name: en.home.wishes.title });
      await expect(wishes.getByText(wish)).toBeVisible();

      // The card leads to Check In, where the same check-in is in full.
      await wishes.getByRole("link", { name: en.home.wishes.open }).click();
      await expect(a).toHaveURL(/\/en\/together#check-in$/);
      await expect(a.locator("#check-in").getByText(wish)).toBeVisible();
    } finally {
      await b.goto("/en/together/check-ins");
      await settle(b, wish);
      const mine = b.getByRole("listitem").filter({ hasText: wish });
      if (await mine.count()) {
        await mine.getByRole("button", { name: en.together.checkIn.deleteLabel }).click();
        await b.getByRole("dialog").getByRole("button", { name: en.together.checkIn.deleteConfirm }).click();
        await dialogGone(b);
        await expect(mine).toHaveCount(0);
      }
      await a.context().close();
      await b.context().close();
    }
  });

  test("a countdown set on Home is on the calendar; a change made there reaches the partner and stays", async ({
    browser,
  }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const stamp = Date.now();
    const title = `Integration birthday ${stamp}`;
    const renamed = `${title}, renamed`;
    const calendar = (page: Page) => page.locator("section[aria-labelledby=home-calendar]");
    const inUpcoming = (page: Page, name: string) =>
      // Upcoming is its own widget; choosing a date there opens its day on the calendar.
      page
        .locator("section[aria-labelledby=home-upcoming]")
        .getByRole("button", { name: en.home.calendar.show.replace("{title}", name), exact: true });
    try {
      await open(a, "/en", en.home.calendar.title);
      await open(b, "/en", en.home.calendar.title);

      // A adds a birthday countdown on Home, soon enough to be in Upcoming; it is yearly by default.
      const soon = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      await a
        .getByRole("button", { name: en.countdowns.add })
        .or(a.getByRole("button", { name: en.countdowns.empty.action }))
        .first()
        .click();
      let dialog = a.getByRole("dialog");
      await dialog.getByLabel(en.countdowns.form.title).fill(title);
      await dialog.getByLabel(en.countdowns.form.category).selectOption("birthday");
      await expect(dialog.getByLabel(en.countdowns.form.yearly)).toBeChecked();
      await dialog.getByLabel(en.countdowns.form.date, { exact: true }).fill(soon);
      await dialog.getByRole("button", { name: en.countdowns.form.save }).click();
      await dialogGone(a);

      // B sees it on the calendar; opening it shows its day, marked as a countdown.
      await expect(inUpcoming(b, title)).toBeVisible({ timeout: 15_000 });
      await inUpcoming(b, title).click();
      const day = calendar(b).locator("section[aria-labelledby=calendar-day]");
      await expect(day.getByRole("heading", { level: 4, name: title })).toBeVisible();
      await expect(day.getByText(`${en.home.types.birthday} · ${en.home.calendar.countdown}`)).toBeVisible();

      // B renames it from the calendar (its countdown form); A's card and calendar follow, and keep it after a reload.
      await day.getByRole("button", { name: en.home.calendar.editLabel.replace("{title}", title) }).click();
      dialog = b.getByRole("dialog");
      await dialog.getByLabel(en.countdowns.form.title).fill(renamed);
      await dialog.getByRole("button", { name: en.countdowns.form.save }).click();
      await dialogGone(b);
      await expect(a.getByRole("button", { name: `Change “${renamed}”` })).toBeVisible({ timeout: 15_000 });
      await a.reload();
      await expect(inUpcoming(a, renamed)).toBeVisible();
      await expect(inUpcoming(a, title)).toHaveCount(0);
    } finally {
      // Take out the countdown, from its card.
      await a.goto("/en");
      await settle(a, en.home.calendar.upcoming);
      for (const name of [renamed, title]) {
        const change = a.getByRole("button", { name: `Change “${name}”`, exact: true });
        await settle(a, name);
        if (!(await change.count())) continue;
        await change.click();
        const dialog = a.getByRole("dialog");
        await dialog.getByRole("button", { name: en.countdowns.form.remove }).click();
        await dialog.getByRole("button", { name: en.countdowns.form.confirmRemove }).click();
        await dialogGone(a);
      }
      await a.context().close();
      await b.context().close();
    }
  });

  test("a photo uploaded by one partner reaches the other, and goes with its item", async ({ browser }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const title = `Integration photo ${Date.now()}`;
    const tb = en.together.bucket;
    try {
      await open(a, "/en/together", en.together.sections.bucket);
      await open(b, "/en/together", en.together.sections.bucket);

      await a.getByRole("button", { name: tb.add }).click();
      const dialog = a.getByRole("dialog");
      await dialog.getByLabel(tb.titleLabel).fill(title);
      await dialog.locator("input[type=file]").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png() });
      await expect(dialog.locator("img").first()).toBeVisible();
      await dialog.getByRole("button", { name: tb.save }).click();
      await dialogGone(a);

      // B sees the item with its photo, served through a signed link that actually loads.
      const card = b.getByRole("listitem").filter({ has: b.getByRole("heading", { level: 4, name: title }) });
      await expect(card).toBeVisible({ timeout: 15_000 });
      const image = card.locator("img").first();
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      expect(await image.getAttribute("src")).toContain("token=");
    } finally {
      await a.goto("/en/together");
      await settle(a, title);
      // Every item a run of this test left (an earlier run's cleanup may have failed).
      const change = a.getByRole("button", { name: /^Change “Integration photo \d+”$/ });
      for (let left = await change.count(); left > 0; left--) {
        await change.first().click();
        const dialog = a.getByRole("dialog");
        await dialog.getByRole("button", { name: tb.delete, exact: true }).click();
        await dialog.getByRole("button", { name: tb.removeConfirm, exact: true }).click();
        await dialogGone(a);
        await expect(change).toHaveCount(left - 1);
      }
      await a.context().close();
      await b.context().close();
    }
  });
});
