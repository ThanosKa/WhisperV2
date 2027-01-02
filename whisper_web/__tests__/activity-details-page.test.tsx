import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import SessionDetailsPage from "@/app/activity/details/page";
import type { AiMessage, Transcript } from "@/lib/api/types";
import { SessionIdSchema } from "@desktop/shared/session-id";
import { ClientLayout } from "@/components/layout/client-layout";
import {
  deferApi,
  desktop,
  makeMeeting,
  makeQuestion,
  makeUser,
  seedDetails,
  sentRequests,
  server,
  type StoredSession,
} from "./support/msw-desktop";
import { navigation } from "./support/navigation";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const openAt = (sessionId: string) =>
  renderPage(
    `/activity/details?sessionId=${sessionId}`,
    <SessionDetailsPage />,
  );

const NOW = Math.floor(Date.now() / 1000);
const SESSION_ID = SessionIdSchema.parse("session-1");

const makeAiMessage = ({
  id,
  role,
  content,
}: {
  id: string;
  role: AiMessage["role"];
  content: string;
}): AiMessage => ({
  id,
  session_id: SESSION_ID,
  sent_at: NOW,
  role,
  content,
  tokens: null,
  model: null,
  created_at: NOW,
});

const makeTranscript = ({
  id,
  speaker,
  text,
}: {
  id: string;
  speaker: string;
  text: string;
}): Transcript => ({
  id,
  session_id: SESSION_ID,
  start_at: NOW,
  end_at: null,
  speaker,
  text,
  lang: null,
  created_at: NOW,
});

const finishedMeeting = (): StoredSession => ({
  session: makeMeeting({ id: "session-1", title: "Team Sync" }),
  transcripts: [
    makeTranscript({ id: "t1", speaker: "Alice", text: "Shall we start?" }),
  ],
  ai_messages: [
    makeAiMessage({ id: "m1", role: "user", content: "What did we decide?" }),
    makeAiMessage({
      id: "m2",
      role: "assistant",
      content: "You decided to ship on Friday.",
    }),
  ],
  summary: {
    session_id: SESSION_ID,
    generated_at: NOW,
    model: null,
    text: "Full summary",
    tldr: "The team agreed on the launch plan.",
    bullet_json: JSON.stringify(["Launch on Friday"]),
    action_json: JSON.stringify(["Write the announcement"]),
    tokens_used: null,
    updated_at: NOW,
  },
  insights: null,
});

const open = (details: StoredSession) => {
  seedDetails(details);
  return openAt(details.session.id);
};

