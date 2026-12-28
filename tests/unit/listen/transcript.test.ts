import { expect, test } from "vitest";
import { createTranscript } from "@/main/listen/transcript";

test("a line needs three characters, not counting the space around it", () => {
  const transcript = createTranscript();

  expect(transcript.hear({ stream: "me", text: " ok " })).toBeNull();
  expect(transcript.hear({ stream: "them", text: " Yes " })).toEqual({
    stream: "them",
    text: "Yes",
  });

  expect(transcript.lines()).toEqual(["them: Yes"]);
});

test("a saved line reads the same as when it was heard", () => {
  const heard = createTranscript();
  heard.hear({ stream: "me", text: "Can you ship on Friday?" });
  heard.hear({ stream: "them", text: "Yes." });

  const restored = createTranscript();
  restored.restore({
    saved: [
      { speaker: "Me", text: "Can you ship on Friday?" },
      { speaker: "Them", text: "Yes." },
    ],
  });

  expect(restored.lines()).toEqual(heard.lines());
});
