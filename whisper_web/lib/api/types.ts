import type { InferResponseType } from "hono/client";
import type { client } from "./client";

// The dashboard's data types, read off the routes of the desktop app's web stack: a route that changes shape
// breaks the pages that use it at type-check.

export type SessionDetails = InferResponseType<
  (typeof client.api.conversations)[":session_id"]["$get"],
  200
>;
export type Session = SessionDetails["session"];
export type Transcript = SessionDetails["transcripts"][number];
export type AiMessage = SessionDetails["ai_messages"][number];
export type Summary = NonNullable<SessionDetails["summary"]>;

export type ConversationStats = InferResponseType<
  typeof client.api.conversations.stats.$get,
  200
>;

export type PromptPreset = InferResponseType<
  typeof client.api.presets.$get,
  200
>[number];

/** One page of sessions, as the paged routes (meetings, questions, search page) answer it. */
export type SessionPage = InferResponseType<
  typeof client.api.conversations.meetings.$get,
  200
>;

export type { UserProfile } from "./user-info";
