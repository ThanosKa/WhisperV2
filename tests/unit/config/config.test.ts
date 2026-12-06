import { describe, expect, test } from "vitest";
import { tuningConfigFromUserConfig } from "@/main/config/config";

const defaults = {
  sonioxWsUrl: "wss://stt-rt.soniox.com/transcribe-websocket",
  analysisStep: 1,
  maxUtteranceChars: 200,
  recapStep: 15,
  smartTrigger: {
    enabled: true,
    minTokenCount: 12,
    minCharCount: 80,
    maxWaitUtterances: 6,
  },
};

describe("tuningConfigFromUserConfig", () => {
  test("no user config gives the defaults", () => {
    expect(tuningConfigFromUserConfig({ userConfig: undefined })).toEqual(
      defaults,
    );
  });

  test("a known key in the user config replaces its default", () => {
    expect(
      tuningConfigFromUserConfig({
        userConfig: { recapStep: 30, smartTrigger: { enabled: false } },
      }),
    ).toEqual({
      ...defaults,
      recapStep: 30,
      smartTrigger: { enabled: false },
    });
  });

  test("a valid key still applies when another key is invalid, which keeps its default", () => {
    expect(
      tuningConfigFromUserConfig({
        userConfig: { recapStep: "thirty", analysisStep: 3 },
      }),
    ).toEqual({ ...defaults, analysisStep: 3 });
  });

  test("keys no code reads any more do not stop the others applying", () => {
    expect(
      tuningConfigFromUserConfig({
        userConfig: {
          apiUrl: "http://localhost:9001",
          logLevel: "debug",
          maxUtteranceChars: 120,
        },
      }),
    ).toEqual({
      ...defaults,
      maxUtteranceChars: 120,
    });
  });

  test("a file that is not a JSON object gives the defaults", () => {
    expect(
      tuningConfigFromUserConfig({ userConfig: ["recapStep", 30] }),
    ).toEqual(defaults);
    expect(tuningConfigFromUserConfig({ userConfig: null })).toEqual(defaults);
  });
});
