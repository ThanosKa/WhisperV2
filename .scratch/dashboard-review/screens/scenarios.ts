// The five states the dashboard is shot in. A browser reaches one by the
// subdomain it opens: http://<scenario>.localhost:<port>/ (see server.ts).
export const SCENARIOS = [
  "full",
  "empty",
  "signedout",
  "fail",
  "faildata",
  "plain",
] as const;

export type Scenario = (typeof SCENARIOS)[number];

export const isScenario = (value: string): value is Scenario =>
  SCENARIOS.some((scenario) => scenario === value);
