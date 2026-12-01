import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { DEFAULT_USER_ID } from "@/main/db/default-user";

export const userHeader = zValidator(
  "header",
  z.object({ "x-user-id": z.string().optional() }).transform((headers) => ({
    headerUserId: headers["x-user-id"] || DEFAULT_USER_ID,
  })),
);

const pageNumber = ({
  whenMissing,
  whenNotANumber,
  bounded,
}: {
  whenMissing: number;
  whenNotANumber: number;
  bounded: (value: number) => number;
}) =>
  z
    .string()
    .optional()
    .transform((text) => {
      if (!text) return whenMissing;
      const value = parseInt(text, 10);
      return Number.isNaN(value) ? whenNotANumber : bounded(value);
    });

export const PageQuerySchema = z.object({
  limit: pageNumber({
    whenMissing: 10,
    whenNotANumber: 0,
    bounded: (limit) => Math.max(1, Math.min(limit, 50)),
  }),
  offset: pageNumber({
    whenMissing: 0,
    whenNotANumber: Number.POSITIVE_INFINITY,
    bounded: (offset) => Math.max(0, offset),
  }),
});

export function paged<T>({
  items,
  limit,
  offset,
}: {
  items: T[];
  limit: number;
  offset: number;
}) {
  const page = items.slice(offset, offset + limit);
  return {
    items: page,
    nextOffset:
      offset + page.length < items.length ? offset + page.length : null,
    total: items.length,
  };
}
