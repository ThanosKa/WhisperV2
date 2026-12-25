// Stands in for src/main/logger/logger.ts, which imports electron.
// The bundle step aliases "@/main/logger/logger" to this file.
import { pino, type Logger } from "pino";

export type { Logger };

export const logger = pino({ level: "silent" });
