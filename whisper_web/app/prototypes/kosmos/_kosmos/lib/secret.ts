const shownEnd = 4;

const minLengthToShowEnd = 16;

const dots = "•".repeat(12);

/**
 * Hides a secret for display: 12 dots and its last four characters. A secret shorter than 16 characters shows
 * only the dots.
 */
export function maskSecret(secret: string): string {
  if (secret === "") return "";
  return secret.length >= minLengthToShowEnd
    ? dots + secret.slice(-shownEnd)
    : dots;
}
