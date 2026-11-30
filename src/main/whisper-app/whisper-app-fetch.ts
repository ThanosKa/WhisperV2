/** The `fetch` a WhisperAPP client receives. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** The desktop build and the macOS product version (e.g. `14.5`) it runs on. */
export type ClientVersions = { appVersion: string; osVersion: string };

/** Wraps `fetch` so every call to WhisperAPP carries `X-App-Version` and `X-OS-Version`. */
export function whisperAppFetch({
  fetch,
  versions,
}: {
  fetch: Fetch;
  versions: ClientVersions;
}): Fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("X-App-Version", versions.appVersion);
    headers.set("X-OS-Version", versions.osVersion);
    return fetch(input, { ...init, headers });
  };
}
