import { describe, expect, test } from "vitest";
import { parseEnv } from "@/main/config/env";

describe("parseEnv", () => {
  test("defaults API_BASE_URL to the www domain, so no request goes through the 308 redirect", () => {
    expect(parseEnv({}).API_BASE_URL).toBe("https://www.app-whisper.com");
  });

  test("removes a trailing slash from API_BASE_URL", () => {
    expect(
      parseEnv({ API_BASE_URL: "http://localhost:3000/" }).API_BASE_URL,
    ).toBe("http://localhost:3000");
  });

  test("reads the values main uses and ignores the rest of the environment", () => {
    expect(
      parseEnv({
        API_BASE_URL: "http://127.0.0.1:4010",
        SONIOX_WS_URL: "wss://stt.example.com/ws",
        NODE_ENV: "development",
        PATH: "/usr/bin",
      }),
    ).toEqual({
      API_BASE_URL: "http://127.0.0.1:4010",
      SONIOX_WS_URL: "wss://stt.example.com/ws",
      NODE_ENV: "development",
      SEND_ERROR_REPORTS_IN_DEV: false,
    });
  });

  test("sends error reports from a dev build only when SEND_ERROR_REPORTS_IN_DEV is true", () => {
    expect(
      parseEnv({ SEND_ERROR_REPORTS_IN_DEV: "true" }).SEND_ERROR_REPORTS_IN_DEV,
    ).toBe(true);
    expect(() => parseEnv({ SEND_ERROR_REPORTS_IN_DEV: "maybe" })).toThrow(
      /SEND_ERROR_REPORTS_IN_DEV/,
    );
  });

  test("treats an empty value as unset, as `process.env.X || default` did", () => {
    expect(
      parseEnv({
        API_BASE_URL: "",
        SONIOX_WS_URL: "",
      }),
    ).toEqual({
      API_BASE_URL: "https://www.app-whisper.com",
      SEND_ERROR_REPORTS_IN_DEV: false,
    });
  });

  test("stops with a message naming the variable when a value is wrong", () => {
    expect(() => parseEnv({ API_BASE_URL: "not a url" })).toThrow(
      /API_BASE_URL/,
    );
    expect(() => parseEnv({ SONIOX_WS_URL: "soniox" })).toThrow(
      /SONIOX_WS_URL/,
    );
    expect(() => parseEnv({ NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
  });
});
