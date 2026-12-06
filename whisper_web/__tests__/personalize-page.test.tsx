import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import PersonalizePage from "@/app/personalize/page";
import { defaultPresetRows } from "@desktop-tests/support/memory-dashboard-data";
import { desktop, holdApi, sentRequests, server } from "./support/desktop";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const render = () => renderPage("/personalize", <PersonalizePage />);
const page = () => within(screen.getByRole("main"));

const openedPreset = () => {
  const [first] = defaultPresetRows();
  if (!first) throw new Error("No default presets");
  return first;
};

const seedAppendText = (appendText: string) => {
  desktop.appendTexts = { "user-1": { [openedPreset().id]: appendText } };
};

const failPresetSave = () =>
  server.use(
    http.put("/api/presets/:id", () =>
      HttpResponse.json({ error: "boom" }, { status: 500 }),
    ),
  );

describe("PersonalizePage", () => {
  it("shows Loading... until the presets answer", async () => {
    server.use(holdApi("/api/presets"));

    render();

    await waitFor(() =>
      expect(sentRequests.some((r) => r.endsWith("/api/presets"))).toBe(true),
    );
    expect(page().getByText("Loading...")).toBeInTheDocument();
  });

  it("saves the instructions to the desktop and says Saved", async () => {
    render();
    expect(
      await page().findByRole("heading", {
        level: 1,
        name: openedPreset().title,
      }),
    ).toBeInTheDocument();
    fireEvent.change(
      await page().findByPlaceholderText(
        "Add your custom instructions here...",
      ),
      { target: { value: " Be brief." } },
    );
    fireEvent.click(page().getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Saved", {
        selector: '[data-slot="toast-title"]',
      }),
    ).toBeInTheDocument();
    expect(desktop.appendTexts).toEqual({
      "user-1": { [openedPreset().id]: " Be brief." },
    });
  });

  it("says it could not save the instructions when a save fails", async () => {
    failPresetSave();

    render();
    fireEvent.change(
      await page().findByPlaceholderText(
        "Add your custom instructions here...",
      ),
      { target: { value: "Be brief." } },
    );
    fireEvent.click(page().getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Could not save your instructions"),
    ).toBeInTheDocument();
  });

  it("says it could not reset the instructions when a reset fails", async () => {
    seedAppendText(" Be brief.");
    failPresetSave();

    render();
    fireEvent.click(await page().findByRole("button", { name: "Reset" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Reset" }));

    expect(
      await screen.findByText("Could not reset your instructions"),
    ).toBeInTheDocument();
  });
});
