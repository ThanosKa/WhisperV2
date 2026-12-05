import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import PersonalizePage from "@/app/personalize/page";
import { desktop, holdApi, sentRequests, server } from "./support/desktop";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const render = () => renderPage("/personalize", <PersonalizePage />);
const page = () => within(screen.getByRole("main"));

const seedPreset = ({ append_text = "" }: { append_text?: string } = {}) => {
  desktop.presets.push({
    id: "sales",
    uid: "",
    title: "Sales call",
    prompt: "Sales call prompt",
    is_default: 1,
    created_at: null,
    sync_state: null,
    append_text: "",
  });
  desktop.appendTexts = { "user-1": { sales: append_text } };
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
    seedPreset();

    render();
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
    expect(desktop.appendTexts).toEqual({ "user-1": { sales: " Be brief." } });
  });

  it("says it could not save the instructions when a save fails", async () => {
    seedPreset();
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
    seedPreset({ append_text: " Be brief." });
    failPresetSave();

    render();
    fireEvent.click(await page().findByRole("button", { name: "Reset" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Reset" }));

    expect(
      await screen.findByText("Could not reset your instructions"),
    ).toBeInTheDocument();
  });
});
