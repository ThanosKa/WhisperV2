import { vi } from "vitest";

export type MockStore = {
  get: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  clear: ReturnType<typeof vi.fn>;
};

const createMocks = () => {
  const mockStoreInstances: MockStore[] = [];

  const BrowserWindowMock = Object.assign(
    vi.fn(function BrowserWindow(): object {
      return {};
    }),
    {
      getAllWindows: vi.fn((): unknown[] => []),
      fromId: vi.fn((_id: number) => null),
      getFocusedWindow: vi.fn((): object | null => null),
    },
  );

  const electronMock = {
    app: {
      getPath: vi.fn((name: string) => `/mock/app/path/${name}`),
      getVersion: vi.fn(() => "1.7.0"),
      isPackaged: false,
      getName: vi.fn(() => "Whisper"),
      on: vi.fn(),
      whenReady: vi.fn(() => Promise.resolve()),
      quit: vi.fn(),
    },
    BrowserWindow: BrowserWindowMock,
    ipcMain: {
      on: vi.fn(),
      handle: vi.fn(),
      removeHandler: vi.fn(),
      removeAllListeners: vi.fn(),
    },
    ipcRenderer: {
      on: vi.fn(),
      send: vi.fn(),
      invoke: vi.fn(),
      removeListener: vi.fn(),
      removeAllListeners: vi.fn(),
    },
    contextBridge: {
      exposeInMainWorld: vi.fn(),
    },
    screen: {
      getAllDisplays: vi.fn((): unknown[] => []),
      getDisplayNearestPoint: vi.fn(
        (_point: { x: number; y: number }): unknown => null,
      ),
      getPrimaryDisplay: vi.fn((): unknown => ({
        workArea: { width: 1920, height: 1080 },
      })),
      on: vi.fn(
        (_event: string, _listener: (...args: unknown[]) => void) => undefined,
      ),
    },
    desktopCapturer: {
      getSources: vi.fn((): Promise<unknown[]> => Promise.resolve([])),
    },
    systemPreferences: {
      getAnimationSettings: vi.fn(() => ({ prefersReducedMotion: false })),
      getMediaAccessStatus: vi.fn((_mediaType: string): string => "granted"),
      askForMediaAccess: vi.fn((_mediaType: string): Promise<boolean> =>
        Promise.resolve(true),
      ),
    },
    globalShortcut: {
      register: vi.fn(),
      unregisterAll: vi.fn(),
    },
    shell: {
      openExternal: vi.fn(),
      openPath: vi.fn((): Promise<string> => Promise.resolve("")),
      showItemInFolder: vi.fn(),
    },
  };

  const ElectronStoreMock = vi.fn(function ElectronStore() {
    const store = new Map<string, unknown>();
    const instance: MockStore = {
      get: vi.fn((key: string, defaultValue?: unknown) =>
        store.has(key) ? store.get(key) : defaultValue,
      ),
      set: vi.fn((key: string, value: unknown) => {
        store.set(key, value);
      }),
      delete: vi.fn((key: string) => {
        store.delete(key);
      }),
      clear: vi.fn(() => {
        store.clear();
      }),
    };
    mockStoreInstances.push(instance);
    return instance;
  });

  return {
    mockStoreInstances,
    BrowserWindowMock,
    electronMock,
    ElectronStoreMock,
  };
};

declare global {
  var __whisperElectronMocks: ReturnType<typeof createMocks> | undefined;
}

const mocks = (globalThis.__whisperElectronMocks ??= createMocks());

export const {
  mockStoreInstances,
  BrowserWindowMock,
  electronMock,
  ElectronStoreMock,
} = mocks;
