import { beforeEach, vi } from "vitest";
import { mockStoreInstances } from "./electron-mocks";

vi.mock("electron", async () => {
  const { electronMock } = await import("./electron-mocks");
  return { ...electronMock, default: electronMock };
});

vi.mock("electron-store", async () => {
  const { ElectronStoreMock } = await import("./electron-mocks");
  return { default: ElectronStoreMock };
});

vi.mock("@sentry/electron/main", () => ({
  init: vi.fn(),
  addBreadcrumb: vi.fn(),
  setUser: vi.fn(),
}));

vi.mock("@sentry/electron/renderer", () => ({ init: vi.fn() }));

beforeEach(() => {
  mockStoreInstances.splice(0, mockStoreInstances.length);
});

vi.spyOn(console, "log").mockImplementation(() => undefined);
vi.spyOn(console, "debug").mockImplementation(() => undefined);
vi.spyOn(console, "info").mockImplementation(() => undefined);
vi.spyOn(console, "warn").mockImplementation(() => undefined);
vi.spyOn(console, "error").mockImplementation(() => undefined);
