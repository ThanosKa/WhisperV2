import { app } from "electron";
import { startSingleInstance } from "./single-instance";

void startSingleInstance({
  app,
  exit: (code) => process.exit(code),
  loadApp: () => import("./"),
}).catch((error: unknown) => {
  process.nextTick(() => {
    throw error;
  });
});