describe("SessionDetailsPage", () => {
  beforeEach(() => {
    desktop.user = makeUser();
  });

  it("shows a loading state, then the session title and its kind", async () => {
    open(finishedMeeting());

    expect(await screen.findByText("Loading...")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Team Sync" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Meeting")).toBeInTheDocument();
  });

  it("shows the summary, key points and action items of a finished meeting", async () => {
    open(finishedMeeting());

    expect(
      await screen.findByText("The team agreed on the launch plan."),
    ).toBeInTheDocument();
    expect(screen.getByText("Key points")).toBeInTheDocument();
    expect(screen.getByText("Launch on Friday")).toBeInTheDocument();
    expect(screen.getByText("Action items")).toBeInTheDocument();
    expect(screen.getByText("Write the announcement")).toBeInTheDocument();
  });

  it.each(["not json", JSON.stringify([{ topic: "Launch" }])])(
    "S6: shows the rest of a finished meeting when its key points are stored as %s",
    async (broken) => {
      const details = finishedMeeting();
      if (details.summary) details.summary.bullet_json = broken;
      open(details);

      expect(
        await screen.findByText("The team agreed on the launch plan."),
      ).toBeInTheDocument();
      expect(screen.queryByText("Key points")).not.toBeInTheDocument();
      expect(screen.getByText("Write the announcement")).toBeInTheDocument();
    },
  );

  it("says a finished meeting has no summary when its summary is blank", async () => {
    const details = finishedMeeting();
    if (details.summary) {
      details.summary.tldr = null;
      details.summary.bullet_json = JSON.stringify([{ topic: "Launch" }]);
      details.summary.action_json = "[]";
    }
    open(details);

    expect(
      await screen.findByText("This session has no summary."),
    ).toBeInTheDocument();
  });

  it("names a session whose title is only spaces by its kind and day", async () => {
    const details = finishedMeeting();
    details.session = { ...details.session, title: "   " };
    open(details);

    expect(
      await screen.findByRole("heading", { level: 1, name: /^Meeting - / }),
    ).toBeInTheDocument();
  });

  it("shows a placeholder while a meeting is still running and has no insights", async () => {
    const details = finishedMeeting();
    details.session = { ...details.session, ended_at: null };
    desktop.live = details.session.id;
    open(details);

    expect(
      await screen.findByText(
        "Summary will appear here once the session is complete.",
      ),
    ).toBeInTheDocument();
  });

  it("merges the insights of a running meeting, without repeats", async () => {
    const details = finishedMeeting();
    details.session = { ...details.session, ended_at: null };
    desktop.live = details.session.id;
    const insight = ({
      round,
      summary,
      actions,
    }: {
      round: number;
      summary: string[];
      actions: string[];
    }): NonNullable<StoredSession["insights"]>[number] => {
      const payload = { summary, actions, followUps: [], sections: [] };
      return {
        id: `insight-${round}`,
        session_id: SESSION_ID,
        analysis_round: round,
        payload_json: JSON.stringify(payload),
        created_at: NOW,
        payload,
      };
    };
    details.insights = [
      insight({ round: 1, summary: ["Point A"], actions: ["Do X"] }),
      insight({ round: 2, summary: ["Point A", "Point B"], actions: ["Do Y"] }),
    ];
    open(details);

    expect(await screen.findByText("Point B")).toBeInTheDocument();
    expect(screen.getAllByText("Point A")).toHaveLength(1);
    expect(screen.getByText("Do X")).toBeInTheDocument();
    expect(screen.getByText("Do Y")).toBeInTheDocument();
  });

  it("pairs each question with its answer in the Q&A list", async () => {
    open(finishedMeeting());

    expect(await screen.findByText("Your Question")).toBeInTheDocument();
    expect(screen.getByText("What did we decide?")).toBeInTheDocument();
    expect(screen.getByText("AI Response")).toBeInTheDocument();
    expect(
      await screen.findByText("You decided to ship on Friday."),
    ).toBeInTheDocument();
  });

  it("S7: a question with no answer of its own gets no answer in the Q&A list", async () => {
    const meeting = finishedMeeting();
    meeting.ai_messages = [
      makeAiMessage({ id: "m1", role: "user", content: "Q1" }),
      makeAiMessage({ id: "m2", role: "user", content: "Q2" }),
      makeAiMessage({ id: "m3", role: "assistant", content: "A2" }),
    ];
    open(meeting);

    expect(await screen.findAllByText("Your Question")).toHaveLength(2);
    expect(screen.getAllByText("Q2")).toHaveLength(1);
    expect(screen.getAllByText("AI Response")).toHaveLength(1);
    expect(await screen.findByText("A2")).toBeInTheDocument();
  });

  it("says No answer under a question that got none, in the Q&A list", async () => {
    const meeting = finishedMeeting();
    meeting.ai_messages = [
      makeAiMessage({ id: "m1", role: "user", content: "Q1" }),
      makeAiMessage({ id: "m2", role: "user", content: "Q2" }),
      makeAiMessage({ id: "m3", role: "assistant", content: "A2" }),
    ];
    open(meeting);

    const first = (await screen.findByText("Q1")).closest("li");
    const second = screen.getByText("Q2").closest("li");
    if (!first || !second) throw new Error("No Q&A rows");
    expect(within(first).getByText("No answer")).toBeInTheDocument();
    expect(within(second).queryByText("No answer")).not.toBeInTheDocument();
  });

  it("opens a session of 45 questions on the first 20, with the rest behind Show more", async () => {
    const user = userEvent.setup();
    const meeting = finishedMeeting();
    meeting.ai_messages = Array.from({ length: 45 }, (_, index) =>
      makeAiMessage({
        id: `q${index}`,
        role: "user",
        content: `Asked ${index + 1}`,
      }),
    );
    open(meeting);

    expect(await screen.findByText("Asked 20")).toBeInTheDocument();
    expect(screen.queryByText("Asked 21")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Show more questions (25 left)" }),
    );

    expect(await screen.findByText("Asked 40")).toBeInTheDocument();
    expect(screen.queryByText("Asked 41")).not.toBeInTheDocument();
  });

  it("leaves out lines that hold only noise, and an answer to no question", async () => {
    const meeting = finishedMeeting();
    meeting.transcripts = [
      makeTranscript({ id: "t1", speaker: "Alice", text: "Hello" }),
      makeTranscript({ id: "t2", speaker: "Alice", text: "<noise>" }),
      makeTranscript({ id: "t3", speaker: "Bob", text: "  " }),
    ];
    meeting.ai_messages = [
      makeAiMessage({ id: "a1", role: "assistant", content: "Stray" }),
    ];
    open(meeting);

    expect(await screen.findByText("1 line")).toBeInTheDocument();
    expect(screen.queryByText("0 questions")).not.toBeInTheDocument();
  });

  it("copies a question and its answer from the Q&A list", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    const qa = (await screen.findByRole("heading", { name: "Q&A" })).closest(
      '[data-slot="panel"]',
    );
    if (!(qa instanceof HTMLElement)) throw new Error("No Q&A section");
    const [copyQuestion, copyAnswer] = within(qa).getAllByRole("button");
    if (!copyQuestion || !copyAnswer) throw new Error("No copy buttons");

    await user.click(copyQuestion);
    expect(await navigator.clipboard.readText()).toBe("What did we decide?");
    await waitFor(() =>
      expect(copyQuestion.querySelector(".lucide-check")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Copied to clipboard")).not.toBeInTheDocument();

    await user.click(copyAnswer);
    expect(await navigator.clipboard.readText()).toBe(
      "You decided to ship on Friday.",
    );
  });

  it("copies a transcript line from the sidebar without its speech tags", async () => {
    const user = userEvent.setup();
    const meeting = finishedMeeting();
    meeting.transcripts = [
      makeTranscript({
        id: "t1",
        speaker: "Alice",
        text: "Shall we start?<end>",
      }),
    ];
    open(meeting);

    await user.click(
      await screen.findByRole("button", { name: /^Transcript/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Copy message" }),
    );

    expect(await navigator.clipboard.readText()).toBe("Shall we start?");
  });

  it("Y8: shows a check after a copy from the sidebar, without a toast", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(
      await screen.findByRole("button", { name: /^Transcript/ }),
    );
    const copy = await screen.findByRole("button", { name: "Copy message" });
    await user.click(copy);

    await waitFor(() =>
      expect(copy.querySelector(".lucide-check")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Copied to clipboard")).not.toBeInTheDocument();
  });

  it("Y8: says it could not copy when the clipboard refuses a copy from the sidebar", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new Error("denied"),
    );
    open(finishedMeeting());

    await user.click(
      await screen.findByRole("button", { name: /^Transcript/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Copy message" }),
    );

    expect(
      await screen.findByText("Could not copy to clipboard"),
    ).toBeInTheDocument();
  });

  it("shows the day, time and kind of the session in the header", async () => {
    const meeting = finishedMeeting();
    const startedAt = new Date((meeting.session.started_at ?? 0) * 1000);
    open(meeting);

    await screen.findByRole("heading", { level: 1, name: "Team Sync" });
    expect(
      screen.getByText(
        startedAt.toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        startedAt.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Meeting")).toBeInTheDocument();
  });

  it("Y6: names an untitled session by its kind and day, as its card does", async () => {
    const meeting = finishedMeeting();
    meeting.session = { ...meeting.session, title: null };
    const day = new Date(
      (meeting.session.started_at ?? 0) * 1000,
    ).toLocaleDateString("en-US", { dateStyle: "medium" });
    open(meeting);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: `Meeting - ${day}`,
      }),
    ).toBeInTheDocument();
  });

  it("Y6: shows no 1970 date for a session with no start time", async () => {
    const meeting = finishedMeeting();
    meeting.session = { ...meeting.session, title: null, started_at: null };
    open(meeting);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Meeting" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/1969|1970/)).not.toBeInTheDocument();
  });

  it("shows a question session without the summary or the transcript card", async () => {
    open({
      session: makeQuestion({ id: "session-1", title: "Quick question" }),
      transcripts: [],
      ai_messages: [
        makeAiMessage({
          id: "m1",
          role: "user",
          content: "How tall is Everest?",
        }),
      ],
      summary: null,
      insights: null,
    });

    expect(await screen.findByText("How tall is Everest?")).toBeInTheDocument();
    expect(screen.getByText("Question")).toBeInTheDocument();
    expect(screen.queryByText("Summary")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Transcript/ }),
    ).not.toBeInTheDocument();
  });

  it("opens the transcript sidebar from the timeline card", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    expect(await screen.findByText("1 line")).toBeInTheDocument();
    expect(screen.getAllByText("1 question")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /^Transcript/ }));

    expect(await screen.findByText("Shall we start?")).toBeInTheDocument();
  });

  it("filters the transcript in the sidebar by speaker", async () => {
    const user = userEvent.setup();
    const meeting = finishedMeeting();
    meeting.transcripts = [
      makeTranscript({ id: "t1", speaker: "Alice", text: "Shall we start?" }),
      makeTranscript({ id: "t2", speaker: "Bob", text: "Yes, go ahead." }),
    ];
    open(meeting);

    await user.click(
      await screen.findByRole("button", { name: /^Transcript/ }),
    );
    const filter = await screen.findByRole("combobox");
    expect(filter).toHaveTextContent("All speakers");
    expect(screen.getByText("Yes, go ahead.")).toBeInTheDocument();

    await user.click(filter);
    await user.click(await screen.findByRole("option", { name: "Alice" }));

    await waitFor(() =>
      expect(screen.queryByText("Yes, go ahead.")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Shall we start?")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveTextContent("Alice");
  });

  it("says the session was not found when the desktop does not know it", async () => {
    openAt("missing");

    expect(await screen.findByText("Session not found")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Return to activity" }),
    ).toHaveAttribute("href", "/activity");
  });

  it("A03: says the session could not load, not that it was not found, when the read fails, and loads it on Try again", async () => {
    const user = userEvent.setup();
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    server.use(
      http.get(
        "/api/conversations/:id",
        () => new HttpResponse(null, { status: 500 }),
        { once: true },
      ),
    );
    open(finishedMeeting());

    expect(
      await screen.findByText("Could not load this session."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Session not found")).not.toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledWith(
      "Failed to load session details",
      expect.any(Error),
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Team Sync" }),
    ).toBeInTheDocument();
  });

  it("A01: says the session was not found when the address has no session id", async () => {
    renderPage("/activity/details", <SessionDetailsPage />);

    expect(await screen.findByText("Session not found")).toBeInTheDocument();
  });

  it("shows the session the user opened last, when the one they left answers late", async () => {
    seedDetails(finishedMeeting());
    seedDetails({
      ...finishedMeeting(),
      session: makeMeeting({ id: "session-2", title: "Launch Review" }),
    });
    const first = deferApi({
      path: "/api/conversations/:id",
      when: (url) => url.pathname.endsWith("/session-1"),
    });
    const { rerender } = openAt("session-1");
    await waitFor(() => expect(first.held).toHaveLength(1));

    navigation.search = new URLSearchParams({ sessionId: "session-2" });
    rerender(
      <ClientLayout>
        <SessionDetailsPage />
      </ClientLayout>,
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Launch Review" }),
    ).toBeInTheDocument();
    first.release(() => true);
    await first.settled();

    expect(
      screen.getByRole("heading", { level: 1, name: "Launch Review" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Team Sync")).not.toBeInTheDocument();
  });

  it("does not report a missing session as an error", async () => {
    const consoleError = vi.spyOn(console, "error");
    openAt("missing");

    expect(await screen.findByText("Session not found")).toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("sends the user to login when the desktop has no signed-in user", async () => {
    desktop.user = null;

    open(finishedMeeting());

    await waitFor(() => expect(navigation.visited).toEqual(["/login"]));
  });

  it("renames the session", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const input = screen.getByPlaceholderText("Enter title...");
    await user.clear(input);
    await user.type(input, "Launch Sync");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Launch Sync" }),
    ).toBeInTheDocument();
    expect(
      sentRequests.some(
        (request) =>
          request.startsWith("PUT ") &&
          request.endsWith("/api/conversations/session-1"),
      ),
    ).toBe(true);
  });

  it("tells the user the title was updated, in a notification", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Edit" }));
    await user.type(screen.getByPlaceholderText("Enter title..."), " 2");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Title updated")).toBeInTheDocument();
  });

  it.each([
    ["deleted in another window", () => (desktop.sessions = [])],
    [
      "now another user's",
      () =>
        (desktop.sessions = desktop.sessions.map((s) => ({
          ...s,
          uid: "user-2",
        }))),
    ],
  ])(
    "S5: says the session was not found when it is renamed after it was %s",
    async (_, takeAway) => {
      const user = userEvent.setup();
      open(finishedMeeting());

      await user.click(await screen.findByRole("button", { name: "Edit" }));
      takeAway();
      await user.type(screen.getByPlaceholderText("Enter title..."), " 2");
      await user.click(screen.getByRole("button", { name: "Save" }));

      expect(await screen.findByText("Session not found")).toBeInTheDocument();
      expect(screen.queryByText("Title updated")).not.toBeInTheDocument();
    },
  );

  it("keeps the title editor open with the typed title when the rename fails", async () => {
    server.use(
      http.put(
        "/api/conversations/:id",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const input = screen.getByPlaceholderText("Enter title...");
    await user.type(input, " 2");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Could not rename the session"),
    ).toBeInTheDocument();
    expect(input).toHaveValue("Team Sync 2");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("asks for a title, and sends nothing, when the title is only spaces", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const input = screen.getByPlaceholderText("Enter title...");
    await user.clear(input);
    await user.type(input, "   {Enter}");

    expect(await screen.findByText("Enter a title")).toBeInTheDocument();
    expect(input).toHaveValue("   ");
    expect(sentRequests.some((request) => request.startsWith("PUT "))).toBe(
      false,
    );
  });

  it("stops the title at 200 characters", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const input = screen.getByPlaceholderText("Enter title...");
    await user.clear(input);
    await user.click(input);
    await user.paste("a".repeat(250));

    expect(input).toHaveValue("a".repeat(200));
  });

  it("cancels a rename without saving", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Edit" }));
    await user.type(screen.getByPlaceholderText("Enter title..."), " extra");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(
      screen.getByRole("heading", { level: 1, name: "Team Sync" }),
    ).toBeInTheDocument();
    expect(sentRequests.some((request) => request.startsWith("PUT "))).toBe(
      false,
    );
  });

  it("deletes the session after confirmation and goes back to the activity list", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    expect(
      screen.getByText(/are you sure you want to delete this activity/i),
    ).toBeInTheDocument();
    const dialogButtons = screen.getAllByRole("button", { name: "Delete" });
    const confirm = dialogButtons[dialogButtons.length - 1];
    if (!confirm) throw new Error("No confirm button");
    await user.click(confirm);

    await waitFor(() => expect(navigation.visited).toEqual(["/activity"]));
    expect(
      sentRequests.some(
        (request) =>
          request.startsWith("DELETE ") &&
          request.endsWith("/api/conversations/session-1"),
      ),
    ).toBe(true);
  });

  it("S17: keeps the confirm dialog open, and its Delete button keeps its label, while the delete runs", async () => {
    server.use(http.delete("/api/conversations/:id", () => delay("infinite")));
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );

    const confirm = within(screen.getByRole("dialog")).getByRole("button", {
      name: "Delete",
    });
    await waitFor(() => expect(confirm).toHaveAttribute("aria-busy", "true"));
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    expect(confirm).toHaveTextContent(/^Delete$/);
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status", { hidden: true })
          .map((region) => region.textContent),
      ).toContain("Loading"),
    );
  });

  it("says it could not delete the session and stays on the session when the delete fails", async () => {
    server.use(
      http.delete(
        "/api/conversations/:id",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );

    expect(
      await screen.findByText("Could not delete the session"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
    expect(
      screen.getByRole("heading", { level: 1, name: "Team Sync" }),
    ).toBeInTheDocument();
    expect(navigation.visited).toEqual([]);
  });

  it("Y11: says the session was not found when it was deleted before the confirm, and goes back", async () => {
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    desktop.sessions = [];
    const dialogButtons = screen.getAllByRole("button", { name: "Delete" });
    const confirm = dialogButtons[dialogButtons.length - 1];
    if (!confirm) throw new Error("No confirm button");
    await user.click(confirm);

    await waitFor(() => expect(navigation.visited).toEqual(["/activity"]));
    expect(await screen.findByText("Session not found")).toBeInTheDocument();
    expect(screen.queryByText("Activity deleted")).not.toBeInTheDocument();
  });

  it.each([
    { choice: "Text (.txt)", name: "Team Sync.txt" },
    { choice: "Spreadsheet (.csv)", name: "Team Sync.csv" },
  ])("downloads the transcript as $choice", async ({ choice, name }) => {
    const saved: { name: string; file: Blob | undefined }[] = [];
    const files = new Map<string, Blob>();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = (file: Blob) => {
          files.set("blob:transcript", file);
          return "blob:transcript";
        };
      },
    );
    onTestFinished(() => void vi.unstubAllGlobals());
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ name: this.download, file: files.get(this.href) });
    });
    const user = userEvent.setup();
    open(finishedMeeting());

    await user.click(await screen.findByRole("button", { name: "Download" }));
    await user.click(await screen.findByRole("menuitem", { name: choice }));

    expect(saved.map((entry) => entry.name)).toEqual([name]);
    expect(await saved[0]?.file?.text()).toContain("Shall we start?");
  });

  it("offers no download when nothing was transcribed", async () => {
    open({ ...finishedMeeting(), transcripts: [] });

    expect(
      await screen.findByRole("button", { name: "Edit" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Download" }),
    ).not.toBeInTheDocument();
  });
});
