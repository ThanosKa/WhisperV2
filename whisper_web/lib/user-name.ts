const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv"]);

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const charactersOf = (text: string) =>
  Array.from(graphemes.segment(text), ({ segment }) => segment);

const isLetterOrDigit = (character: string) => /[\p{L}\p{N}]/u.test(character);

const isSuffix = (word: string) =>
  SUFFIXES.has(word.replaceAll(/[.,]/g, "").toLowerCase());

export const initialsOf = (name: string): string[] => {
  const characters = charactersOf(name.trim());
  const [first, ...others] = name.split(/\s+/).flatMap((word) => {
    const initial = charactersOf(word).find(isLetterOrDigit);
    return initial === undefined ? [] : [{ word, initial }];
  });
  if (first === undefined) return characters.slice(0, 1);
  const last = others.findLast(({ word }) => !isSuffix(word));
  return [first, ...(last ? [last] : [])].map(({ initial }) =>
    initial.toUpperCase(),
  );
};

export const userName = ({
  display_name: displayName,
  email,
}: {
  display_name: string;
  email: string;
}): string => displayName.trim() || email.trim() || "Guest";
