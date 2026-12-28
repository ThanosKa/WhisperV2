import { vi } from "vitest";

export const navigation = {
  pathname: "/",
  search: new URLSearchParams(),
  visited: [] as string[],
};

const go = (href: string) => {
  navigation.visited.push(href);
};

export const router = { push: vi.fn(go), replace: vi.fn(go), back: vi.fn() };

export const startAt = (path: string) => {
  const url = new URL(path, "http://127.0.0.1");
  navigation.pathname = url.pathname;
  navigation.search = url.searchParams;
  navigation.visited.length = 0;
  router.push.mockClear();
  router.replace.mockClear();
  router.back.mockClear();
};

export const useRouter = () => router;
export const usePathname = () => navigation.pathname;
export const useSearchParams = () => navigation.search;
