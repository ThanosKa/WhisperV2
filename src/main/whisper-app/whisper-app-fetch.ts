export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type ClientVersions = { appVersion: string; osVersion: string };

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
