import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SessionTimelineDrawer } from "@/components/activity/session-timeline-drawer";
import type { QaPair } from "@/components/activity/qa-pairs";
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

const asked = ({
  number,
  answered,
}: {
  number: number;
  answered: boolean;
}): QaPair => {
  const message = {
    session_id: SESSION_ID,
    sent_at: NOW + number,
    tokens: null,
    model: null,
    created_at: NOW + number,
  };
  return {
    question: {
      ...message,
      id: `q${number}`,
      role: "user",
      content: `Question ${number}`,
    },
    answer: answered
      ? {
          ...message,
          id: `a${number}`,
          role: "assistant",
          content: `Answer ${number}`,
        }
      : null,
  };
};

const openQuestions = async (pairs: QaPair[]) => {
  render(
    <SessionTimelineDrawer
      isOpen
      onClose={() => undefined}
      transcripts={[]}
      pairs={pairs}
    />,
  );
  await userEvent.click(await screen.findByRole("tab", { name: /Questions/ }));
};

const openDrawer = (transcripts: Transcript[]) =>
  render(
    <SessionTimelineDrawer
      isOpen
      onClose={() => undefined}
      transcripts={transcripts}
      pairs={[]}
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

  it("opens 1,016 questions on the first 20 and shows more as the end comes into view", async () => {
    await openQuestions(
      Array.from({ length: 1016 }, (_, index) =>
        asked({ number: index + 1, answered: true }),
      ),
    );

    expect(await screen.findByText("Question 20")).toBeInTheDocument();
    expect(screen.queryByText("Question 21")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show more questions (996 left)" }),
    ).toBeInTheDocument();

    act(() => scrollIntoView(screen.getByTestId("question-sentinel")));

    expect(await screen.findByText("Question 40")).toBeInTheDocument();
  });

  it("says No answer under a question that got none", async () => {
    await openQuestions([
      asked({ number: 1, answered: true }),
      asked({ number: 2, answered: false }),
    ]);

    expect(await screen.findByText("Question 2")).toBeInTheDocument();
    expect(screen.getAllByText("No answer")).toHaveLength(1);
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
