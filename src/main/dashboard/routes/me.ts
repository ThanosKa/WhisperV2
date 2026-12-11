import { Hono } from "hono";
import type { DashboardData } from "@/main/dashboard/dashboard-data";

export function meRoutes({ data }: { data: DashboardData }) {
  return new Hono().get("/", (c) => {
    const profile = data.profile();
    if (!profile) return c.json({ kind: "signedOut" as const }, 200);
    return c.json({ kind: "signedIn" as const, user: profile }, 200);
  });
}
