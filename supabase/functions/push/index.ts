/**
 * Sends notifications to iPhones through Apple (APNs). Runs on Supabase (Deno).
 *
 * It has no way into the database: the caller, which holds PUSH_SECRET, sends
 * everything a message needs, and gets back what Apple said about each one.
 * Never content: only what kind of news it is (docs/mobile/native-plan.md §13).
 * It logs nothing: a token or a name must not end up in the logs.
 *
 * Secrets: PUSH_SECRET, APNS_KEY (the .p8 file's text), APNS_KEY_ID, APNS_TEAM_ID.
 */
import { EVENTS, messagePath, messageText, type Locale, type Part, type PushEvent } from "./messages.ts";

const TOPIC = "toujours.app";
const HOSTS = { sandbox: "https://api.sandbox.push.apple.com", production: "https://api.push.apple.com" } as const;
const BATCH_MAX = 100;

/** What push_tick() sends for each iPhone. */
type Message = {
  /** The same id sent twice shows once on the phone. */
  id: string;
  device: string;
  token: string;
  environment: keyof typeof HOSTS;
  locale: Locale;
  event: PushEvent;
  parts: Part[];
  /** The partner's name, if they gave one. */
  name: string | null;
  /** The page a tap opens, without its language: "/letters/notes", or "" for Home. */
  path: string;
  /** At night: no sound, and the screen stays dark. */
  quiet: boolean;
};
type Outcome = { id: string; device: string; ok: boolean; status: number; reason: string | null };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const PARTS: readonly unknown[] = ["mood", "connection", "tree"] satisfies Part[];

function isMessage(value: unknown): value is Message {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === "string" && UUID.test(m.id) &&
    typeof m.device === "string" && UUID.test(m.device) &&
    typeof m.token === "string" && /^[0-9a-f]{64,200}$/.test(m.token) &&
    typeof m.environment === "string" && Object.hasOwn(HOSTS, m.environment) &&
    (m.locale === "en" || m.locale === "fr") &&
    (EVENTS as readonly unknown[]).includes(m.event) &&
    Array.isArray(m.parts) && m.parts.every((part) => PARTS.includes(part)) && (m.event !== "reminder" || m.parts.length > 0) &&
    (m.name === null || (typeof m.name === "string" && m.name.length <= 200)) &&
    typeof m.path === "string" && /^(\/[a-z0-9-]+)*$/.test(m.path) &&
    typeof m.quiet === "boolean"
  );
}

/** Compares digests, so the time it takes says nothing about the secret. */
async function sameSecret(given: string, expected: string): Promise<boolean> {
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return a.reduce((difference, byte, i) => difference | (byte ^ b[i]), 0) === 0;
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encode = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));

let signed: { jwt: string; at: number } | null = null;

/** Apple's sign-in token. It lasts an hour, and Apple refuses new ones made too often. */
async function authorization(): Promise<string> {
  if (signed && Date.now() - signed.at < 40 * 60_000) return signed.jwt;
  const [key, keyId, teamId] = ["APNS_KEY", "APNS_KEY_ID", "APNS_TEAM_ID"].map((name) => Deno.env.get(name)?.trim());
  if (!key || !keyId || !teamId) throw new Error("not_configured");
  // However it was pasted: with its first and last lines or without, with real line breaks or written ones.
  const der = Uint8Array.from(atob(key.replace(/-----[A-Z ]+-----/g, "").replace(/\\n|\s/g, "")), (c) => c.charCodeAt(0));
  const signer = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const now = Date.now();
  const unsigned = `${encode({ alg: "ES256", kid: keyId })}.${encode({ iss: teamId, iat: Math.floor(now / 1000) })}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signer, new TextEncoder().encode(unsigned));
  signed = { jwt: `${unsigned}.${base64url(new Uint8Array(signature))}`, at: now };
  return signed.jwt;
}

async function send(message: Message, jwt: string): Promise<Outcome> {
  try {
    const response = await fetch(`${HOSTS[message.environment]}/3/device/${message.token}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${jwt}`,
        "apns-topic": TOPIC,
        "apns-push-type": "alert",
        "apns-priority": message.quiet ? "5" : "10",
        "apns-collapse-id": message.id,
        "apns-expiration": String(Math.floor(Date.now() / 1000) + 24 * 3600),
      },
      body: JSON.stringify({
        aps: {
          alert: { title: "Toujours", body: messageText(message.event, message.locale, message.name, message.parts) },
          ...(message.quiet ? { "interruption-level": "passive" } : { sound: "default" }),
        },
        path: messagePath(message.event, message.locale, message.path),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const answer = response.ok ? (await response.body?.cancel(), null) : await response.json().catch(() => null);
    return { id: message.id, device: message.device, ok: response.ok, status: response.status, reason: answer?.reason ?? null };
  } catch {
    return { id: message.id, device: message.device, ok: false, status: 0, reason: "unreachable" };
  }
}

Deno.serve(async (request) => {
  const secret = Deno.env.get("PUSH_SECRET");
  if (request.method !== "POST" || !secret || !(await sameSecret(request.headers.get("x-push-secret") ?? "", secret))) {
    return new Response(null, { status: 404 });
  }
  const messages: unknown = (await request.json().catch(() => null))?.messages;
  if (!Array.isArray(messages) || messages.length > BATCH_MAX || !messages.every(isMessage)) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  let jwt: string;
  try {
    jwt = await authorization();
  } catch (error) {
    return Response.json({ error: error instanceof Error && error.message === "not_configured" ? "not_configured" : "bad_key" }, { status: 500 });
  }
  return Response.json({ results: await Promise.all(messages.map((message) => send(message, jwt))) });
});
