import { parseResponse } from "hono/client";
import { client } from "./client";
import type { SessionDetails } from "./types";

const pageQuery = ({ offset, limit }: { offset: number; limit: number }) => ({
  offset: String(offset),
  limit: String(limit),
});

export const searchConversationsPage = ({
  query,
  scope,
  ...page
}: {
  query: string;
  scope: "title" | "all";
  offset: number;
  limit: number;
}) =>
  parseResponse(
    client.api.conversations.search.page.$get({
      query: { q: query, scope, ...pageQuery(page) },
    }),
  );

export const getMeetingsPage = (page: { offset: number; limit: number }) =>
  parseResponse(
    client.api.conversations.meetings.$get({ query: pageQuery(page) }),
  );

export const getQuestionsPage = (page: { offset: number; limit: number }) =>
  parseResponse(
    client.api.conversations.questions.$get({ query: pageQuery(page) }),
  );

export const getConversationStats = () =>
  parseResponse(client.api.conversations.stats.$get());

export const getSessionDetails = async (
  sessionId: string,
): Promise<SessionDetails | null> => {
  const response = await client.api.conversations[":session_id"].$get({
    param: { session_id: sessionId },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Failed to fetch session details");
  return response.json();
};

export const updateSessionTitle = async ({
  sessionId,
  title,
}: {
  sessionId: string;
  title: string;
}): Promise<"renamed" | "notFound"> => {
  const response = await client.api.conversations[":session_id"].$put({
    param: { session_id: sessionId },
    json: { title },
  });
  if (response.status === 404) return "notFound";
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to update title: ${response.status} ${text}`);
  }
  return "renamed";
};

export const deleteSession = async (
  sessionId: string,
): Promise<"deleted" | "notFound"> => {
  const response = await client.api.conversations[":session_id"].$delete({
    param: { session_id: sessionId },
  });
  if (response.status === 404) return "notFound";
  if (!response.ok) throw new Error("Failed to delete session");
  return "deleted";
};
