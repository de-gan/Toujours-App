/**
 * The optional test account. Set E2E_EMAIL and E2E_PASSWORD in .env.local to
 * run the tests inside the space; without them those tests are skipped.
 */
export const credentials =
  process.env.E2E_EMAIL && process.env.E2E_PASSWORD
    ? { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD }
    : null;

export const signedOut = { cookies: [], origins: [] };
