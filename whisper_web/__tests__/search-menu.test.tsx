import { act, render, screen, waitFor, within } from "@testing-library/react";
import { scrollIntoView } from "./support/intersection-observer";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SearchMenu } from "@/components/layout/search-menu";
import { SessionIdSchema } from "@desktop/shared/session-id";
import {
  deferApi,
  desktop,
  makeMeeting,
  makeQuestion,
  sentRequests,
  server,
} from "./support/msw-desktop";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const PLACEHOLDER = "Search conversations...";

describe("SearchMenu", () => {
  beforeEach(() => {
    router.push.mockClear();
    desktop.sessions = [
      makeMeeting({ id: "meeting-1", title: "Team Sync" }),
      makeMeeting({ id: "meeting-2", title: "Product Review" }),
      makeQuestion({ id: "question-1", title: "Sync question" }),
    ];
  });

  it("puts the cursor in the search box when it opens", async () => {
    const { rerender } = render(
      <SearchMenu open={false} onOpenChange={vi.fn()} />,
    );
    rerender(<SearchMenu open onOpenChange={vi.fn()} />);

    const box = await screen.findByPlaceholderText(PLACEHOLDER);
    await waitFor(() => expect(box).toHaveFocus());
  });

  it("says the search failed and searches again on Try again", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        "/api/conversations/search",
        () => new HttpResponse(null, { status: 500 }),
        { once: true },
      ),
    );
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "sync");

    expect(
      await screen.findByText("Could not search your conversations."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
  });

  it("lists the sessions whose title matches what the user types", async () => {
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "sync");

    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
    expect(screen.getByText("Sync question")).toBeInTheDocument();
    expect(screen.queryByText("Product Review")).not.toBeInTheDocument();
    expect(screen.getByText("End.")).toBeInTheDocument();
  });

  it("keeps the results when it closes and opens again, without searching again", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SearchMenu open onOpenChange={vi.fn()} />);
    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "sync");
    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
    const searches = () =>
      sentRequests.filter((request) => request.includes("/search")).length;
    const before = searches();

    rerender(<SearchMenu open={false} onOpenChange={vi.fn()} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    rerender(<SearchMenu open onOpenChange={vi.fn()} />);

    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(screen.getByText("Team Sync")).toBeInTheDocument();
    expect(searches()).toBe(before);
  });

  it("shows each result's kind and when it started", async () => {
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "sync");

    for (const [title, kind] of [
      ["Team Sync", "Meeting"],
      ["Sync question", "Question"],
    ] as const) {
      const row = (await screen.findByText(title)).closest<HTMLElement>(
        "[role=option]",
      );
      if (!row) throw new Error(`No result row around ${title}`);
      const session = desktop.sessions.find((s) => s.title === title);
      const startedAt = new Date((session?.started_at ?? 0) * 1000);
      expect(within(row).getByText(kind)).toBeInTheDocument();
      expect(
        within(row).getByText(
          startedAt.toLocaleString("en-US", {
            dateStyle: "medium",
            timeStyle: "short",
          }),
        ),
      ).toBeInTheDocument();
    }
  });

  it("says so when nothing matches", async () => {
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "zzz");

    expect(
      await screen.findByText(/no results found for “zzz”/i),
    ).toBeInTheDocument();
  });

  it("shows the help text for a lone question mark, without searching", async () => {
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "?");

    expect(await screen.findByText("Help with searching")).toBeInTheDocument();
    expect(sentRequests.some((request) => request.includes("/search"))).toBe(
      false,
    );
  });

  it("searches the summaries too when the query starts with a hash", async () => {
    desktop.content["meeting-2"] = {
      summary: {
        session_id: SessionIdSchema.parse("meeting-2"),
        generated_at: 0,
        model: null,
        text: "Notes",
        tldr: "We agreed on the launch plan",
        bullet_json: "[]",
        action_json: "[]",
        tokens_used: null,
        updated_at: 0,
      },
    };
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "#plan");

    await screen.findByText("Product Review");
    expect(screen.queryByText("Team Sync")).not.toBeInTheDocument();
    expect(
      sentRequests.some(
        (request) =>
          request.includes("/search") && request.includes("scope=all"),
      ),
    ).toBe(true);
  });

  it("Y6: names an untitled result by its kind and day, as its card does", async () => {
    const meeting = makeMeeting({ id: "meeting-2", title: "" });
    desktop.sessions = [{ ...meeting, title: null }];
    desktop.content["meeting-2"] = {
      summary: {
        session_id: SessionIdSchema.parse("meeting-2"),
        generated_at: 0,
        model: null,
        text: "Notes",
        tldr: "We agreed on the launch plan",
        bullet_json: "[]",
        action_json: "[]",
        tokens_used: null,
        updated_at: 0,
      },
    };
    const day = new Date((meeting.started_at ?? 0) * 1000).toLocaleDateString(
      "en-US",
      { dateStyle: "medium" },
    );
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "#plan");

    expect(await screen.findByText(`Meeting - ${day}`)).toBeInTheDocument();
  });

  it("opens the chosen session and closes the menu", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<SearchMenu open onOpenChange={onOpenChange} />);

    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "team");
    await user.click(await screen.findByText("Team Sync"));

    expect(router.push).toHaveBeenCalledWith(
      "/activity/details?sessionId=meeting-1",
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("opens the highlighted session with the keyboard", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<SearchMenu open onOpenChange={onOpenChange} />);
    const input = screen.getByPlaceholderText(PLACEHOLDER);

    await user.type(input, "sync");
    await screen.findByText("Sync question");
    await user.keyboard("{ArrowDown}{Enter}");

    expect(router.push).toHaveBeenCalledWith(
      "/activity/details?sessionId=question-1",
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("drops the results when the query is emptied", async () => {
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);
    const input = screen.getByPlaceholderText(PLACEHOLDER);

    await user.type(input, "team");
    await screen.findByText("Team Sync");
    await user.clear(input);

    expect(input).toHaveValue("");
    expect(screen.queryByText("Team Sync")).not.toBeInTheDocument();
  });

  it("highlights the summaries shortcut while the query starts with a hash", async () => {
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);

    const hash = screen.getByText("#");
    expect(hash).not.toHaveClass("bg-primary");
    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "#");

    expect(hash).toHaveClass("bg-primary");
  });

  it("loads more results when the user scrolls to the end", async () => {
    desktop.sessions = Array.from({ length: 12 }, (_, i) =>
      makeMeeting({
        id: `meeting-${i + 1}`,
        title: `Sync ${i + 1}`,
      }),
    );
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);
    await user.type(screen.getByPlaceholderText(PLACEHOLDER), "sync");
    expect(await screen.findByText("Sync 10")).toBeInTheDocument();
    expect(screen.queryByText("Sync 11")).not.toBeInTheDocument();

    scrollIntoView(screen.getByTestId("search-sentinel"));

    expect(await screen.findByText("Sync 12")).toBeInTheDocument();
    expect(screen.getByText("End.")).toBeInTheDocument();
  });
  it("S15: a late answer for an older query does not replace the newer results", async () => {
    desktop.sessions = [
      makeMeeting({ id: "meeting-1", title: "Team Sync" }),
      makeMeeting({ id: "meeting-2", title: "Tech review" }),
    ];
    const search = deferApi({
      path: "/api/conversations/search",
      when: (url) => url.searchParams.get("q") === "te",
    });
    const user = userEvent.setup();
    render(<SearchMenu open onOpenChange={vi.fn()} />);
    const input = screen.getByPlaceholderText(PLACEHOLDER);

    await user.type(input, "te");
    await waitFor(() => expect(search.held).toHaveLength(1));
    await user.type(input, "am");
    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
    search.release(() => true);
    await act(() => search.settled());

    expect(input).toHaveValue("team");
    expect(screen.getByText("Team Sync")).toBeInTheDocument();
    expect(screen.queryByText("Tech review")).not.toBeInTheDocument();
  });
});
