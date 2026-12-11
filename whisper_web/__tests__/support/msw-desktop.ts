import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { Session } from "@/lib/api/types";
import { createDashboardApp } from "@desktop/main/dashboard/dashboard-app";
import { SessionIdSchema } from "@desktop/shared/session-id";
import {
  createMemoryDashboardData,
  type MemoryDesktop,
  type SessionContent,
} from "@desktop-tests/support/memory-dashboard-data";

const NOW = Math.floor(Date.now() / 1000);

type DesktopUser = NonNullable<MemoryDesktop["user"]>;

export const makeUser = ({
  plan,
  ...fields
}: {
  uid?: string;
  display_name?: string;
  email?: string;
  plan?: string;
} = {}): DesktopUser => {
  const row = {
    uid: "user-1",
    display_name: "Test User",
    email: "test@example.com",
    created_at: NOW - 86_400,
    auto_update_enabled: 1,
    ...fields,
  };
  return plan ? { ...row, plan } : row;
};

export const makeMeeting = ({
  id,
  title,
  minutes = 30,
  hoursAgo = 1,
}: {
  id: string;
  title: string;
  minutes?: number;
  hoursAgo?: number;
}): Session => {
  const startedAt = NOW - hoursAgo * 3600;
  return {
    id: SessionIdSchema.parse(id),
    uid: "user-1",
    title,
    session_type: "listen",
    started_at: startedAt,
    ended_at: startedAt + minutes * 60,
    sync_state: "clean",
    updated_at: startedAt + minutes * 60,
  };
};

export const makeQuestion = ({
  id,
  title,
  hoursAgo = 1,
}: {
  id: string;
  title: string;
  hoursAgo?: number;
}): Session => ({
  id: SessionIdSchema.parse(id),
  uid: "user-1",
  title,
  session_type: "ask",
  started_at: NOW - hoursAgo * 3600,
  ended_at: null,
  sync_state: "clean",
  updated_at: NOW - hoursAgo * 3600,
});

type Desktop = MemoryDesktop & { mode: "electron" | "web" };

const initialState = (): Desktop => ({
  mode: "electron",
  user: makeUser(),
  presets: [],
  appendTexts: {},
  sessions: [],
  content: {},
});

export const desktop: Desktop = initialState();

export const resetDesktop = () => {
  Object.assign(desktop, initialState());
};

export type StoredSession = { session: Session } & SessionContent;

export const seedDetails = ({ session, ...content }: StoredSession) => {
  desktop.sessions.push(session);
  desktop.content[session.id] = content;
};

const app = createDashboardApp({
  data: createMemoryDashboardData(desktop),
  notifyPresetUpdate: () => undefined,
  log: { warn: () => undefined, error: () => undefined },
  staticDir: null,
});

const handlers = [
  http.all("/api/*", ({ request }) =>
    desktop.mode === "web"
      ? new HttpResponse("Not Found", { status: 404 })
      : app.fetch(request),
  ),
];
export const server = setupServer(...handlers);

export const holdApi = (path: string) =>
  http.get(path, () => delay("infinite"));

export const deferApi = ({
  path,
  when,
}: {
  path: string;
  when: (url: URL) => boolean;
}) => {
  const held: { url: URL; release: () => void; answered: Promise<void> }[] = [];
  server.use(
    http.get(path, ({ request }) => {
      const url = new URL(request.url);
      if (!when(url)) return app.fetch(request);
      const { promise, resolve } = Promise.withResolvers<void>();
      const response = promise.then(() => app.fetch(request));
      held.push({ url, release: resolve, answered: response.then(() => {}) });
      return response;
    }),
  );
  return {
    held,
    release: (match: (url: URL) => boolean) => {
      held.filter((request) => match(request.url)).forEach((r) => r.release());
    },
    settled: async () => {
      await Promise.all(held.map((request) => request.answered));
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
};

export const sentRequests: string[] = [];
server.events.on("request:start", ({ request }) => {
  sentRequests.push(`${request.method} ${request.url}`);
});
