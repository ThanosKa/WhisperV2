import { hc } from "hono/client";
import type { AppType } from "@desktop/main/dashboard/dashboard-app";

export const client = hc<AppType>("/");
