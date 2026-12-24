import { describe, expect, test } from "vitest";
import {
  followAfterScroll,
  followingFrom,
  pullsUp,
  type ThreadFollow,
} from "@/renderer/ask/thread-follow";

const following = followingFrom({ top: 500 });
const pulledUp: ThreadFollow = { ...following, pulledUp: true };

const after = ({
  follow = following,
  top,
  distance,
}: {
  follow?: ThreadFollow;
  top: number;
  distance: number;
}) => followAfterScroll({ follow, top, distance });

describe("following the end of the thread", () => {
  test("goes on when the answer grows by a whole table between two frames", () => {
    expect(after({ top: 500, distance: 180 }).follows).toBe(true);
    expect(after({ top: 540, distance: 180 }).follows).toBe(true);
  });

  test("stops at the first pixel the person scrolls up", () => {
    expect(after({ follow: pulledUp, top: 497, distance: 3 }).follows).toBe(
      false,
    );
  });

  test("stops when the scrollbar is dragged away from the end", () => {
    expect(after({ top: 400, distance: 100 }).follows).toBe(false);
  });

  test("goes on when a fold closes and the thread gets shorter", () => {
    expect(after({ top: 380, distance: 0 }).follows).toBe(true);
    expect(after({ top: 380, distance: 20 }).follows).toBe(true);
  });

  test("starts again only once the person is back at the end", () => {
    let follow = after({ follow: pulledUp, top: 300, distance: 200 });
    follow = after({ follow, top: 400, distance: 160 });
    expect(follow.follows).toBe(false);

    follow = after({ follow, top: 550, distance: 10 });
    expect(follow).toEqual(followingFrom({ top: 550 }));
  });
});

test("the keys that scroll up are the ones that let go of the end", () => {
  const up = [
    { key: "ArrowUp", shiftKey: false },
    { key: "PageUp", shiftKey: false },
    { key: "Home", shiftKey: false },
    { key: " ", shiftKey: true },
  ];
  expect(up.every(pullsUp)).toBe(true);
  expect(pullsUp({ key: " ", shiftKey: false })).toBe(false);
  expect(pullsUp({ key: "ArrowDown", shiftKey: false })).toBe(false);
});
