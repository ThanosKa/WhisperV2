import { Hono } from "hono";
import type { DesktopData } from "@/main/webStack/desktop-data";

export function userRoutes({ data }: { data: DesktopData }) {
  return new Hono().get("/profile", (c) => {
    const user = data.userProfile();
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
