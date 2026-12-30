/** Telling the iOS app from a browser, and what it leaves out (src/lib/native/platform.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { shellCapabilities, shellFromUserAgent } from "../../src/lib/native/platform.ts";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

test("the app is recognised by what it adds, with its version", () => {
  assert.deepEqual(shellFromUserAgent(`${iphone} ToujoursApp/1.0 (iOS)`), { kind: "ios", version: "1.0" });
  assert.deepEqual(shellFromUserAgent(`${iphone} ToujoursApp/12.3.4 (iOS)`), { kind: "ios", version: "12.3.4" });
});

test("everything else is the web, an iPhone's browser included", () => {
  for (const ua of [`${iphone} Safari/604.1`, `${iphone} ToujoursApp/ (iOS)`, `${iphone} NotToujoursApp/1.0 (iOS)`, "", null, undefined]) {
    assert.deepEqual(shellFromUserAgent(ua), { kind: "web" });
  }
});

test("Surprises is on the web and not in the app", () => {
  assert.equal(shellCapabilities({ kind: "web" }).surprises, true);
  assert.equal(shellCapabilities({ kind: "ios", version: "1.0" }).surprises, false);
});
