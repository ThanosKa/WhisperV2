import { describe, expect, test } from "vitest";
import type { ErrorEvent } from "@sentry/electron/main";
import { scrubberFor, toErrorReport } from "@/main/error-reports/error-report";

const scrub = scrubberFor({ homeDir: "/Users/ann" });

const uncaught = (): ErrorEvent => ({
  type: undefined,
  event_id: "8f1c0e6a2b9d4c7e",
  timestamp: 1_765_500_000,
  platform: "node",
  level: "error",
  release: "Whisper@0.4.0",
  environment: "production",
  sdk: { name: "sentry.javascript.electron", version: "8.5.0" },
  server_name: "anns-macbook",
  message: "Could not save the summary for ann@example.com",
  exception: {
    values: [
      {
        type: "SqliteError",
        value:
          "Could not open /Users/ann/Library/Application Support/Whisper/whisper.db for ann@example.com",
        mechanism: {
          type: "auto.node.onuncaughtexception",
          handled: false,
          data: { function: "save" },
        },
        stacktrace: {
          frames: [
            {
              filename: "/Users/ann/Applications/Whisper.app/main/index.js",
              abs_path: "/Users/ann/Applications/Whisper.app/main/index.js",
              function: "saveSummary",
              lineno: 42,
              colno: 7,
              in_app: true,
              vars: { transcript: "We agreed on the price with Bob" },
              pre_context: ["const prompt = 'secret prompt'"],
              context_line: "throw new Error(transcript)",
              post_context: ["}"],
            },
          ],
        },
      },
    ],
  },
  breadcrumbs: [
    { category: "step", message: "pressed Listen", timestamp: 1 },
    { category: "console", message: "transcript: hello Bob", timestamp: 2 },
    {
      category: "http",
      data: { url: "https://www.app-whisper.com/api/agent" },
      timestamp: 3,
    },
    {
      category: "step",
      message: "sent an Ask question",
      timestamp: 4,
      data: { text: "What did Bob say?" },
    },
  ],
  user: { id: "uid-123", email: "ann@example.com", ip_address: "10.0.0.1" },
  contexts: {
    os: { name: "macOS", version: "15.2", kernel_version: "24.2.0" },
    device: { model: "MacBookPro18,1", memory_size: 17_179_869_184 },
    app: { app_name: "Whisper", app_memory: 512 },
  },
  tags: { "event.process": "browser", "event.origin": "electron" },
  extra: { transcript: "We agreed on the price with Bob" },
  request: { url: "https://www.app-whisper.com/api/agent", data: "prompt" },
});

describe("toErrorReport", () => {
  test("keeps the message, the error, its stack, the versions, the user id and the step names, and nothing else", () => {
    expect(toErrorReport({ event: uncaught(), scrub })).toEqual({
      type: undefined,
      event_id: "8f1c0e6a2b9d4c7e",
      timestamp: 1_765_500_000,
      platform: "node",
      level: "error",
      release: "Whisper@0.4.0",
      environment: "production",
      sdk: { name: "sentry.javascript.electron", version: "8.5.0" },
      message: "Could not save the summary for [email]",
      exception: {
        values: [
          {
            type: "SqliteError",
            value:
              "Could not open ~/Library/Application Support/Whisper/whisper.db for [email]",
            mechanism: {
              type: "auto.node.onuncaughtexception",
              handled: false,
            },
            stacktrace: {
              frames: [
                {
                  filename: "~/Applications/Whisper.app/main/index.js",
                  abs_path: "~/Applications/Whisper.app/main/index.js",
                  function: "saveSummary",
                  lineno: 42,
                  colno: 7,
                  in_app: true,
                },
              ],
            },
          },
        ],
      },
      breadcrumbs: [
        { category: "step", message: "pressed Listen", timestamp: 1 },
        { category: "step", message: "sent an Ask question", timestamp: 4 },
      ],
      user: { id: "uid-123" },
      contexts: { os: { name: "macOS", version: "15.2" } },
      tags: { "event.process": "browser" },
    });
  });

  test("carries no email, transcript, prompt or home folder anywhere in what it sends", () => {
    const sent = JSON.stringify(toErrorReport({ event: uncaught(), scrub }));

    for (const secret of [
      "ann@example.com",
      "Bob",
      "prompt",
      "/Users/ann",
      "10.0.0.1",
      "anns-macbook",
    ])
      expect(sent).not.toContain(secret);
  });

  test("cuts an error message to 500 characters", () => {
    const event: ErrorEvent = {
      type: undefined,
      exception: { values: [{ type: "Error", value: "x".repeat(2000) }] },
    };

    const value = toErrorReport({ event, scrub }).exception?.values?.[0]?.value;

    expect(value).toHaveLength(500);
  });

  test("keeps a crash message, which has no exception, with the home folder and emails scrubbed", () => {
    const event: ErrorEvent = {
      type: undefined,
      level: "fatal",
      message:
        "GPU process exited with reason crashed, opened /Users/ann/notes for ann@example.com",
    };

    expect(toErrorReport({ event, scrub })).toEqual({
      type: undefined,
      level: "fatal",
      message:
        "GPU process exited with reason crashed, opened ~/notes for [email]",
    });
  });

  test("sends an event with no user, os or breadcrumbs without inventing them", () => {
    const event: ErrorEvent = {
      type: undefined,
      exception: { values: [{ type: "Error", value: "boom" }] },
    };

    expect(toErrorReport({ event, scrub })).toEqual({
      type: undefined,
      exception: { values: [{ type: "Error", value: "boom" }] },
    });
  });
});
