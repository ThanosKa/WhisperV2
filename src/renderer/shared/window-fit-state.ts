export const wholeHeight = ({
  frame,
  shrinking,
}: {
  frame: { offsetHeight: number };
  shrinking: { scrollHeight: number; clientHeight: number }[];
}): number =>
  shrinking.reduce(
    (height, box) => height + box.scrollHeight - box.clientHeight,
    frame.offsetHeight,
  );
