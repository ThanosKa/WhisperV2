const MARKS: readonly [RegExp, string][] = [
  [/!?\[([^\]]+)\]\([^)\s]+\)/g, "$1"],
  [/(?<![\w*])(\*{1,3})(?=\S)([^*]+?)(?<=\S)\1(?![\w*])/g, "$2"],
  [/~~(?=\S)(.+?)(?<=\S)~~/g, "$1"],
  [/`+([^`]+)`+/g, "$1"],
  [/^\s*#{1,6}\s+/, ""],
];

export const plainTitle = (title: string) =>
  MARKS.reduce(
    (text, [mark, shown]) => text.replace(mark, shown),
    title,
  ).trim();
