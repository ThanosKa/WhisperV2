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

  it("Y14: drops a transcript line that is only a speech tag", () => {
    render(<MessageBubble content={"Shall we start?\n<fin>"} isTranscript />);

    expect(screen.getByText("Shall we start?")).toBeInTheDocument();
  });

  it("draws an answer's code blocks without a pre around them", () => {
    const { container } = render(
      <MessageBubble
        content={
          "Run:\n\n```yaml\nport: 8080\n```\n\n```\nkubectl get pods\n```"
        }
      />,
    );

    expect(screen.getByText("kubectl get pods")).toBeInTheDocument();
    expect(container.querySelectorAll("pre pre, pre div")).toHaveLength(0);
  });
});
