import { Hono } from "hono";
import type { DashboardData } from "@/main/webStack/dashboard-data";

export function authRoutes({ data }: { data: DashboardData }) {
  return new Hono().get("/status", (c) => {
    const user = data.profile();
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
