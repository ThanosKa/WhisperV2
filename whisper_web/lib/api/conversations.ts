import { client } from "./client";
import type { ConversationStats, SessionDetails, SessionPage } from "./types";

export const searchConversationsPage = async (params: {
  query: string;
  scope: "title" | "all";
  offset: number;
  limit: number;
}): Promise<SessionPage> => {
  const { query, scope, offset, limit } = params;

  const response = await client.api.conversations.search.page.$get({
    query: {
      q: query,
      scope,
      offset: String(offset),
      limit: String(limit),
    },
  });
  if (!response.ok) {
    throw new Error("Failed to search conversations (page)");
  }
  return response.json();
};

export const getMeetingsPage = async ({
  offset,
  limit,
}: {
  offset: number;
  limit: number;
}): Promise<SessionPage> => {
  const response = await client.api.conversations.meetings.$get({
    query: { offset: String(offset), limit: String(limit) },
  });
  if (!response.ok) throw new Error("Failed to fetch meetings page");
  return response.json();
};

export const getQuestionsPage = async ({
  offset,
  limit,
}: {
  offset: number;
  limit: number;
}): Promise<SessionPage> => {
  const response = await client.api.conversations.questions.$get({
    query: { offset: String(offset), limit: String(limit) },
  });
  if (!response.ok) throw new Error("Failed to fetch questions page");
  return response.json();
};

export const getConversationStats = async (): Promise<ConversationStats> => {
  const response = await client.api.conversations.stats.$get();
  if (!response.ok) throw new Error("Failed to fetch conversation stats");
  return response.json();
};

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
