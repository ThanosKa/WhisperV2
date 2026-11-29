import { describe, expect, it } from "vitest";
import { answerApi, FIXTURE_NOW, fixtureState } from "./support/fixture";

const get = ({
  state,
  path,
}: {
  state: ReturnType<typeof fixtureState>;
  path: string;
}) =>
  answerApi({
    state,
    request: {
      method: "GET",
      url: new URL(path, "http://localhost"),
      body: undefined,
    },
    now: FIXTURE_NOW,
  });

describe("dashboard fixture", () => {
  it("is the same data every time it is built, so two screenshot runs draw the same pages", () => {
    expect(fixtureState()).toEqual(fixtureState());
  });

  it("has 13 meetings of 30 to 59 minutes and 13 questions, newest first", () => {
    const { sessions } = fixtureState();

    const meetings = sessions.filter((s) => s.session_type === "listen");
    expect(meetings).toHaveLength(13);
    expect(sessions.filter((s) => s.session_type === "ask")).toHaveLength(13);
    for (const meeting of meetings) {
      const seconds = (meeting.ended_at ?? 0) - (meeting.started_at ?? 0);
      expect(seconds).toBeGreaterThanOrEqual(1800);
      expect(seconds).toBeLessThan(3600);
    }
    expect(sessions.map((s) => s.started_at)).toEqual(
      [...sessions.map((s) => s.started_at)].sort(
        (a, b) => (b ?? 0) - (a ?? 0),
      ),
    );
  });

  it("answers the stats from the sessions", () => {
    const answer = get({
      state: fixtureState(),
      path: "/api/conversations/stats",
    });

    expect(answer).toEqual({
      status: 200,
      json: { totalMeetingSeconds: 34_894, totalQuestions: 65 },
    });
  });

  it("answers 404 for a session it does not have, which the details screenshot shows", () => {
    expect(
      get({ state: fixtureState(), path: "/api/conversations/sess-0" })?.status,
    ).toBe(404);
  });

  it("has no answer for a request the desktop API does not have", () => {
    expect(
      get({ state: fixtureState(), path: "/api/nothing" }),
    ).toBeUndefined();
  });
});
