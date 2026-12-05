import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MessageBubble } from "@/components/activity/message-bubble";

describe("MessageBubble", () => {
  it("shows no time for a line spoken at second zero", () => {
    render(<MessageBubble content="Hello" timestamp={0} isTranscript />);

    expect(screen.queryByText("0")).toBeNull();
  });

  it("shows the time of a line with a timestamp", () => {
    render(
      <MessageBubble content="Hello" timestamp={1_768_478_400} isTranscript />,
    );

    expect(screen.getByText(/\d{1,2}:\d{2}/)).toBeInTheDocument();
  });
});
