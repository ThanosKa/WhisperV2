import { Hono } from "hono";
import type { DashboardData } from "@/main/webStack/dashboard-data";

export function userRoutes({ data }: { data: DashboardData }) {
  return new Hono().get("/profile", (c) => {
    const user = data.profile();
    if (!user) {
      return c.json(
        {
          error: "User not found",
          details:
            "User profile not found in local database. Authentication may be required.",
        },
        404,
      );
    }
    return c.json(user, 200);
  });
}
