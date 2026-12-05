import type Database from "better-sqlite3";
import { baseline } from "./001-baseline";

export type Migration = {
  name: string;
  up: (db: Database.Database) => void;
};

export const migrations: readonly Migration[] = [baseline];
