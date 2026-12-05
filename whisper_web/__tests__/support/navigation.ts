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

export const useRouter = () => router;
export const usePathname = () => navigation.pathname;
export const useSearchParams = () => navigation.search;
