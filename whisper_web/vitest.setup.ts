import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach } from "vitest";
import {
  resetDesktop,
  sentRequests,
  server,
} from "./__tests__/support/msw-desktop";
import { installIntersectionObserver } from "./__tests__/support/intersection-observer";
import { installGetAnimations } from "./__tests__/support/get-animations";
import { installMatchMedia } from "./__tests__/support/match-media";

installIntersectionObserver();
installGetAnimations();
installMatchMedia();

const unhandledRequests: string[] = [];
server.events.on("request:unhandled", ({ request }) => {
  unhandledRequests.push(`${request.method} ${request.url}`);
});
server.listen({ onUnhandledFrame: "error" });

afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetDesktop();
  sentRequests.length = 0;
  localStorage.clear();
  const unhandled = unhandledRequests.splice(0);
  if (unhandled.length > 0) {
    throw new Error(
      `The page sent requests that no MSW handler knows: ${unhandled.join(", ")}`,
    );
  }
});

afterAll(() => {
  server.close();
});
