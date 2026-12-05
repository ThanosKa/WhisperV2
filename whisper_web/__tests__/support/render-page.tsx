import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { ClientLayout } from "@/components/layout/client-layout";
import { startAt } from "./navigation";

export const renderPage = (path: string, page: ReactNode) => {
  startAt(path);
  return render(<ClientLayout>{page}</ClientLayout>);
};
