import { StrictMode, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

/**
 * Renders a window's component into its page's `#root`. Main sends a new window its first state once
 * the page has loaded (`did-finish-load`), and an event sent before a listener exists is lost. The
 * first render is flushed synchronously, which also runs its effects, so every `useIpcEvent`
 * subscription exists before the page's module script ends, before the load event.
 */
export function mountWindow({ app }: { app: ReactNode }): void {
    const container = document.getElementById('root');
    if (container === null) throw new Error('The window page has no #root element');
    const root = createRoot(container);
    flushSync(() => root.render(<StrictMode>{app}</StrictMode>));
}
