/**
 * Sign-in validation, shared by the form (client) and the server action.
 * Messages are dictionary keys, translated where they're shown.
 */
import { z } from "zod";

export const signInSchema = z.object({
  email: z.string().trim().min(1, "emailRequired").pipe(z.email("emailInvalid")),
  // Never trimmed: spaces can be part of a password.
  password: z.string().min(1, "passwordRequired").max(1024, "passwordRequired"),
});

export type SignInValues = z.infer<typeof signInSchema>;

/** Keys under t.auth.errors. */
export type SignInFieldError = "emailRequired" | "emailInvalid" | "passwordRequired";

export type SignInFailure =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "rateLimited"
  | "noAccess"
  | "unavailable"
  | "invalidInput";

export type SignInState = { error: SignInFailure | null };
