export type ThreadFollow = {
  follows: boolean;
  top: number;
  pulledUp: boolean;
};

const BOTTOM_TOLERANCE = 24;

const UPWARD_KEYS = new Set(["ArrowUp", "PageUp", "Home"]);

export const followingFrom = ({ top }: { top: number }): ThreadFollow => ({
  follows: true,
  top,
  pulledUp: false,
});

export const pullsUp = ({
  key,
  shiftKey,
}: {
  key: string;
  shiftKey: boolean;
}): boolean => UPWARD_KEYS.has(key) || (key === " " && shiftKey);

export function followAfterScroll({
  follow,
  top,
  distance,
}: {
  follow: ThreadFollow;
  top: number;
  distance: number;
}): ThreadFollow {
  if (distance < 1) return followingFrom({ top });
  if (top < follow.top) {
    const leaves = follow.pulledUp || distance > BOTTOM_TOLERANCE;
    return { ...follow, top, follows: follow.follows && !leaves };
  }
  const returns = top > follow.top && distance <= BOTTOM_TOLERANCE;
  return returns ? followingFrom({ top }) : { ...follow, top };
}
