import { z } from "zod";
import type { ReadCurrentUser } from "@/main/auth/current-user";
import { sessionOf } from "@/main/agent/agent-client";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Fetch } from "@/main/whisper-app/whisper-app-fetch";
import type { Windows } from "@/main/window/window-manager";
import type { CreditsAfterCall } from "@/shared/agent-contract";
import { CreditsSchema, type Credits } from "@/shared/credits";

const log = logger.child({ module: "Credits" });

const ReplySchema = z.object({ success: z.literal(true), data: CreditsSchema });

export type CreditsStore = ReturnType<typeof createCredits>;

export function createCredits({
  apiBaseUrl,
  fetch,
  currentUser,
  windows,
}: {
  apiBaseUrl: string;
  fetch: Fetch;
  currentUser: ReadCurrentUser;
  windows: Pick<Windows, "broadcast">;
}) {
  let current: Credits | null = null;
  let readFor: string | null = null;
  let latestRead = 0;

  const publish = (next: Credits | null) => {
    current = next;
    windows.broadcast({ channel: "credits:changed", args: [next] });
  };

  async function read(sessionUuid: string): Promise<Credits | null> {
    let response: Response;
    try {
      response = await fetch(`${apiBaseUrl}/api/credits`, {
        headers: { "X-Session-UUID": sessionUuid },
      });
    } catch (error) {
      log.warn({ err: errorMessage(error) }, "Credits read failed");
      return null;
    }
    if (!response.ok) {
      log.warn({ status: response.status }, "Credits read refused");
      return null;
    }
    const reply = ReplySchema.safeParse(
      await response.json().catch(() => null),
    );
    if (!reply.success) {
      log.warn("Credits reply unreadable");
      return null;
    }
    return reply.data.data;
  }

  async function refresh(): Promise<void> {
    const thisRead = ++latestRead;
    const session = sessionOf(currentUser);
    if (session.kind === "signedOut") {
      readFor = null;
      publish(null);
      return;
    }
    if (session.sessionUuid !== readFor) {
      readFor = session.sessionUuid;
      if (current !== null) publish(null);
    }
    const credits = await read(session.sessionUuid);
    if (credits !== null && thisRead === latestRead) publish(credits);
  }

  return {
    get: (): Credits | null => current,
    refresh,
    afterCall: ({ balance }: CreditsAfterCall) => {
      publish({ balance, grants: current?.grants ?? [] });
      void refresh();
    },
  };
}
