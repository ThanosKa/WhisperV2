import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SessionTimelineDrawer } from "@/components/activity/session-timeline-drawer";
import type { Transcript } from "@/lib/api/types";
import { SessionIdSchema } from "@desktop/shared/session-id";
import { scrollIntoView } from "./support/intersection-observer";

const SESSION_ID = SessionIdSchema.parse("session-1");
const NOW = Math.floor(Date.now() / 1000);

const lines = (count: number): Transcript[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `t${index}`,
    session_id: SESSION_ID,
    start_at: NOW + index,
    end_at: null,
    speaker: index % 2 === 0 ? "Alice" : "Bob",
    text: `Line ${index + 1}`,
    lang: null,
    created_at: NOW + index,
  }));

const openDrawer = (transcripts: Transcript[]) =>
  render(
    <SessionTimelineDrawer
      isOpen
      onClose={() => undefined}
      transcripts={transcripts}
    />,
  );

const shownLines = () =>
  screen.getAllByRole("button", { name: "Copy message" });

describe("SessionTimelineDrawer", () => {
  it("opens a long transcript on its first 50 lines and shows more as the end comes into view", async () => {
    openDrawer(lines(120));

    expect(await screen.findByText("Line 50")).toBeInTheDocument();
    expect(screen.queryByText("Line 51")).not.toBeInTheDocument();
    expect(shownLines()).toHaveLength(50);
    expect(
      screen.getByRole("button", { name: "Show more lines (70 left)" }),
    ).toBeInTheDocument();

    act(() => scrollIntoView(screen.getByTestId("line-sentinel")));
    expect(await screen.findByText("Line 100")).toBeInTheDocument();
    expect(screen.getByText("Line 1")).toBeInTheDocument();

    act(() => scrollIntoView(screen.getByTestId("line-sentinel")));
    expect(await screen.findByText("Line 120")).toBeInTheDocument();
    expect(shownLines()).toHaveLength(120);
    expect(
      screen.queryByRole("button", { name: /Show more lines/ }),
    ).not.toBeInTheDocument();
  });

  it("shows more lines from the keyboard with the Show more button", async () => {
    const user = userEvent.setup();
    openDrawer(lines(60));

    const more = await screen.findByRole("button", {
      name: "Show more lines (10 left)",
    });
    more.focus();
    await user.keyboard("{Enter}");

    expect(await screen.findByText("Line 60")).toBeInTheDocument();
    expect(shownLines()).toHaveLength(60);
  });

  it("names a speaker once for the lines they say in a row", async () => {
    const [first, second, third, fourth] = lines(4);
    if (!first || !second || !third || !fourth) throw new Error("no lines");
    openDrawer([
      { ...first, speaker: "Them" },
      { ...second, speaker: "Them" },
      { ...third, speaker: "Me" },
      { ...fourth, speaker: "Them" },
    ]);

    expect(await screen.findByText("Line 4")).toBeInTheDocument();
    expect(screen.getAllByText("Them")).toHaveLength(2);
  });

  it("holds only the transcript, with its number of lines", async () => {
    openDrawer(lines(60));

    expect(
      await screen.findByRole("heading", { name: "Transcript" }),
    ).toBeInTheDocument();
    expect(screen.getByText("60 lines")).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("filters a long transcript by speaker, starting again from that speaker's first lines", async () => {
    const user = userEvent.setup();
    openDrawer(lines(200));

    act(() => scrollIntoView(screen.getByTestId("line-sentinel")));
    expect(await screen.findByText("Line 100")).toBeInTheDocument();

    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "Bob" }));

    await waitFor(() =>
      expect(screen.queryByText("Line 1")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Line 2")).toBeInTheDocument();
    expect(screen.getByText("Line 100")).toBeInTheDocument();
    expect(screen.queryByText("Line 102")).not.toBeInTheDocument();
    expect(shownLines()).toHaveLength(50);
    expect(
      screen.getByRole("button", { name: "Show more lines (50 left)" }),
    ).toBeInTheDocument();
  });
});
