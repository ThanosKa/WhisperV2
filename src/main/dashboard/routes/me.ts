import { Hono } from "hono";
import type { DashboardData } from "@/main/dashboard/dashboard-data";

export function meRoutes({ data }: { data: DashboardData }) {
  return new Hono().get("/", (c) => {
    const profile = data.profile();
    if (!profile) return c.json({ kind: "signedOut" as const }, 200);
    const { uid, display_name, email } = profile;
    const plan = "plan" in profile ? profile.plan : null;
    return c.json(
      { kind: "signedIn" as const, user: { uid, display_name, email, plan } },
      200,
    );
  });
}
