import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  readTuningConfig,
  tuningConfigFromUserConfig,
} from "@/main/config/config";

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
  questionRound: { minWords: 4, minSecondsApart: 10 },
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

  test("a Question round setting keeps the default of the field it leaves out", () => {
    expect(
      tuningConfigFromUserConfig({
        userConfig: { questionRound: { minSecondsApart: 20 } },
      }),
    ).toEqual({
      ...defaults,
      questionRound: { minWords: 4, minSecondsApart: 20 },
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

describe("readTuningConfig", () => {
  const configFile = (content: string) => {
    const file = join(mkdtempSync(join(tmpdir(), "tuning-")), "config.json");
    writeFileSync(file, content);
    return file;
  };

  test("a user config file replaces the defaults it names", () => {
    expect(
      readTuningConfig({ file: configFile('{ "analysisStep": 4 }') }),
    ).toEqual({ ...defaults, analysisStep: 4 });
  });

  test("no file gives the defaults", () => {
    const file = join(mkdtempSync(join(tmpdir(), "tuning-")), "config.json");

    expect(readTuningConfig({ file })).toEqual(defaults);
  });

  test("a file that is not JSON gives the defaults", () => {
    expect(readTuningConfig({ file: configFile("{ recapStep: 30") })).toEqual(
      defaults,
    );
  });
});
