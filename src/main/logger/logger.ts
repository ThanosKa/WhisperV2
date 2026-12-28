import { app } from "electron";
import { pino, type DestinationStream, type Level, type Logger } from "pino";
import { build as prettyStream } from "pino-pretty";
import { env } from "@/main/config/env";

export type { Logger };

type LoggerOptions = {
  level: Level | "silent";
  pretty: boolean;
  destination?: DestinationStream;
};

export function createLogger({
  level,
  pretty,
  destination,
}: LoggerOptions): Logger {
  const stream = pretty
    ? prettyStream({ sync: true, destination: destination ?? 1 })
    : (destination ?? pino.destination({ dest: 1, sync: true }));
  return pino({ level }, stream);
}

const level = (): LoggerOptions["level"] => {
  if (env.NODE_ENV === "test") return "silent";
  return app.isPackaged ? "info" : "debug";
};

export const logger = createLogger({ level: level(), pretty: !app.isPackaged });
