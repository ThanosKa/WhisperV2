import { app } from "electron";
import path from "path";
import fs from "fs";
import { sqliteClient } from "./sqlite-client";
import { logger } from "@/main/logger/logger";

const log = logger.child({ module: "DatabaseInitializer" });

class DatabaseInitializer {
  isInitialized = false;
  readonly dbPath: string;
  readonly dataDir: string;
  readonly sourceDbPath: string;

  constructor() {
    const userDataPath = app.getPath("userData");
    this.dbPath = path.join(userDataPath, "whisper.db");
    this.dataDir = userDataPath;

    this.sourceDbPath = app.isPackaged
      ? path.join(process.resourcesPath, "data", "whisper.db")
      : path.join(app.getAppPath(), "data", "whisper.db");
  }

  ensureDatabaseExists(): void {
    if (!fs.existsSync(this.dbPath)) {
      log.info(
        { dbPath: this.dbPath },
        "Database not found, preparing to create a new one",
      );

      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }

      if (fs.existsSync(this.sourceDbPath)) {
        try {
          fs.copyFileSync(this.sourceDbPath, this.dbPath);
          log.info({ dbPath: this.dbPath }, "Bundled database copied");
        } catch (err) {
          log.error(
            { err, sourceDbPath: this.sourceDbPath },
            "Failed to copy bundled database",
          );
        }
      } else {
        log.info("No bundled database found, a fresh one will be created");
      }
    }
  }

  async initialize(): Promise<boolean> {
    if (this.isInitialized) {
      log.info("Already initialized");
      return true;
    }

    try {
      this.ensureDatabaseExists();

      sqliteClient.connect(this.dbPath);

      sqliteClient.initTables();

      sqliteClient.cleanupEmptySessions();

      this.isInitialized = true;
      log.info({ dbPath: this.dbPath }, "Database initialized");
      return true;
    } catch (err) {
      log.error({ err, dbPath: this.dbPath }, "Database initialization failed");
      this.isInitialized = false;
      throw err;
    }
  }

  close(): void {
    sqliteClient.close();
    this.isInitialized = false;
    log.info("Database connection closed");
  }
}

export const databaseInitializer = new DatabaseInitializer();
