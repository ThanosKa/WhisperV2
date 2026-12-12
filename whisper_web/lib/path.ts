export function normalizePathname(pathname: string): string {
  if (!pathname) {
    return "/";
  }

  if (pathname === "/") {
    return "/";
  }

  return pathname.replace(/\/+$/, "");
}

export const withTrailingSlash = (href: string) =>
  href.endsWith("/") ? href : `${href}/`;
