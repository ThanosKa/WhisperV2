import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { nowSeconds } from "@/main/db/now-seconds";
import type { SessionRow } from "@/main/db/repositories/session";
import type {
  DesktopData,
  WebAppDependencies,
} from "@/main/webStack/desktop-data";
import { PageQuerySchema, paged } from "@/main/webStack/inputs";

const SessionParamSchema = z.object({ session_id: SessionIdSchema });

const RenameBodySchema = z.looseObject({ title: z.string().min(1) });

const SearchScopeSchema = z
  .string()
  .optional()
  .transform((scope) => (scope || "title").trim().toLowerCase())
  .pipe(z.enum(["title", "all"]).catch("title"));

const SearchPageQuerySchema = PageQuerySchema.extend({
  q: z.string().optional(),
  scope: SearchScopeSchema,
}).transform((query) => ({
  ...query,
  q: (query.q || "").trim().toLowerCase(),
}));

const includesText = ({
  text,
  needle,
}: {
  text: string | null;
  needle: string;
}) => (text || "").toLowerCase().includes(needle);

export function conversationRoutes({
  data,
  repositories,
  log,
}: { data: DesktopData } & Pick<WebAppDependencies, "repositories" | "log">) {
  const detailsOrNull = (sessionId: SessionId) => {
    try {
      return data.sessionDetails(sessionId);
    } catch (err) {
      log.warn({ err, sessionId }, "Failed to load session details");
      return null;
    }
  };

  const summaryMatches = ({
    sessions,
    needle,
  }: {
    sessions: SessionRow[];
    needle: string;
  }) =>
    new Set(
      sessions
        .filter((s) => s.session_type === "listen")
        .filter((s) => {
          const summary = detailsOrNull(s.id)?.summary;
          return (
            !!summary &&
            (includesText({ text: summary.tldr, needle }) ||
              includesText({ text: summary.text, needle }))
          );
        })
        .map((s) => s.id),
    );

  const ofType = (type: "listen" | "ask") =>
    data.sessions().filter((s) => s.session_type === type);

  return new Hono()
    .get("/meetings", zValidator("query", PageQuerySchema), (c) =>
      c.json(paged({ items: ofType("listen"), ...c.req.valid("query") }), 200),
    )
    .get("/questions", zValidator("query", PageQuerySchema), (c) =>
      c.json(paged({ items: ofType("ask"), ...c.req.valid("query") }), 200),
    )
    .put(
      "/:session_id",
      zValidator("param", SessionParamSchema),
      zValidator("json", RenameBodySchema, (result, c) => {
        if (!result.success) return c.json({ error: "title is required" }, 400);
      }),
      (c) => {
        const { session_id: sessionId } = c.req.valid("param");
        if (!data.ownSession({ sessionId, action: "rename" })) {
          return c.json({ success: false, error: "Unauthorized" }, 200);
        }
        return c.json(
          repositories.session.updateTitle({
            id: sessionId,
            title: c.req.valid("json").title,
          }),
          200,
        );
      },
    )
    .delete("/:session_id", zValidator("param", SessionParamSchema), (c) => {
      const { session_id: sessionId } = c.req.valid("param");
      if (data.ownSession({ sessionId, action: "delete" })) {
        repositories.session.deleteWithRelatedData(sessionId);
      }
      return c.json({ message: "Session deleted successfully" }, 200);
    })
    .get("/stats", (c) => {
      const sessions = data.sessions();
      const now = nowSeconds();
      const totalMeetingSeconds = sessions
        .filter((s) => s.session_type === "listen")
        .reduce(
          (sum, s) =>
            s.started_at
              ? sum + Math.max(0, (s.ended_at || now) - s.started_at)
              : sum,
          0,
        );
      const totalQuestions = sessions.reduce(
        (sum, s) =>
          sum +
          (detailsOrNull(s.id)?.ai_messages.filter((m) => m.role === "user")
            .length ?? 0),
        0,
      );
      return c.json({ totalMeetingSeconds, totalQuestions }, 200);
    })
    .get("/search/page", zValidator("query", SearchPageQuerySchema), (c) => {
      const { q, scope, limit, offset } = c.req.valid("query");
      const sessions = data.sessions();
      const page = (items: SessionRow[]) => paged({ items, limit, offset });

      switch (scope) {
        case "all": {
          if (!q) return c.json(page(sessions), 200);
          const bySummary = summaryMatches({ sessions, needle: q });
          return c.json(
            page(
              sessions.filter(
                (s) =>
                  includesText({ text: s.title, needle: q }) ||
                  bySummary.has(s.id),
              ),
            ),
            200,
          );
        }
        case "title":
          if (!q) return c.json(page([]), 200);
          return c.json(
            page(
              sessions.filter((s) =>
                includesText({ text: s.title, needle: q }),
              ),
            ),
            200,
          );
      }
    })
    .get("/:session_id", zValidator("param", SessionParamSchema), (c) => {
      const details = data.sessionDetails(c.req.valid("param").session_id);
      if (!details) {
        return c.json({ error: "Session not found" }, 404);
      }
      return c.json(details, 200);
    });
}
