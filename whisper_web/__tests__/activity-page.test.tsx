import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ActivityPage from "@/app/activity/page";
import type { AiMessage } from "@/lib/api/types";
import { SessionIdSchema } from "@desktop/shared/session-id";
import {
  deferApi,
  desktop,
  holdApi,
  makeMeeting,
  makeQuestion,
  makeUser,
  sentRequests,
  server,
} from "./support/msw-desktop";
import { scrollIntoView } from "./support/intersection-observer";
import { navigation } from "./support/navigation";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const render = (element: React.ReactNode) => renderPage("/activity", element);

const askMessage = ({
  id,
  role,
}: {
  id: string;
  role: "user" | "assistant";
}): AiMessage => ({
  id,
  session_id: SessionIdSchema.parse("question-1"),
  sent_at: 0,
  role,
  content: id,
  tokens: null,
  model: null,
  created_at: 0,
});

const card = async (title: string) => {
  const row = (await screen.findByText(title)).closest("li");
  if (!row) throw new Error(`No session row around ${title}`);
  return within(row);
};

describe("ActivityPage", () => {
  beforeEach(() => {
    desktop.user = makeUser({ display_name: "Test User" });
    desktop.sessions = [
      makeMeeting({
        id: "meeting-1",
        title: "Team Sync",
        minutes: 30,
        hoursAgo: 1,
      }),
      makeMeeting({
        id: "meeting-2",
        title: "Product Review",
        minutes: 45,
        hoursAgo: 2,
      }),
      makeQuestion({ id: "question-1", title: "Question #1", hoursAgo: 1 }),
    ];
    desktop.content["question-1"] = {
      ai_messages: ["a", "b", "c", "d", "e"].flatMap((id) => [
        askMessage({ id, role: "user" }),
        askMessage({ id: `${id}-answer`, role: "assistant" }),
      ]),
    };
  });

  it("shows a loading state until the sessions arrive", async () => {
    server.use(holdApi("/api/conversations/meetings"));

    render(<ActivityPage />);

    expect(
      await screen.findByText(/loading your activity/i),
    ).toBeInTheDocument();
  });

  it("greets the desktop user by name", async () => {
    render(<ActivityPage />);

    expect(
      await screen.findByRole("heading", {
        name: /good (morning|afternoon|evening), test user/i,
      }),
    ).toBeInTheDocument();
  });

  it("greets a desktop user with no name without a trailing comma", async () => {
    desktop.user = makeUser({ display_name: "  " });

    render(<ActivityPage />);

    expect(
      await screen.findByRole("heading", {
        name: /^good (morning|afternoon|evening)$/i,
      }),
    ).toBeInTheDocument();
  });

  it("sends the user to login when the desktop has no signed-in user", async () => {
    desktop.user = null;

    render(<ActivityPage />);

    await waitFor(() => expect(navigation.visited).toEqual(["/login"]));
  });

  it("shows the total meeting time and the number of questions", async () => {
    render(<ActivityPage />);

    expect(await screen.findByText("1h 15m")).toBeInTheDocument();
    expect(screen.getByText(/total time in meetings/i)).toBeInTheDocument();
    expect(screen.getByText(/questions asked/i)).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
  });

  it("groups the thousands of a large meeting time", async () => {
    desktop.sessions = [
      makeMeeting({
        id: "meeting-1",
        title: "Team Sync",
        minutes: 1_234 * 60,
        hoursAgo: 1_300,
      }),
    ];

    render(<ActivityPage />);

    expect(await screen.findByText("1,234h 00m")).toBeInTheDocument();
  });

  it("lists the meetings first", async () => {
    render(<ActivityPage />);

    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
    expect(screen.getByText("Product Review")).toBeInTheDocument();
    expect(screen.queryByText("Question #1")).not.toBeInTheDocument();
  });

  it("lists the questions on the questions tab", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);
    await screen.findByText("Team Sync");

    await user.click(screen.getByRole("radio", { name: "Questions" }));

    expect(await screen.findByText("Question #1")).toBeInTheDocument();
    expect(screen.queryByText("Team Sync")).not.toBeInTheDocument();
  });

  it("says so when there are no meetings yet", async () => {
    desktop.sessions = [
      makeQuestion({ id: "question-1", title: "Question #1" }),
    ];

    render(<ActivityPage />);

    expect(await screen.findByText(/no meetings yet/i)).toBeInTheDocument();
  });

  it("says so when there are no questions yet", async () => {
    desktop.sessions = [makeMeeting({ id: "meeting-1", title: "Team Sync" })];
    const user = userEvent.setup();
    render(<ActivityPage />);
    await screen.findByText("Team Sync");

    await user.click(screen.getByRole("radio", { name: "Questions" }));

    expect(await screen.findByText(/no questions yet/i)).toBeInTheDocument();
  });

  it("deletes a session after the user confirms", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        /are you sure you want to delete this activity/i,
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(screen.queryByText("Team Sync")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Product Review")).toBeInTheDocument();
    expect(desktop.sessions.map((s) => s.id)).not.toContain("meeting-1");
  });

  it("keeps the dialog open and its Delete label, and the card says Deleting..., while a delete runs", async () => {
    server.use(http.delete("/api/conversations/:id", () => delay("infinite")));
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Delete" });
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Delete" }),
      ).toHaveAttribute("aria-busy", "true"),
    );
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
    expect(
      (await card("Team Sync")).getByText("Deleting..."),
    ).toBeInTheDocument();
  });

  it("keeps the delete dialog open on Escape while the delete runs", async () => {
    server.use(http.delete("/api/conversations/:id", () => delay("infinite")));
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Delete" });
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Delete" }),
      ).toHaveAttribute("aria-busy", "true"),
    );
    await user.keyboard("{Escape}");

    expect(screen.getByRole("dialog", { name: "Delete" })).toBeInTheDocument();
  });

  it("keeps the session and says it could not delete the session when the delete fails", async () => {
    server.use(
      http.delete(
        "/api/conversations/:id",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(
      await screen.findByText("Could not delete the session"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    ).toBeEnabled();
  });

  it("keeps the session when the user cancels the delete", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Team Sync")).toBeInTheDocument();
    expect(
      sentRequests.filter((request) => request.startsWith("DELETE")),
    ).toEqual([]);
  });

  it("keeps the session when the user closes the delete question with Escape", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    );
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Team Sync")).toBeInTheDocument();
    expect(
      sentRequests.filter((request) => request.startsWith("DELETE")),
    ).toEqual([]);
  });

  it("renames a session", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Edit" }),
    );
    const input = screen.getByPlaceholderText(/enter title/i);
    await user.clear(input);
    await user.type(input, "Weekly Sync{Enter}");

    expect(await screen.findByText("Weekly Sync")).toBeInTheDocument();
    expect(desktop.sessions.find((s) => s.id === "meeting-1")?.title).toBe(
      "Weekly Sync",
    );
  });

  it("S5: a rename of a session another window deleted says not found and keeps the old title", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Edit" }),
    );
    desktop.sessions = desktop.sessions.filter((s) => s.id !== "meeting-1");
    const input = screen.getByPlaceholderText(/enter title/i);
    await user.clear(input);
    await user.type(input, "Weekly Sync{Enter}");

    expect(await screen.findByText("Session not found")).toBeInTheDocument();
    expect(screen.getByText("Team Sync")).toBeInTheDocument();
    expect(screen.queryByText("Weekly Sync")).not.toBeInTheDocument();
    expect(screen.queryByText("Title updated")).not.toBeInTheDocument();
  });

  it("Y11: deleting a session another window deleted says not found and drops the card", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Delete" }),
    );
    const dialog = await screen.findByRole("dialog");
    desktop.sessions = desktop.sessions.filter((s) => s.id !== "meeting-1");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Session not found")).toBeInTheDocument();
    expect(screen.queryByText("Team Sync")).not.toBeInTheDocument();
    expect(screen.queryByText("Activity deleted")).not.toBeInTheDocument();
  });

  it("loads the next page of meetings when the user scrolls to the end", async () => {
    desktop.sessions = Array.from({ length: 12 }, (_, i) =>
      makeMeeting({
        id: `meeting-${i + 1}`,
        title: `Meeting ${i + 1}`,
        hoursAgo: i + 1,
      }),
    );
    render(<ActivityPage />);
    expect(await screen.findByText("Meeting 10")).toBeInTheDocument();
    expect(screen.queryByText("Meeting 11")).not.toBeInTheDocument();

    scrollIntoView(screen.getByTestId("meetings-sentinel"));

    expect(await screen.findByText("Meeting 12")).toBeInTheDocument();
    expect(screen.getByText("Meeting 11")).toBeInTheDocument();
    expect(screen.getByText("End.")).toBeInTheDocument();
  });
  it("loads the next page of questions on the questions tab", async () => {
    desktop.sessions = Array.from({ length: 12 }, (_, i) =>
      makeQuestion({
        id: `question-${i + 1}`,
        title: `Question ${i + 1}`,
        hoursAgo: i + 1,
      }),
    );
    const user = userEvent.setup();
    render(<ActivityPage />);
    await user.click(await screen.findByRole("radio", { name: "Questions" }));
    expect(await screen.findByText("Question 10")).toBeInTheDocument();

    scrollIntoView(screen.getByTestId("questions-sentinel"));

    expect(await screen.findByText("Question 12")).toBeInTheDocument();
    expect(screen.getByText("End.")).toBeInTheDocument();
  });

  it("skips no meeting on the next page after a delete on the first", async () => {
    desktop.sessions = Array.from({ length: 12 }, (_, i) =>
      makeMeeting({
        id: `meeting-${i + 1}`,
        title: `Meeting ${i + 1}`,
        hoursAgo: i + 1,
      }),
    );
    const user = userEvent.setup();
    render(<ActivityPage />);
    await user.click(
      (await card("Meeting 1")).getByRole("button", { name: "Delete" }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Meeting 1")).not.toBeInTheDocument(),
    );

    scrollIntoView(screen.getByTestId("meetings-sentinel"));

    expect(await screen.findByText("Meeting 12")).toBeInTheDocument();
    expect(screen.getAllByText("Meeting 11")).toHaveLength(1);
    expect(screen.getAllByText(/^Meeting \d+$/)).toHaveLength(11);
  });

  it("keeps the meetings it has when the next page fails, and asks again only on Try again", async () => {
    const user = userEvent.setup();
    desktop.sessions = Array.from({ length: 12 }, (_, i) =>
      makeMeeting({
        id: `meeting-${i + 1}`,
        title: `Meeting ${i + 1}`,
        hoursAgo: i + 1,
      }),
    );
    server.use(
      http.get("/api/conversations/meetings", ({ request }) =>
        new URL(request.url).searchParams.get("offset") === "10"
          ? new HttpResponse(null, { status: 500 })
          : undefined,
      ),
    );
    render(<ActivityPage />);
    await screen.findByText("Meeting 10");

    scrollIntoView(screen.getByTestId("meetings-sentinel"));

    expect(
      await screen.findByText("Could not load more meetings."),
    ).toBeInTheDocument();
    expect(screen.getByText("Meeting 10")).toBeInTheDocument();
    expect(screen.queryByTestId("meetings-sentinel")).not.toBeInTheDocument();

    server.resetHandlers();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Meeting 12")).toBeInTheDocument();
    expect(screen.getAllByText(/^Meeting \d+$/)).toHaveLength(12);
  });

  it("loads the next page when every loaded meeting was deleted", async () => {
    desktop.sessions = [
      makeMeeting({ id: "meeting-1", title: "Meeting 1", hoursAgo: 1 }),
      makeMeeting({ id: "meeting-2", title: "Meeting 2", hoursAgo: 2 }),
    ];
    server.use(
      http.get(
        "/api/conversations/meetings",
        () =>
          HttpResponse.json({
            items: desktop.sessions.slice(0, 1),
            nextOffset: 1,
          }),
        { once: true },
      ),
    );
    const user = userEvent.setup();
    render(<ActivityPage />);
    await user.click(
      (await card("Meeting 1")).getByRole("button", { name: "Delete" }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Meeting 1")).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("No meetings yet")).not.toBeInTheDocument();

    scrollIntoView(screen.getByTestId("meetings-sentinel"));

    expect(await screen.findByText("Meeting 2")).toBeInTheDocument();
  });

  it("counts the totals again after a delete", async () => {
    desktop.sessions = [makeMeeting({ id: "meeting-1", title: "Meeting 1" })];
    const user = userEvent.setup();
    render(<ActivityPage />);
    await user.click(
      (await card("Meeting 1")).getByRole("button", { name: "Delete" }),
    );
    const statsRequests = () =>
      sentRequests.filter((request) => request.includes("/stats")).length;
    const before = statsRequests();
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete",
      }),
    );

    await waitFor(() => expect(statsRequests()).toBe(before + 1));
  });

  it("says the meetings failed to load and loads them again on Try again", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        "/api/conversations/meetings",
        () => new HttpResponse(null, { status: 500 }),
        { once: true },
      ),
    );

    render(<ActivityPage />);

    expect(
      await screen.findByText("Could not load your meetings."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/no meetings yet/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
  });

  it("shows no totals, not zeros, when the totals fail to load", async () => {
    server.use(
      http.get(
        "/api/conversations/stats",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    render(<ActivityPage />);

    expect(await screen.findAllByText("—")).toHaveLength(2);
    expect(screen.queryByText("0h 00m")).not.toBeInTheDocument();
  });

  it("names each card's full title in its tooltip", async () => {
    render(<ActivityPage />);

    expect(
      (await card("Team Sync")).getByRole("link", { name: "Team Sync" }),
    ).toHaveAttribute("title", "Team Sync");
  });

  it("shows the kind of each card and when it started", async () => {
    const user = userEvent.setup();
    const startedAt = (id: string) =>
      new Date(
        (desktop.sessions.find((s) => s.id === id)?.started_at ?? 0) * 1000,
      ).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
    render(<ActivityPage />);

    const meeting = await card("Team Sync");
    expect(meeting.getByText("Meeting")).toBeInTheDocument();
    expect(meeting.getByText(startedAt("meeting-1"))).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Questions" }));
    const question = await card("Question #1");
    expect(question.getByText("Question")).toBeInTheDocument();
    expect(question.getByText(startedAt("question-1"))).toBeInTheDocument();
  });

  it("names an untitled card by its kind and day", async () => {
    const meeting = { ...makeMeeting({ id: "meeting-1", title: "" }) };
    desktop.sessions = [{ ...meeting, title: null }];
    const day = new Date((meeting.started_at ?? 0) * 1000).toLocaleDateString(
      "en-US",
      { dateStyle: "medium" },
    );

    render(<ActivityPage />);

    expect(await screen.findByText(`Meeting - ${day}`)).toBeInTheDocument();
  });

  it("Y6: shows no 1970 date on a card with no start time", async () => {
    desktop.sessions = [
      {
        ...makeMeeting({ id: "meeting-1", title: "" }),
        title: null,
        started_at: null,
      },
    ];

    render(<ActivityPage />);

    expect(
      await screen.findByRole("link", { name: "Meeting" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/1969|1970/)).not.toBeInTheDocument();
  });

  it("cancels a rename with Escape and keeps the title", async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Edit" }),
    );
    await user.type(
      screen.getByPlaceholderText(/enter title/i),
      " extra{Escape}",
    );

    expect(screen.getByText("Team Sync")).toBeInTheDocument();
    expect(sentRequests.some((request) => request.startsWith("PUT "))).toBe(
      false,
    );
  });

  it("keeps the card in edit mode with the typed title when the rename fails", async () => {
    server.use(
      http.put(
        "/api/conversations/:id",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    render(<ActivityPage />);

    await user.click(
      (await card("Team Sync")).getByRole("button", { name: "Edit" }),
    );
    const input = screen.getByPlaceholderText(/enter title/i);
    await user.type(input, " 2{Enter}");

    expect(
      await screen.findByText("Could not rename the session"),
    ).toBeInTheDocument();
    expect(input).toHaveValue("Team Sync 2");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(desktop.sessions.find((s) => s.id === "meeting-1")?.title).toBe(
      "Team Sync",
    );
  });

  describe("S4: changing one card keeps every loaded page", () => {
    const twelveMeetings = () =>
      Array.from({ length: 12 }, (_, i) =>
        makeMeeting({
          id: `meeting-${i + 1}`,
          title: `Meeting ${i + 1}`,
          hoursAgo: i + 1,
        }),
      );

    const rename = async ({
      user,
      from,
      to,
    }: {
      user: ReturnType<typeof userEvent.setup>;
      from: string;
      to: string;
    }) => {
      await user.click(
        (await card(from)).getByRole("button", { name: "Edit" }),
      );
      const input = screen.getByPlaceholderText(/enter title/i);
      await user.clear(input);
      await user.type(input, `${to}{Enter}`);
    };

    const meetingsRequests = (offset: string) =>
      sentRequests.filter(
        (request) =>
          request.includes("/api/conversations/meetings") &&
          request.includes(`offset=${offset}`),
      );

    it("a rename after page 2 keeps pages 1 and 2 in place", async () => {
      desktop.sessions = twelveMeetings();
      const user = userEvent.setup();
      render(<ActivityPage />);
      await screen.findByText("Meeting 10");
      scrollIntoView(screen.getByTestId("meetings-sentinel"));
      const lastCard = await screen.findByText("Meeting 12");

      await rename({ user, from: "Meeting 1", to: "Renamed" });

      expect(await screen.findByText("Title updated")).toBeInTheDocument();
      expect(screen.getByText("Renamed")).toBeInTheDocument();
      expect(screen.getByText("Meeting 12")).toBe(lastCard);
      expect(screen.getAllByText(/^Meeting \d+$/)).toHaveLength(11);
      expect(meetingsRequests("0")).toHaveLength(1);
    });

    it("a rename while page 2 is on its way loses neither page, whatever answers first", async () => {
      desktop.sessions = twelveMeetings();
      const user = userEvent.setup();
      render(<ActivityPage />);
      await screen.findByText("Meeting 10");
      const meetings = deferApi({
        path: "/api/conversations/meetings",
        when: () => true,
      });
      scrollIntoView(screen.getByTestId("meetings-sentinel"));
      await waitFor(() => expect(meetings.held).toHaveLength(1));

      await rename({ user, from: "Meeting 1", to: "Renamed" });
      await screen.findByText("Title updated");
      meetings.release((url) => url.searchParams.get("offset") === "10");
      await screen.findByText("Meeting 12");
      meetings.release(() => true);
      await act(() => meetings.settled());

      expect(screen.getByText("End.")).toBeInTheDocument();
      expect(screen.getByText("Renamed")).toBeInTheDocument();
      expect(screen.getByText("Meeting 12")).toBeInTheDocument();
      expect(screen.getAllByText(/^Meeting \d+$/)).toHaveLength(11);
    });

    it("a delete after page 2 keeps the rest of page 2", async () => {
      desktop.sessions = twelveMeetings();
      const user = userEvent.setup();
      render(<ActivityPage />);
      await screen.findByText("Meeting 10");
      scrollIntoView(screen.getByTestId("meetings-sentinel"));
      const lastCard = await screen.findByText("Meeting 12");

      await user.click(
        (await card("Meeting 1")).getByRole("button", { name: "Delete" }),
      );
      await user.click(
        within(await screen.findByRole("dialog")).getByRole("button", {
          name: "Delete",
        }),
      );

      expect(await screen.findByText("Activity deleted")).toBeInTheDocument();
      expect(screen.queryByText("Meeting 1")).not.toBeInTheDocument();
      expect(screen.getByText("Meeting 12")).toBe(lastCard);
      expect(screen.getAllByText(/^Meeting \d+$/)).toHaveLength(11);
    });
  });

  it("asks for the next page once when the end is reached twice in one tick", async () => {
    desktop.sessions = Array.from({ length: 12 }, (_, i) =>
      makeMeeting({
        id: `meeting-${i + 1}`,
        title: `Meeting ${i + 1}`,
        hoursAgo: i + 1,
      }),
    );
    render(<ActivityPage />);
    await screen.findByText("Meeting 10");
    const sentinel = screen.getByTestId("meetings-sentinel");

    scrollIntoView(sentinel);
    scrollIntoView(sentinel);

    expect(await screen.findByText("End.")).toBeInTheDocument();
    expect(
      sentRequests.filter(
        (request) =>
          request.includes("/api/conversations/meetings") &&
          request.includes("offset=10"),
      ),
    ).toHaveLength(1);
    expect(screen.getAllByText(/^Meeting \d+$/)).toHaveLength(12);
  });
});
