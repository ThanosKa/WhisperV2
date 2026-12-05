import type Database from "better-sqlite3";
import { z } from "zod";

const ColumnsSchema = z.array(
  z.object({
    name: z.string(),
    notnull: z.number(),
    dflt_value: z.string().nullable(),
  }),
);

export type Column = z.infer<typeof ColumnsSchema>[number];

export const tableColumns = ({
  db,
  table,
}: {
  db: Database.Database;
  table: string;
}): Column[] =>
  ColumnsSchema.parse(db.prepare(`PRAGMA table_info("${table}")`).all());
