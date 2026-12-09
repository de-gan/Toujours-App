/**
 * Public Supabase configuration. Only the URL and the publishable (anon) key
 * belong here: they are safe in the browser because RLS enforces access.
 * The service-role key must never be imported by app code.
 *
 * Next.js inlines NEXT_PUBLIC_* only when referenced literally, so keep
 * these as direct property reads.
 */
export type SupabaseEnv = { url: string; publishableKey: string };

export function readSupabaseEnv(): SupabaseEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

export function requireSupabaseEnv(): SupabaseEnv {
  const env = readSupabaseEnv();
  if (!env) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
    );
  }
  return env;
}
