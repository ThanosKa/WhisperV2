import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Reasoning } from "@whisper/ui/components/reasoning";

const trigger = () => screen.getByRole("button");

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  return () => vi.unstubAllGlobals();
});

describe("Reasoning", () => {
  it("shows the thinking open while it streams, and folds to one line once done", () => {
    const { rerender } = render(
      <Reasoning status="thinking">Checking the call.</Reasoning>,
    );

    expect(trigger().textContent).toContain("Thinking…");
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Checking the call.")).toBeTruthy();

    rerender(<Reasoning status="done">Checking the call.</Reasoning>);

    expect(trigger().textContent).toContain("Thought for a moment");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
  });

  it("says how long the thought took, and only 'a moment' under a second", () => {
    const { rerender } = render(
      <Reasoning status="done" durationMs={12_000}>
        Checking the call.
      </Reasoning>,
    );

    expect(trigger().textContent).toContain("Thought for 12s");

    rerender(
      <Reasoning status="done" durationMs={600}>
        Checking the call.
      </Reasoning>,
    );

    expect(trigger().textContent).toContain("Thought for a moment");
  });

  it("opens a finished thought when the reader clicks it", () => {
    render(<Reasoning status="done">Checking the call.</Reasoning>);

    fireEvent.click(trigger());

    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Checking the call.")).toBeTruthy();
  });
});
