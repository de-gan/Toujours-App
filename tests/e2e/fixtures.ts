/**
 * Playwright's `test`, failing any test in which the browser reports a
 * Content-Security-Policy violation. Covers the test's own page and any
 * context it opens (the second account of the two-person specs).
 * Specs import `test` and `expect` from here.
 */
import { expect, test as base, type BrowserContext } from "@playwright/test";

export const test = base.extend<{ cspGuard: void }>({
  cspGuard: [
    async ({ browser, context }, use) => {
      const violations = new Set<string>();
      const watch = (target: BrowserContext) =>
        target.on("console", (message) => {
          if (message.text().includes("Content Security Policy")) violations.add(message.text());
        });

      watch(context);
      const newContext = browser.newContext;
      browser.newContext = async (options) => {
        const opened = await newContext.call(browser, options);
        watch(opened);
        return opened;
      };
      await use();
      browser.newContext = newContext;

      expect([...violations], "Content-Security-Policy violations").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
export type { Browser, Locator, Page } from "@playwright/test";
