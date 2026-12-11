import "server-only";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Create one per request: never share it between requests.
 * It acts as the signed-in user, so RLS still applies; there is no service role here.
 */
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "./database.types";
import { requireSupabaseEnv } from "./env";

export async function createSupabaseServerClient() {
  const { url, publishableKey } = requireSupabaseEnv();
  // Session data must never be prerendered, and Supabase reads the clock
  // (token expiry). Wait for the real request before touching either.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
