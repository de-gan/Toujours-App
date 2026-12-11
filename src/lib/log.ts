import "server-only";

/**
 * Server-side error logging. Lines go to stdout as JSON, so they appear in
 * Vercel's logs and can be filtered by `scope` and `code`.
 *
 * Only the error's code, HTTP status and a short message are written; never
 * Postgres `details` (it can echo the rejected row, i.e. someone's letter or
 * caption) nor any user input. The user id is not logged either.
 */
export function logError(scope: string, error: unknown): void {
  if (!error) return;
  const value = error as { code?: unknown; status?: unknown; message?: unknown; name?: unknown };
  const message =
    typeof value.message === "string" ? value.message : error instanceof Error ? error.message : String(error);
  console.error(
    JSON.stringify({
      level: "error",
      scope,
      code: typeof value.code === "string" ? value.code : null,
      status: typeof value.status === "number" ? value.status : null,
      name: typeof value.name === "string" ? value.name : null,
      message: message.slice(0, 300),
    }),
  );
}
