import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import type { AppType } from "./dashboard-app";

export type RunningServer = {
  url: string;
  close: () => Promise<void>;
};

export function serveOnFreePort({
  app,
}: {
  app: AppType;
}): Promise<RunningServer> {
  return new Promise((resolve, reject) => {
    const server = serve(
      { fetch: app.fetch, hostname: "127.0.0.1", port: 0 },
      ({ port }: AddressInfo) => {
        resolve({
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
