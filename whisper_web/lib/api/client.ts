import { hc } from "hono/client";
import type { AppType } from "@desktop/main/webStack/web-app";
import { getUserInfo } from "./user-info";

/** The desktop app serves the dashboard and its API from one origin, so every call is relative. */
export const client = hc<AppType>("/");

/** The `X-User-ID` header every route declares. The desktop reads it as the user, and the dashboard sends the stored user's id. */
export const userHeader = (): { "x-user-id"?: string } => {
  const uid = getUserInfo()?.uid;
  return uid ? { "x-user-id": uid } : {};
};
