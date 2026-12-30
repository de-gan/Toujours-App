/** The Content-Security-Policy stays strict in production (src/lib/security/csp.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { contentSecurityPolicy } from "../../src/lib/security/csp.ts";

const supabaseUrl = "https://project.supabase.co";

/** `{ directive: [sources] }` of a policy. */
function parse(policy) {
  return Object.fromEntries(
    policy.split("; ").map((part) => {
      const [name, ...sources] = part.split(" ");
      return [name, sources];
    }),
  );
}

test("production allows only Toujours and its Supabase project", () => {
  const policy = contentSecurityPolicy({ supabaseUrl });
  const csp = parse(policy);
  const external = [...new Set(policy.match(/(?:https?|wss?):\/\/[^\s;]+/g))].sort();
  assert.deepEqual(external, [supabaseUrl, "wss://project.supabase.co"]);
  assert.ok(!policy.includes("unsafe-eval"));
  assert.ok(!csp["connect-src"].includes("ws:"));
  assert.deepEqual(csp["default-src"], ["'self'"]);
  for (const name of ["frame-src", "object-src", "base-uri", "frame-ancestors"]) assert.deepEqual(csp[name], ["'none'"]);
  assert.ok("upgrade-insecure-requests" in csp);
});

test("development adds eval and hot reload, and keeps plain HTTP", () => {
  const csp = parse(contentSecurityPolicy({ supabaseUrl, development: true }));
  assert.ok(csp["script-src"].includes("'unsafe-eval'"));
  assert.ok(csp["connect-src"].includes("ws:"));
  assert.ok(!("upgrade-insecure-requests" in csp));
});

test("only previews allow the Vercel toolbar", () => {
  assert.ok(!contentSecurityPolicy({ supabaseUrl }).includes("vercel"));
  const csp = parse(contentSecurityPolicy({ supabaseUrl, preview: true }));
  assert.ok(csp["script-src"].includes("https://vercel.live"));
  assert.deepEqual(csp["frame-src"], ["https://vercel.live"]);
});

test("without a Supabase URL the policy still builds", () => {
  assert.deepEqual(parse(contentSecurityPolicy())["connect-src"], ["'self'"]);
});
