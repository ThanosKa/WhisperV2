import fs from "node:fs";
import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Logger } from "@/main/logger/logger";
import type { SettingsService } from "@/main/settings/settings-service";
import type { DashboardData } from "./dashboard-data";
import { authRoutes } from "./routes/auth";
import { conversationRoutes } from "./routes/conversations";
import { meRoutes } from "./routes/me";
import { presetRoutes } from "./routes/presets";
import { userRoutes } from "./routes/user";

const isDirectory = (file: string) => {
  try {
    return fs.statSync(file).isDirectory();
  } catch {
    return false;
  }
};

export function createWebApp({
  data,
  notifyPresetUpdate,
  log,
  staticDir,
}: {
  data: DashboardData;
  notifyPresetUpdate: SettingsService["notifyPresetUpdate"];
  log: Pick<Logger, "warn" | "error">;
  staticDir: string | null;
}) {
  const api = new Hono()
    .route("/auth", authRoutes({ data }))
    .route("/user", userRoutes({ data }))
    .route("/me", meRoutes({ data }))
    .route("/conversations", conversationRoutes({ data, log }))
    .route("/presets", presetRoutes({ data, notifyPresetUpdate }));

  const app = new Hono()
    .use(async (c, next) => {
      await next();
      if (c.res.status >= 400 && c.res.status < 500) {
        log.warn(
          { method: c.req.method, path: c.req.path, status: c.res.status },
          "Dashboard request failed",
        );
      }
    })
    .route("/api", api);

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    log.error(
      { err, method: c.req.method, path: c.req.path },
      "Dashboard request threw",
    );
    return c.json({ error: "Internal Server Error" }, 500);
  });

  if (staticDir) {
    app.use(async (c, next) => {
      if (
        !c.req.path.endsWith("/") &&
        !c.req.path.includes("..") &&
        isDirectory(path.join(staticDir, c.req.path))
      ) {
        const url = new URL(c.req.url);
        return c.redirect(`${url.pathname}/${url.search}`, 301);
      }
      return next();
    });
    app.use(
      serveStatic({
        root: staticDir,
        rewriteRequestPath: (requestPath) =>
          requestPath !== "/" && !requestPath.includes(".")
            ? `${requestPath}.html`
            : requestPath,
      }),
    );
    app.use(serveStatic({ root: staticDir }));
  }

  return app;
}

export type AppType = ReturnType<typeof createWebApp>;
