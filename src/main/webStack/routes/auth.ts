import { Hono } from "hono";
import { answerOrFail } from "@/main/webStack/answer-or-fail";
import type {
  DesktopData,
  WebAppDependencies,
} from "@/main/webStack/desktop-data";
import { userHeader } from "@/main/webStack/inputs";

export function authRoutes({
  data,
  log,
}: {
  data: DesktopData;
  log: WebAppDependencies["log"];
}) {
  return new Hono().get("/status", userHeader, (c) =>
    answerOrFail({
      log,
      message: "Failed to get auth status",
      context: c.req.valid("header"),
      run: () => {
        const user = data.userProfile();
        if (!user) {
          return c.json({ error: "Default user not initialized" }, 500);
        }
        return c.json(
          {
            authenticated: true,
            user: { id: user.uid, name: user.display_name },
          },
          200,
        );
      },
      fail: () => c.json({ error: "Failed to retrieve auth status" }, 500),
    }),
  );
}
