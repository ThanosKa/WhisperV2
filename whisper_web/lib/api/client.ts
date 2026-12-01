import { hc } from "hono/client";
import type { AppType } from "@desktop/main/webStack/web-app";
import { getUserInfo } from "./user-info";

export const client = hc<AppType>("/");

export const userHeader = (): { "x-user-id"?: string } => {
  const uid = getUserInfo()?.uid;
  return uid ? { "x-user-id": uid } : {};
};
