import { EventEmitter } from 'node:events';
import { vi } from 'vitest';
import { BrowserWindowMock, electronMock } from '../setup/electronMocks';

// An in-memory stand-in for Electron's BrowserWindow, for tests of `windowManager`, the one module
// that makes windows. It keeps its bounds, opacity and visibility, and its page loads when the test
// emits `did-finish-load` on `webContents`. Like Electron, once `destroy()` has run, every method
// throws `TypeError: Object has been destroyed`, except `isDestroyed`.

type Rectangle = { x: number; y: number; width: number; height: number };
type WindowOptions = { width?: number; height?: number; x?: number; y?: number; minHeight?: number; maxHeight?: number; show?: boolean };

const destroyedError = () => new TypeError('Object has been destroyed');

export type FakeElectronWindow = ReturnType<typeof createFakeElectronWindow>;

// The view a window loaded (`listen`, `ask`, ...): a Lit window by the `view` query of its `loadFile` call,
// a React window by its entry's folder (`/listen/index.html`), loaded from a file or from the dev server.
export const viewOf = (win: FakeElectronWindow): string | undefined => {
    const [file, options] = win.loadFile.mock.calls[0] ?? [];
    const address = typeof file === 'string' ? file : win.loadURL.mock.calls[0]?.[0];
    return options?.query?.view ?? (typeof address === 'string' ? address.match(/\/([^/]+)\/index\.html$/)?.[1] : undefined);
};

export const windowWithView = ({ windows, view }: { windows: FakeElectronWindow[]; view: string }): FakeElectronWindow => {
    const win = windows.find(w => viewOf(w) === view);
    if (!win) throw new Error(`no ${view} window was opened`);
    return win;
};

const testDisplay = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1080 } };

// Makes every `new BrowserWindow()` in the code under test a fake window, on one 1920x1080 display.
// Returns the windows made, in order (the header first). Call it in `beforeEach`: the test config
// resets every mock's implementation before each test.
export function installFakeElectronWindows(): FakeElectronWindow[] {
    const created: FakeElectronWindow[] = [];
    BrowserWindowMock.mockImplementation(function BrowserWindow(options?: WindowOptions) {
        const win = createFakeElectronWindow(options);
        created.push(win);
        return win;
    });
    BrowserWindowMock.getAllWindows.mockImplementation(() => created);
    electronMock.screen.getPrimaryDisplay.mockImplementation(() => testDisplay);
    electronMock.screen.getDisplayNearestPoint.mockImplementation(() => testDisplay);
    return created;
}

let nextId = 1;

export function createFakeElectronWindow(options: WindowOptions = {}) {
    let destroyed = false;
    let visible = options.show ?? true;
    let opacity = 1;
    let resizable = false;
    let bounds: Rectangle = { x: options.x ?? 0, y: options.y ?? 0, width: options.width ?? 400, height: options.height ?? 300 };
    const events = new EventEmitter();

    const webContents = Object.assign(new EventEmitter(), {
        send: vi.fn(),
        openDevTools: vi.fn(),
        executeJavaScript: vi.fn(() => Promise.resolve()),
        reloadIgnoringCache: vi.fn(),
        loadURL: vi.fn(() => Promise.resolve()),
        isDestroyed: () => destroyed,
    });

    const target = {
        id: nextId++,
        webContents,
        isDestroyed: () => destroyed,
        destroy: () => {
            destroyed = true;
        },
        on: (event: string, listener: (...args: unknown[]) => void) => events.on(event, listener),
        once: (event: string, listener: (...args: unknown[]) => void) => events.once(event, listener),
        emit: (event: string) => events.emit(event),
        setContentProtection: vi.fn(),
        setVisibleOnAllWorkspaces: vi.fn(),
        setWindowButtonVisibility: vi.fn(),
        setAlwaysOnTop: vi.fn(),
        setIgnoreMouseEvents: vi.fn(),
        moveTop: vi.fn(),
        focus: vi.fn(),
        restore: vi.fn(),
        isMinimized: () => false,
        loadFile: vi.fn((_file: string, _options?: { query?: { view?: string } }) => Promise.resolve()),
        loadURL: vi.fn((_url: string) => Promise.resolve()),
        getBounds: () => ({ ...bounds }),
        setBounds: (next: Partial<Rectangle>) => {
            bounds = { ...bounds, ...next };
        },
        setPosition: (x: number, y: number) => {
            bounds = { ...bounds, x, y };
        },
        getMinimumSize: () => [0, options.minHeight ?? 0],
        getMaximumSize: () => [0, options.maxHeight ?? 0],
        isResizable: () => resizable,
        setResizable: (value: boolean) => {
            resizable = value;
        },
        getOpacity: () => opacity,
        setOpacity: (value: number) => {
            opacity = value;
        },
        isVisible: () => visible,
        show: () => {
            visible = true;
        },
        showInactive: () => {
            visible = true;
        },
        hide: () => {
            visible = false;
        },
    };

    // Electron's check: after destroy(), calling any method throws.
    return new Proxy(target, {
        get(object, property, receiver) {
            const value: unknown = Reflect.get(object, property, receiver);
            if (typeof value !== 'function' || property === 'isDestroyed' || !destroyed) return value;
            return () => {
                throw destroyedError();
            };
        },
    });
}
