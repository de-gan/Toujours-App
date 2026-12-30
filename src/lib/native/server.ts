import "server-only";

import { headers } from "next/headers";
import { cache } from "react";
import { shellCapabilities, shellFromUserAgent, type ShellCapabilities } from "./platform";

/** What this request's shell offers. Reads the request: call it inside <Suspense>. */
export const getShellCapabilities = cache(
  async (): Promise<ShellCapabilities> => shellCapabilities(shellFromUserAgent((await headers()).get("user-agent"))),
);
