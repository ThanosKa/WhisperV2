import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach } from 'vitest';
import { resetDesktop, sentRequests, server } from './__tests__/support/desktop';
import { installIntersectionObserver } from './__tests__/support/intersection-observer';

installIntersectionObserver();

// Listen before the test file is imported.
// A request with no handler is an error, and the test that sent it fails below.
const unhandledRequests: string[] = [];
server.events.on('request:unhandled', ({ request }) => {
    unhandledRequests.push(`${request.method} ${request.url}`);
});
server.listen({ onUnhandledFrame: 'error' });

// Vitest runs without globals, so Testing Library cannot unmount by itself between tests.
afterEach(() => {
    cleanup();
    server.resetHandlers();
    resetDesktop();
    sentRequests.length = 0;
    localStorage.clear();
    const unhandled = unhandledRequests.splice(0);
    if (unhandled.length > 0) {
        throw new Error(`The page sent requests that no MSW handler knows: ${unhandled.join(', ')}`);
    }
});

afterAll(() => {
    server.close();
});
