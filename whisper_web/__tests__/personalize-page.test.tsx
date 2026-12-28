import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import PersonalizePage from "@/app/personalize/page";
import { defaultPresetRows } from "@desktop-tests/support/memory-dashboard-data";
import { desktop, holdApi, sentRequests, server } from "./support/msw-desktop";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const PLACEHOLDER =
  "I sell booking software for hotels, €49/month, 14-day free trial. Site: acme.com. Keep answers short, in Greek.";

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

const failPresetLoadOnce = () =>
  server.use(
    http.get(
      "/api/presets",
      () => HttpResponse.json({ error: "boom" }, { status: 500 }),
      { once: true },
    ),
  );

const typeInstructions = async (text: string) =>
  fireEvent.change(await page().findByPlaceholderText(PLACEHOLDER), {
    target: { value: text },
  });

const role = () => page().getByRole("region", { name: "Role" });

const words = (text: string | null) => (text ?? "").replace(/\s+/g, "");

const toastTitle = (title: string) =>
  screen.findByText(title, { selector: '[data-slot="toast-title"]' });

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
        level: 2,
        name: openedPreset().title,
      }),
    ).toBeInTheDocument();
    fireEvent.change(await page().findByPlaceholderText(PLACEHOLDER), {
      target: { value: "Be brief." },
    });
    fireEvent.click(page().getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Saved", {
        selector: '[data-slot="toast-title"]',
      }),
    ).toBeInTheDocument();
    expect(desktop.appendTexts).toEqual({
      "user-1": { [openedPreset().id]: "Be brief." },
    });
  });

  it("says it could not save the instructions when a save fails", async () => {
    failPresetSave();

    render();
    fireEvent.change(await page().findByPlaceholderText(PLACEHOLDER), {
      target: { value: "Be brief." },
    });
    fireEvent.click(page().getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Could not save your instructions"),
    ).toBeInTheDocument();
  });

  it("says it could not reset the instructions when a reset fails", async () => {
    seedAppendText("Be brief.");
    failPresetSave();

    render();
    fireEvent.click(await page().findByRole("button", { name: "Reset" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Reset" }));

    expect(
      await screen.findByText("Could not reset your instructions"),
    ).toBeInTheDocument();
  });

  it("adds new instructions after the ones already saved", async () => {
    seedAppendText("Be brief.");

    render();
    await typeInstructions("Use bullets.");
    fireEvent.click(page().getByRole("button", { name: "Save" }));

    expect(await toastTitle("Saved")).toBeInTheDocument();
    expect(desktop.appendTexts).toEqual({
      "user-1": { [openedPreset().id]: "Be brief. Use bullets." },
    });
    expect(words(role().textContent)).toContain(
      words(`${openedPreset().prompt} Be brief. Use bullets.`),
    );
  });

  it("removes the saved instructions on reset and shows the original role", async () => {
    seedAppendText("Be brief.");

    render();
    fireEvent.click(await page().findByRole("button", { name: "Reset" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Reset" }));

    expect(await toastTitle("Reset complete")).toBeInTheDocument();
    expect(desktop.appendTexts).toEqual({
      "user-1": { [openedPreset().id]: "" },
    });
    expect(words(role().textContent)).toContain(words(openedPreset().prompt));
    expect(page().getByRole("button", { name: "Reset" })).toBeDisabled();
  });

  it("shows the role and saved instructions of the preset the user picks", async () => {
    const [, second] = defaultPresetRows();
    if (!second) throw new Error("Need two default presets");
    desktop.appendTexts = { "user-1": { [second.id]: "Ask about budget." } };

    render();
    fireEvent.click(await page().findByRole("radio", { name: second.title }));

    expect(
      await page().findByRole("heading", { level: 2, name: second.title }),
    ).toBeInTheDocument();
    expect(words(role().textContent)).toContain(
      words(`${second.prompt} Ask about budget.`),
    );
  });

  it("says the presets could not load, not that there are none, and loads them on Try again", async () => {
    failPresetLoadOnce();

    render();

    expect(
      await page().findByText("Could not load your presets."),
    ).toBeInTheDocument();
    expect(page().queryByText("No presets found")).not.toBeInTheDocument();
    fireEvent.click(page().getByRole("button", { name: "Try again" }));
    expect(
      await page().findByRole("heading", {
        level: 2,
        name: openedPreset().title,
      }),
    ).toBeInTheDocument();
  });

  it("labels the field and hints what to write", async () => {
    render();

    expect(
      await page().findByText("Tell Whisper about you"),
    ).toBeInTheDocument();
    expect(
      page().getByText(
        "Who you are, what you sell, prices, names to spell right, and how you want answers.",
      ),
    ).toBeInTheDocument();
  });

  it("counts the personalization alone against the limit, not the role", async () => {
    seedAppendText("a".repeat(500));

    render();
    await typeInstructions("b".repeat(1499));

    expect(await page().findByText("2,000/2,000")).toBeInTheDocument();
    expect(page().queryByText(/over the limit/)).not.toBeInTheDocument();
    expect(page().getByRole("button", { name: "Save" })).toBeEnabled();
  });
});
