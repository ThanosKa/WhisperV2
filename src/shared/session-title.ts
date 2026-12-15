export const SESSION_TITLE_MAX_LENGTH = 200;

export const SESSION_TITLE_PROBLEM = {
  empty: "Enter a title",
  tooLong: `Keep the title to ${SESSION_TITLE_MAX_LENGTH} characters or fewer`,
} as const;
