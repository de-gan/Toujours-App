/**
 * Notifications: the kinds the database makes are the ones the sender can
 * word and Settings can turn off, in both languages; and a message never says
 * more than a kind of news and a name.
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { EVENTS, messagePath, messageText } from "../../supabase/functions/push/messages.ts";
import { NEWS_KEYS, REMINDER_KEYS } from "../../src/features/settings/constants.ts";

const sql = readFileSync("supabase/migrations/20270108120000_push_notifications.sql", "utf8");
const quoted = (text) => [...text.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);

test("the sender words every event the outbox allows", () => {
  const allowed = quoted(sql.match(/event\s+text not null check \(event in\s*\(([^)]*)\)/)[1]);
  assert.deepEqual([...allowed, "test"].sort(), [...EVENTS].sort());
});

test("Settings offers exactly the choices the database reads", () => {
  const read = [...sql.matchAll(/push_wants\([a-z.]+(?:_id)?, '([a-z_]+)'\)/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(read)].sort(), [...NEWS_KEYS, ...REMINDER_KEYS].sort());
  assert.ok(REMINDER_KEYS.every((key) => key.startsWith("reminder_")) && !NEWS_KEYS.some((key) => key.startsWith("reminder_")));
});

test("messages, with a name and without", () => {
  assert.equal(messageText("letter", "en", "Alex", []), "Alex wrote you a letter.");
  assert.equal(messageText("note", "fr", "  ", []), "Votre partenaire a glissé un mot dans votre bocal.");
  for (const event of EVENTS) {
    for (const locale of ["en", "fr"]) {
      const text = messageText(event, locale, null, ["mood"]);
      assert.ok(text.length > 10 && text.length < 110 && !/undefined|null/.test(text), `${event} ${locale}: ${text}`);
    }
  }
});

test("a reminder names only what is still waiting", () => {
  assert.equal(messageText("reminder", "en", "Alex", ["tree"]), "Whenever you like: watering the tree.");
  assert.equal(messageText("reminder", "en", null, ["mood", "connection", "tree"]), "Whenever you like: sharing your mood, today’s connection, and watering the tree.");
  assert.equal(messageText("reminder", "fr", null, ["mood", "tree"]), "Quand vous voulez\u00a0: partager votre humeur et arroser l’arbre.");
});

test("a tap opens the page with the news, in the reader's language", () => {
  assert.equal(messagePath("note", "fr", "/letters/notes"), "/fr/letters/notes");
  assert.equal(messagePath("connection", "en", "/together/connection"), "/en/together");
  assert.equal(messagePath("reminder", "en", ""), "/en");
});
