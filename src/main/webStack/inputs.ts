import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { DEFAULT_USER_ID } from "@/main/db/default-user";

// The inputs that several routes share, parsed with zod through Hono's validator.

/**
 * The dashboard's `X-User-ID` header, `default_user` when it is missing (backend_node's
 * `identifyUser`). Routes log it; whose data comes back is still the signed-in user's.
 */
export const userHeader = zValidator(
  "header",
  z.object({ "x-user-id": z.string().optional() }).transform((headers) => ({
    headerUserId: headers["x-user-id"] || DEFAULT_USER_ID,
  })),
);

/**
 * One paging number as backend_node read it: `parseInt` of the text (so `5abc` is 5), `whenMissing`
 * for no text, then `bounded`. Text that is no number at all reads as `whenNotANumber`, the value
 * that gives backend_node's answer to the `NaN` it computed.
 */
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

/**
 * backend_node's paging: `limit` 1-50 (default 10), `offset` from 0 (default 0). A `limit` that is no
 * number reads as 0, which answers no rows; an `offset` that is no number reads as past the end,
 * which answers no rows and no next page.
 */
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

/** One page of `items`, with `nextOffset` null on the last page. */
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
