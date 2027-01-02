import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@whisper/ui/components/button";

describe("Button", () => {
  it("renders a button with the label it is given", () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole("button", { name: "Save" }).tagName).toBe("BUTTON");
  });

  it("with href, renders a link with the button look instead of a button", () => {
    render(
      <Button href="/settings" variant="link">
        Settings
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Settings" });
    expect(link.getAttribute("href")).toBe("/settings");
    expect(link.className).toContain("underline-offset-4");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("while pending, keeps its label, shows one spinner and ignores clicks", () => {
    const onClick = vi.fn();
    render(
      <Button pending onClick={onClick}>
        Upgrade
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Upgrade" });
    fireEvent.click(button);

    expect(button.textContent).toBe("Upgrade");
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(
      button.querySelectorAll('[data-slot="button-spinner"]'),
    ).toHaveLength(1);
    expect(onClick).not.toHaveBeenCalled();
  });
});
