import { hc } from "hono/client";
import type { AppType } from "@desktop/main/webStack/web-app";

export const client = hc<AppType>("/");
