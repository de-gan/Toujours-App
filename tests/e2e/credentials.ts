/**
 * The optional test account. Set E2E_EMAIL and E2E_PASSWORD in .env.local to
 * run the tests inside the space; without them those tests are skipped.
 */
export const credentials =
  process.env.E2E_EMAIL && process.env.E2E_PASSWORD
    ? { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD }
    : null;

export const signedOut = { cookies: [], origins: [] };

/**
 * The other partner of the same space (E2E_EMAIL_2, E2E_PASSWORD_2), for
 * tests where both are on at once; skipped without it.
 */
export const partnerCredentials =
  process.env.E2E_EMAIL_2 && process.env.E2E_PASSWORD_2
    ? { email: process.env.E2E_EMAIL_2, password: process.env.E2E_PASSWORD_2 }
    : null;
