import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { SessionIdSchema } from "@desktop/shared/session-id";
import { Markdown } from "@/components/activity/markdown";
import { SessionSummary } from "@/components/activity/session-summary";

test("a line break in an answer stays a line break", () => {
  render(<Markdown content={"Ann: yes\nBen: no"} />);
  expect(screen.getByText(/Ann: yes/).querySelector("br")).not.toBeNull();
});

test("a list goes on from its own number", () => {
  render(<Markdown content={"3. Third\n4. Fourth"} />);
  expect(screen.getByRole("list")).toHaveAttribute("start", "3");
});

test("a table keeps its column alignment", () => {
  render(<Markdown content={"| Seat | Price |\n| :- | -: |\n| A1 | 20 |"} />);
  expect(screen.getByRole("columnheader", { name: "Price" })).toHaveStyle({
    textAlign: "right",
  });
  expect(screen.getByRole("cell", { name: "20" })).toHaveStyle({
    textAlign: "right",
  });
});

test("a task says whether it is done, without a form control", () => {
  render(<Markdown content={"- [x] Book the room\n- [ ] Call Ben"} />);
  expect(screen.queryByRole("checkbox")).toBeNull();
  const [done, open] = screen.getAllByRole("listitem");
  expect(done).toHaveTextContent("Done: Book the room");
  expect(open).toHaveTextContent("Not done: Call Ben");
});

test("a one-line block of code is a block, whatever its language", () => {
  const { container } = render(
    <Markdown content={"```c++\nint a = 1;\n```"} />,
  );
  expect(container.querySelector('[dir="ltr"]')).toHaveTextContent(
    "int a = 1;",
  );
});

test("a code block that stopped before its first line shows nothing", () => {
  const { container } = render(<Markdown content={"Here it is:\n\n```ts"} />);
  expect(container).toHaveTextContent(/^Here it is:$/);
  expect(container.querySelector("code, pre")).toBeNull();
});

test("an image is a link to it and is never loaded", () => {
  render(
    <Markdown content="![Seats by team](https://images.example.com/a.png)" />,
  );
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByRole("link", { name: "Seats by team" })).toHaveAttribute(
    "href",
    "https://images.example.com/a.png",
  );
});

test("a linked image is one link", () => {
  render(
    <Markdown content="[![Badge](https://images.example.com/b.svg)](https://reports.example.com)" />,
  );
  expect(screen.getByRole("link", { name: "Badge" })).toHaveAttribute(
    "href",
    "https://reports.example.com",
  );
});

test.each(["javascript:alert(1)", "docs/plan.md"])(
  "a link to %s is plain text",
  (href) => {
    render(<Markdown content={`[Open the plan](${href})`} />);
    expect(screen.getByText("Open the plan")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  },
);

test("a footnote link stays in its own answer", () => {
  const answer = "Seats are free[^1].\n\n[^1]: From the spring report.";
  const { container } = render(
    <>
      <Markdown content={answer} />
      <Markdown content={answer} />
    </>,
  );
  const notes = screen.getAllByRole("link", { name: "1" });
  const targets = notes.map((note) => note.getAttribute("href")?.slice(1));
  expect(new Set(targets).size).toBe(2);
  for (const [index, target] of targets.entries()) {
    expect(notes[index]).not.toHaveAttribute("target");
    expect(container.querySelector(`li[id="${target}"]`)).toHaveTextContent(
      "From the spring report.",
    );
  }
});

test("right-to-left text sets its own direction and code keeps left-to-right", () => {
  render(<Markdown content={"ملخص الاجتماع\n\n```\nnpm run build\n```"} />);
  expect(screen.getByText("ملخص الاجتماع").closest("[dir]")).toHaveAttribute(
    "dir",
    "rtl",
  );
  expect(screen.getByText("npm run build").closest("[dir]")).toHaveAttribute(
    "dir",
    "ltr",
  );
});

test("a summary renders the Markdown in its text and bullets", () => {
  render(
    <SessionSummary
      isActiveSession={false}
      insights={null}
      summary={{
        tldr: "Moved to **Friday**",
        text: null,
        session_id: SessionIdSchema.parse("session-1"),
        generated_at: null,
        model: null,
        tokens_used: null,
        updated_at: null,
        key_points: ["- Ben owns `seats.csv`", "• Ann is away"],
        action_items: [
          "1. [Read the plan](https://plan.example.com)",
          "- [ ] Pay",
          "[x] Call Ann",
        ],
      }}
    />,
  );
  expect(screen.getByText("Friday").tagName).toBe("STRONG");
  expect(screen.getByText("seats.csv").tagName).toBe("CODE");
  expect(screen.getByRole("link", { name: "Read the plan" })).toBeVisible();
  const [points, actions] = screen.getAllByRole("list");
  expect(
    points &&
      within(points)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
  ).toEqual(["Ben owns seats.csv", "Ann is away"]);
  expect(
    actions &&
      within(actions)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
  ).toEqual(["Read the plan", "Pay", "Call Ann"]);
});

test("a code block has no pre around another pre", () => {
  const { container } = render(
    <Markdown
      content={"Run:\n\n```yaml\nport: 8080\n```\n\n```\nkubectl get pods\n```"}
    />,
  );
  expect(screen.getByText("kubectl get pods")).toBeInTheDocument();
  expect(container.querySelectorAll("pre pre, pre div")).toHaveLength(0);
});

test("raw HTML shows as the text it is, except a <br>, which breaks the line", () => {
  const { container } = render(
    <Markdown
      content={"one<br>two <b>three</b>\n\n<script>alert(1)</script>"}
    />,
  );
  expect(container.querySelectorAll("br")).toHaveLength(1);
  expect(container.querySelector("b, script")).toBeNull();
  expect(container).toHaveTextContent("<b>three</b>");
  expect(container).toHaveTextContent("<script>alert(1)</script>");
});

test("a javascript link is not a link", () => {
  render(<Markdown content="[open](javascript:alert(1))" />);
  expect(screen.getByText("open").closest("a[href]")).toBeNull();
});
