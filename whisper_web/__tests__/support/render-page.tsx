import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { ClientLayout } from "@/components/layout/client-layout";
import { navigation, router } from "./navigation";

export const renderPage = (path: string, page: ReactNode) => {
  const url = new URL(path, "http://127.0.0.1");
  navigation.pathname = url.pathname;
  navigation.search = url.searchParams;
  navigation.visited.length = 0;
  router.push.mockClear();
  router.replace.mockClear();
  return render(<ClientLayout>{page}</ClientLayout>);
};
