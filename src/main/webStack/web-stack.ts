import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import type { AppType } from "./web-app";

/** Where the dashboard answers: `url` is what the windows and the browser open. */
export type WebStack = {
  port: number;
  url: string;
  close: () => Promise<void>;
};

// Serves the dashboard's web app on 127.0.0.1 only, at a free port the system picks, so the
// dashboard stays local to the Mac.
export function startWebStack({ app }: { app: AppType }): Promise<WebStack> {
  return new Promise((resolve, reject) => {
    const server = serve(
      { fetch: app.fetch, hostname: "127.0.0.1", port: 0 },
      ({ port }: AddressInfo) => {
        resolve({
          port,
          url: `http://localhost:${port}`,
          close: () =>
            new Promise<void>((done, fail) =>
              server.close((err) => (err ? fail(err) : done())),
            ),
        });
      },
    );
    server.once("error", reject);
  });
}
