import { Hono } from "hono";
import type { DesktopData } from "@/main/webStack/desktop-data";

export function authRoutes({ data }: { data: DesktopData }) {
  return new Hono().get("/status", (c) => {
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
  });
}
