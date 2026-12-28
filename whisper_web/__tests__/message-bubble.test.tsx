import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MessageBubble } from "@/components/activity/message-bubble";

const showLine = ({
  content,
  timestamp = null,
}: {
  content: string;
  timestamp?: number | null;
}) =>
  render(
    <MessageBubble
      content={content}
      speaker="Them"
      timestamp={timestamp}
      showSpeaker
    />,
  );

describe("MessageBubble", () => {
  it("shows no time for a line spoken at second zero", () => {
    showLine({ content: "Hello", timestamp: 0 });

    expect(screen.queryByText("0")).toBeNull();
  });

  it("shows the time of a line with a timestamp", () => {
    showLine({ content: "Hello", timestamp: 1_768_478_400 });

    expect(screen.getByText(/\d{1,2}:\d{2}/)).toBeInTheDocument();
  });

  it("Y14: drops a transcript line that is only a speech tag", () => {
    showLine({ content: "Shall we start?\n<fin>" });

    expect(screen.getByText("Shall we start?")).toBeInTheDocument();
  });
});
