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

  it("formats a table and a block of code in a line", () => {
    showLine({
      content:
        "| Plan | Seats |\n| --- | --- |\n| Now | 40 |\n\n```\nconst seats = 40;\n```",
    });

    expect(screen.getByRole("cell", { name: "40" })).toBeInTheDocument();
    expect(screen.getByText("const seats = 40;").tagName).toBe("CODE");
  });

  it("keeps a sentence that starts with a number as it was said", () => {
    showLine({ content: "2027. That is the year we sign." });

    expect(
      screen.getByText("2027. That is the year we sign."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("formats numbered lines as a list", () => {
    showLine({ content: "1. Read the contract\n2. Sign" });

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("keeps symbols and tags that are not Markdown", () => {
    const content =
      "Five * three * two is in my_long_file_name with <script>alert(1)</script>";
    const { container } = showLine({ content });

    expect(screen.getByText(content)).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
  });
});
