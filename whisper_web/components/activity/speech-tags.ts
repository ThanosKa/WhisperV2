export const stripSpeechTags = (text: string) =>
  text
    .replace(/<end>/gi, "")
    .replace(/<noise>/gi, "")
    .replace(/^\s*<[^>]*>\s*$/gm, "")
    .trim();
