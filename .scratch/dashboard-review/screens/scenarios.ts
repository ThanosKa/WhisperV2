// The states the dashboard is shot in. A browser reaches one by the
// subdomain it opens: http://<scenario>.localhost:<port>/ (see server.ts).
// worst, one and huge are the worst-case data sets of worst-case.ts.
export const SCENARIOS = [
  "full",
  "empty",
  "signedout",
  "fail",
  "faildata",
  "plain",
  "worst",
  "one",
  "huge",
] as const;

export type Scenario = (typeof SCENARIOS)[number];

export const isScenario = (value: string): value is Scenario =>
  SCENARIOS.some((scenario) => scenario === value);
