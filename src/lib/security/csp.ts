/**
 * The Content-Security-Policy, built once for `next.config.ts`.
 *
 * It is an allow-list without a nonce: a nonce changes on every request, and
 * the prerendered shells of Partial Prerendering can't carry one. So inline
 * scripts are allowed ('unsafe-inline'), and what the policy does is keep
 * scripts, requests, media, forms and frames to Toujours and its Supabase
 * project.
 *
 * Self-contained on purpose: `next.config.ts` and the unit tests both load it.
 */
export type CspOptions = {
  /** NEXT_PUBLIC_SUPABASE_URL. Without it, no Supabase origin is allowed. */
  supabaseUrl?: string;
  /** `next dev`: React needs eval, hot reload needs a WebSocket, and LAN access is plain HTTP. */
  development?: boolean;
  /** A Vercel preview deployment, which injects the vercel.live feedback toolbar. */
  preview?: boolean;
};

export function contentSecurityPolicy({ supabaseUrl, development = false, preview = false }: CspOptions = {}): string {
  const supabase = supabaseUrl ? new URL(supabaseUrl) : null;
  const storage = supabase ? [supabase.origin] : [];
  const realtime = supabase ? [`${supabase.protocol === "http:" ? "ws" : "wss"}://${supabase.host}`] : [];
  /** Sources the preview toolbar needs, empty everywhere else. */
  const toolbar = (...sources: string[]) => (preview ? sources : []);

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(development ? ["'unsafe-eval'"] : []), ...toolbar("https://vercel.live")],
    "style-src": ["'self'", "'unsafe-inline'", ...toolbar("https://vercel.live")],
    "img-src": ["'self'", "blob:", "data:", ...storage, ...toolbar("https://vercel.live", "https://vercel.com")],
    "media-src": ["'self'", "blob:", ...storage],
    "font-src": ["'self'", ...toolbar("https://vercel.live", "https://assets.vercel.com")],
    "connect-src": [
      "'self'",
      ...storage,
      ...realtime,
      ...(development ? ["ws:"] : []),
      ...toolbar("https://vercel.live", "wss://ws-us3.pusher.com"),
    ],
    "frame-src": preview ? ["https://vercel.live"] : ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
  };

  const policy = Object.entries(directives).map(([name, sources]) => `${name} ${sources.join(" ")}`);
  if (!development) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}
